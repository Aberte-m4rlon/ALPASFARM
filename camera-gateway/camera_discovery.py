from __future__ import annotations

import ipaddress
import json
import os
import re
import socket
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from itertools import islice
from pathlib import Path
from typing import Callable, Iterable


DEFAULT_CAMERA_MAC = "60-15-6F-20-4A-F0"
_RFC1918_NETWORKS = tuple(map(ipaddress.ip_network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))
_IP_PATTERN = re.compile(r"(?<![0-9])(?:[0-9]{1,3}\.){3}[0-9]{1,3}(?![0-9])")
_MAC_PATTERN = re.compile(
    r"(?i)(?<![0-9a-f])(?:[0-9a-f]{2}(?:[:-])){5}[0-9a-f]{2}(?![0-9a-f])"
    r"|(?<![0-9a-f])[0-9a-f]{12}(?![0-9a-f])"
)


class CameraDiscoveryError(RuntimeError):
    """The configured camera identity was not reachable on a private local network."""


def normalize_mac(value: str) -> str:
    text = str(value or "").strip()
    if not text or not re.fullmatch(r"[0-9A-Fa-f:.-]+", text):
        raise ValueError("CAMERA_MAC_ADDRESS must contain a valid 12-digit MAC address.")
    normalized = re.sub(r"[:.-]", "", text).upper()
    if len(normalized) != 12 or not re.fullmatch(r"[0-9A-F]{12}", normalized):
        raise ValueError("CAMERA_MAC_ADDRESS must contain a valid 12-digit MAC address.")
    return normalized


def _private_ipv4(value: str) -> str | None:
    try:
        address = ipaddress.ip_address(str(value).strip())
    except ValueError:
        return None
    if address.version != 4 or not any(address in network for network in _RFC1918_NETWORKS):
        return None
    return str(address)


def parse_neighbor_table(output: str) -> dict[str, str]:
    """Parse Windows arp/Get-NetNeighbor and Unix neighbor-table output."""
    neighbors: dict[str, str] = {}
    for line in str(output or "").splitlines():
        ip_match = _IP_PATTERN.search(line)
        mac_match = _MAC_PATTERN.search(line)
        if not ip_match or not mac_match:
            continue
        address = _private_ipv4(ip_match.group(0))
        if not address:
            continue
        try:
            neighbors[address] = normalize_mac(mac_match.group(0))
        except ValueError:
            continue
    return neighbors


def parse_private_subnets(values: Iterable[str]) -> list[ipaddress.IPv4Network]:
    networks: dict[str, ipaddress.IPv4Network] = {}
    for value in values:
        try:
            network = ipaddress.ip_network(str(value).strip(), strict=False)
        except ValueError:
            continue
        if network.version != 4 or not any(network.subnet_of(private) for private in _RFC1918_NETWORKS):
            continue
        if network.num_addresses <= 2:
            continue
        networks[str(network)] = network
    return list(networks.values())


def _run_capture(command: list[str], timeout: float = 8.0) -> str:
    options: dict[str, object] = {
        "capture_output": True,
        "text": True,
        "errors": "replace",
        "timeout": timeout,
        "check": False,
    }
    if os.name == "nt":
        options["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    try:
        result = subprocess.run(command, **options)
    except (OSError, subprocess.SubprocessError):
        return ""
    return result.stdout or ""


def read_neighbor_table() -> dict[str, str]:
    if os.name == "nt":
        powershell_script = (
            "Get-NetNeighbor -AddressFamily IPv4 -ErrorAction SilentlyContinue "
            "| ForEach-Object { Write-Output (\"$($_.IPAddress) $($_.LinkLayerAddress)\") }"
        )
        output = _run_capture(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", powershell_script])
        neighbors = parse_neighbor_table(output)
        if neighbors:
            return neighbors
        return parse_neighbor_table(_run_capture(["arp", "-a"]))

    output = _run_capture(["ip", "-4", "neigh", "show"])
    neighbors = parse_neighbor_table(output)
    if neighbors:
        return neighbors
    try:
        return parse_neighbor_table(Path("/proc/net/arp").read_text(encoding="ascii", errors="ignore"))
    except OSError:
        return {}


def read_local_ipv4_subnets() -> list[ipaddress.IPv4Network]:
    if os.name == "nt":
        powershell_script = (
            "Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue "
            "| Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } "
            "| ForEach-Object { Write-Output (\"$($_.IPAddress)/$($_.PrefixLength)\") }"
        )
        output = _run_capture(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", powershell_script])
        return parse_private_subnets(output.splitlines())

    output = _run_capture(["ip", "-o", "-4", "addr", "show", "scope", "global"])
    values: list[str] = []
    for line in output.splitlines():
        match = re.search(r"\binet\s+([0-9.]+/[0-9]+)", line)
        if match:
            values.append(match.group(1))
    return parse_private_subnets(values)


def probe_rtsp_port(ip_address: str, port: int, timeout_seconds: float = 0.25) -> bool:
    try:
        with socket.create_connection((ip_address, port), timeout=timeout_seconds):
            return True
    except OSError:
        return False


def _batches(values: Iterable[str], size: int) -> Iterable[list[str]]:
    iterator = iter(values)
    while batch := list(islice(iterator, size)):
        yield batch


class CameraIpDiscovery:
    """Resolve one Tapo camera's current private IP from its persistent MAC."""

    def __init__(
        self,
        target_mac: str = DEFAULT_CAMERA_MAC,
        port: int = 554,
        last_known_ip: str = "",
        state_path: Path | None = None,
        configured_subnets: str = "",
        hostname: str = "",
        max_hosts: int = 8192,
        timeout_seconds: float = 45.0,
        neighbor_reader: Callable[[], dict[str, str]] = read_neighbor_table,
        subnet_reader: Callable[[], list[ipaddress.IPv4Network]] = read_local_ipv4_subnets,
        port_probe: Callable[[str, int, float], bool] = probe_rtsp_port,
        status_callback: Callable[[str, str | None, str | None], None] | None = None,
    ) -> None:
        self.target_mac = normalize_mac(target_mac)
        self.port = port
        self.state_path = state_path or Path(__file__).resolve().parent / "state" / "camera-ip-state.json"
        self.configured_subnets = configured_subnets
        self.hostname = hostname.strip()
        self.max_hosts = max(16, min(65_536, int(max_hosts)))
        self.timeout_seconds = max(1.0, min(300.0, float(timeout_seconds)))
        self.neighbor_reader = neighbor_reader
        self.subnet_reader = subnet_reader
        self.port_probe = port_probe
        self.status_callback = status_callback
        self.current_ip: str | None = None
        self.last_known_ip = self._load_last_known_ip(last_known_ip)
        self.last_discovered_at: str | None = None

    def _load_last_known_ip(self, configured: str) -> str:
        try:
            state = json.loads(self.state_path.read_text(encoding="utf-8"))
            if normalize_mac(str(state.get("camera_mac", ""))) == self.target_mac:
                saved_ip = _private_ipv4(state.get("last_known_ip", ""))
                if saved_ip:
                    return saved_ip
        except (OSError, ValueError, TypeError, json.JSONDecodeError):
            pass
        return _private_ipv4(configured) or ""

    def _emit(self, state: str, current_ip: str | None) -> None:
        if self.status_callback:
            self.status_callback(state, self.target_mac, current_ip)

    def _remember(self, ip_address: str) -> str:
        self.current_ip = ip_address
        self.last_known_ip = ip_address
        self.last_discovered_at = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        try:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)
            temporary_path = self.state_path.with_suffix(self.state_path.suffix + ".tmp")
            temporary_path.write_text(json.dumps({
                "camera_mac": self.target_mac,
                "last_known_ip": ip_address,
            }), encoding="utf-8")
            temporary_path.replace(self.state_path)
        except OSError:
            pass
        self._emit("found", ip_address)
        return ip_address

    def _confirm_candidate(self, ip_address: str) -> str | None:
        private_ip = _private_ipv4(ip_address)
        if not private_ip or not self.port_probe(private_ip, self.port, 0.35):
            return None
        refreshed_neighbors = self.neighbor_reader()
        if refreshed_neighbors.get(private_ip) == self.target_mac:
            return self._remember(private_ip)
        return None

    def _configured_networks(self) -> list[ipaddress.IPv4Network]:
        explicit = parse_private_subnets(self.configured_subnets.split(","))
        if explicit:
            return explicit
        discovered = self.subnet_reader()
        networks = parse_private_subnets(str(network) for network in discovered)
        return [network for network in networks if network.num_addresses - 2 <= self.max_hosts]

    def _scan_networks(self) -> str | None:
        deadline = time.monotonic() + self.timeout_seconds
        networks = self._configured_networks()
        if not networks:
            return None
        with ThreadPoolExecutor(max_workers=64, thread_name_prefix="camera-mac-scan") as executor:
            for network in networks:
                host_count = max(0, network.num_addresses - 2)
                if host_count > self.max_hosts or time.monotonic() >= deadline:
                    continue
                hosts = (str(host) for host in network.hosts())
                for batch in _batches(hosts, 512):
                    if time.monotonic() >= deadline:
                        return None
                    reachable = list(executor.map(
                        lambda ip: self.port_probe(ip, self.port, 0.25),
                        batch,
                    ))
                    neighbor_map = self.neighbor_reader()
                    matches = [
                        ip for ip, is_reachable in zip(batch, reachable)
                        if is_reachable and neighbor_map.get(ip) == self.target_mac
                    ]
                    for candidate in matches:
                        confirmed = self._confirm_candidate(candidate)
                        if confirmed:
                            return confirmed
        return None

    def discover(self) -> str | None:
        """Try the saved lease and neighbor table first, then local discovery."""
        self.current_ip = None
        self._emit("discovering", None)
        neighbors = self.neighbor_reader()
        ordered_candidates = []
        if self.last_known_ip:
            ordered_candidates.append(self.last_known_ip)
        ordered_candidates.extend(
            ip for ip, mac in neighbors.items() if mac == self.target_mac and ip not in ordered_candidates
        )
        for candidate in ordered_candidates:
            confirmed = self._confirm_candidate(candidate)
            if confirmed:
                return confirmed

        if self.hostname:
            try:
                hostname_ips = sorted({
                    address[4][0]
                    for address in socket.getaddrinfo(self.hostname, self.port, socket.AF_INET, socket.SOCK_STREAM)
                    if address[0] == socket.AF_INET
                })
            except OSError:
                hostname_ips = []
            for candidate in hostname_ips:
                confirmed = self._confirm_candidate(candidate)
                if confirmed:
                    return confirmed

        found = self._scan_networks()
        if found:
            return found

        self._emit("not_found", None)
        return None
