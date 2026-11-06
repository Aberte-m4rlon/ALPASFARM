import ipaddress
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from camera_discovery import (
    CameraIpDiscovery,
    normalize_mac,
    parse_neighbor_table,
    parse_private_subnets,
    read_local_ipv4_subnets,
    read_neighbor_table,
)


TARGET_MAC = "60-15-6F-20-4A-F0"
TARGET_NORMALIZED = "60156F204AF0"


class CameraDiscoveryTests(unittest.TestCase):
    def setUp(self) -> None:
        self.directory = tempfile.TemporaryDirectory()
        self.state_path = Path(self.directory.name) / "camera-ip-state.json"
        self.addCleanup(self.directory.cleanup)

    def create_discovery(self, **kwargs) -> CameraIpDiscovery:
        kwargs.setdefault("state_path", self.state_path)
        return CameraIpDiscovery(**kwargs)

    def test_normalizes_hyphen_colon_and_separator_free_mac_values(self) -> None:
        self.assertEqual(normalize_mac("60-15-6F-20-4A-F0"), TARGET_NORMALIZED)
        self.assertEqual(normalize_mac("60:15:6f:20:4a:f0"), TARGET_NORMALIZED)
        self.assertEqual(normalize_mac("60156F204AF0"), TARGET_NORMALIZED)

    def test_rejects_malformed_mac_values(self) -> None:
        for value in ("", "60-15-6F-20-4A", "60:15:6F:20:4A:GG", "60-15-6F-20-4A-F0-11"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize_mac(value)

    def test_parses_neighbor_tables_and_ignores_public_addresses(self) -> None:
        result = parse_neighbor_table("""
Interface: 10.20.0.1 --- 0x6
  Internet Address      Physical Address      Type
  10.20.6.237            60-15-6f-20-4a-f0     dynamic
  10.20.6.250            60:15:6F:20:4A:F0     Reachable
  10.20.6.251            60156F204AF0          dynamic
  8.8.8.8                60-15-6f-20-4a-f0     dynamic
""")
        self.assertEqual(result, {
            "10.20.6.237": TARGET_NORMALIZED,
            "10.20.6.250": TARGET_NORMALIZED,
            "10.20.6.251": TARGET_NORMALIZED,
        })

    def test_reads_windows_neighbor_command_output_without_exposing_credentials(self) -> None:
        with patch(
            "camera_discovery._run_capture",
            return_value="10.20.6.250 60-15-6f-20-4a-f0\n",
        ):
            self.assertEqual(read_neighbor_table(), {"10.20.6.250": TARGET_NORMALIZED})

    def test_discovers_only_private_windows_interface_subnets(self) -> None:
        with patch(
            "camera_discovery._run_capture",
            return_value="10.20.6.1/19\n192.168.1.12/24\n8.8.8.2/24\n169.254.1.1/16\n",
        ):
            networks = read_local_ipv4_subnets()
        self.assertEqual({str(network) for network in networks}, {"10.20.0.0/19", "192.168.1.0/24"})

    def test_only_accepts_rfc1918_camera_subnets(self) -> None:
        result = parse_private_subnets((
            "10.20.6.1/19",
            "192.168.1.11/24",
            "8.8.8.0/24",
            "0.0.0.0/0",
            "not-a-network",
        ))
        self.assertEqual({str(network) for network in result}, {"10.20.0.0/19", "192.168.1.0/24"})

    def test_finds_camera_after_lease_changes_and_persists_the_new_last_known_ip(self) -> None:
        neighbors = {"192.168.1.9": "001122334455"}

        def probe(ip_address: str, _port: int, _timeout: float) -> bool:
            if ip_address == "192.168.1.10":
                neighbors[ip_address] = TARGET_NORMALIZED
                return True
            return ip_address == "192.168.1.9"

        status_updates = []
        discovery = self.create_discovery(
            target_mac=TARGET_MAC,
            last_known_ip="192.168.1.9",
            configured_subnets="192.168.1.8/30",
            neighbor_reader=lambda: dict(neighbors),
            subnet_reader=lambda: [ipaddress.ip_network("192.168.1.8/30")],
            port_probe=probe,
            status_callback=lambda *values: status_updates.append(values),
        )

        self.assertEqual(discovery.discover(), "192.168.1.10")
        saved = json.loads(self.state_path.read_text(encoding="utf-8"))

        self.assertEqual(saved, {"camera_mac": TARGET_NORMALIZED, "last_known_ip": "192.168.1.10"})
        self.assertEqual([item[0] for item in status_updates], ["discovering", "found"])

    def test_neighbor_match_is_checked_against_rtsp_reachability(self) -> None:
        subnet_reader = Mock(return_value=[])
        probe = Mock(return_value=True)
        discovery = self.create_discovery(
            target_mac=TARGET_MAC,
            neighbor_reader=lambda: {"10.20.6.250": TARGET_NORMALIZED},
            subnet_reader=subnet_reader,
            port_probe=probe,
        )
        self.assertEqual(discovery.discover(), "10.20.6.250")
        subnet_reader.assert_not_called()

    def test_public_subnet_is_never_probed(self) -> None:
        probe = Mock(return_value=True)
        discovery = self.create_discovery(
            target_mac=TARGET_MAC,
            neighbor_reader=lambda: {},
            subnet_reader=lambda: [ipaddress.ip_network("8.8.8.0/30")],
            port_probe=probe,
        )
        self.assertIsNone(discovery.discover())
        probe.assert_not_called()

    def test_unverified_last_known_address_is_not_used(self) -> None:
        probe = Mock(return_value=True)
        discovery = self.create_discovery(
            target_mac=TARGET_MAC,
            last_known_ip="8.8.8.8",
            neighbor_reader=lambda: {},
            subnet_reader=lambda: [],
            port_probe=probe,
        )
        self.assertIsNone(discovery.discover())
        probe.assert_not_called()


if __name__ == "__main__":
    unittest.main()
