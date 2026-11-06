# Tapo MAC discovery gateway update

I-update ang mga kasamang file sa kasalukuyang ALPASFARM project root. Huwag palitan ang `.env`, `.venv`, private model weights, o anumang file sa `camera-gateway/state/`. Ang dating `CAMERA_IP` sa `.env` ay last-known address lang at ibe-verify muna laban sa camera MAC bago gamitin.

Kapag may bagong IP lease, hahanapin ng gateway ang MAC sa Windows neighbor/ARP table at sa private subnet ng aktibong network. Kailangang nasa parehong LAN/VLAN ang gateway at camera, o may network route na nagbibigay ng neighbor-level access.

Pagkatapos kopyahin ang files at ma-deploy ang matching ALPASFARM API/database update, buksan ang PowerShell sa folder na may `gateway.py` at patakbuhin:

```powershell
.\.venv\Scripts\python.exe gateway.py
```

Panatilihing pareho ang `ALPASFARM_API_URL` at `CAMERA_GATEWAY_TOKEN` sa nakatakda sa live VPS. Hindi nire-reset ng IP reconnection ang active overnight counting session o database totals. Makikita pa rin ang bounding boxes kapag nakakita ang model ng kambing o tupa.
