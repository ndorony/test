# Capture Point team server (צוות / Team)

SOLO needs only the static page and the cached assets; it works offline and never contacts a server. **Team** connects to a small Node process that hosts open **team rooms**. Picking Team shows the rooms already open on that server (who opened it, the match type, pilots and time left): join one with a click, or open a new room starting with the match type you picked. In a room all humans play together on blue against the red Iron Unit. There are no room codes, no host and no ready-up; a room closes by itself when its last pilot has left. Use Node 22.4+ and npm. Run every command from the repository root.

## On one computer

Terminal one: any static web server for the app, for example

~~~powershell
python -m http.server 8802 --bind 127.0.0.1
~~~

Terminal two: install the server's single dependency (`ws`) once, then start it.

~~~powershell
npm ci --prefix server/capture-point
node server/capture-point/server.js
~~~

Open http://127.0.0.1:8802/, choose Capture Point, pick **צוות / Team**, enter a nickname and press **פתיחת חדר חדש / Open a new room**. A second browser profile or a second device that picks Team sees that room in **חדרים פתוחים / Open rooms** and joins it with **הצטרפות / Join**, at any moment. Use different learning accounts or local profiles so progress does not overlap.

## Other devices on a trusted LAN (phones, tablets, another computer)

Bind both processes to the network and open the page through the computer's LAN address (for example `192.168.1.20`; find it with `ipconfig`).

~~~powershell
python -m http.server 8802 --bind 0.0.0.0
~~~

~~~powershell
$env:HOST='0.0.0.0'; node server/capture-point/server.js
~~~

On every device open `http://192.168.1.20:8802/`. The browser connects to `ws://<the page's host name>:8787` by default, so nothing else needs configuring. If the server runs elsewhere or on another port, type its address (for example `192.168.1.30:9000` or `ws://192.168.1.30:9000`) in **Team server address** on the game's Settings page (entry screen); the choice is remembered on that device. The **TEAM** option appears only after that server has answered; while it is not reachable the entry screen shows SOLO alone and asks again quietly (every 30 s, then less often, up to every 5 minutes). HTTPS pages need `wss://` through a TLS terminator; the camera aim also needs a secure context. Windows Firewall may ask to allow Node and Python on private networks the first time.

Serve only the app files to the network; do not expose other folders. Plain WebSocket traffic is unencrypted and there are no accounts or moderation. Do not publish the server on the internet.

## Server settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `HOST` | `127.0.0.1` | Interface to listen on; `0.0.0.0` for the LAN. |
| `PORT` | `8787` | WebSocket port. |
| `ORIGINS` | same host | Comma-separated extra page origins allowed to connect (scheme, host and port). |
| `INTERMISSION` | `15` | Seconds of shared results between matches. |
| `LENGTH` | per mode | Match length in seconds (testing). |
| `MODES` | `domination,hardpoint,datarun,defense` | Rotation order; a new room starts at its chosen type. Unknown names are ignored. |
| `ROOMS` | `8` | Most rooms open at once. |
| `STATS` | off | When set, prints step time, snapshot size and player count every 10 s. |

Example: `$env:MODES='hardpoint,datarun'; $env:INTERMISSION='10'; node server/capture-point/server.js`. Stop with Ctrl+C. A restart ends the current match; clients reconnect and drop into the new one.

## How a team room works

- **Lobby.** On the entry screen the page first asks the server once for its room list, only to decide whether to show TEAM (one short connection, closed again if SOLO is chosen). While the Team panel is open the page keeps one light connection that only receives the room list (about once a second when something changes). It takes no slot and sends nothing but the request. A full room shows "מלא / Full"; a room that closed in the meantime, a full room or a server at its room limit each show a clear message, with the list still there and SOLO on offer.
- **Always on.** A room's match runs while at least one of its pilots is connected. A pilot who joins drops in at the bunker with an empty magazine and studies for rounds (15/10/5/5 per correct answer for beginner/easy/normal/hard), exactly as in SOLO. When the match ends everyone sees the same results and an intermission countdown, then the next match type in the rotation starts automatically.
- **Teams.** All humans are blue. The creator selects beginner, easy (default), normal or hard. The server keeps that choice across all matches; joining pilots use the room level and cannot override it. See CAPTURE_POINT_SPEC.md §14 for team scaling and rewards. Up to 16 pilots (`cap`); the 17th sees a "team is full" message and can play SOLO.
- **Team awareness.** Roster with name, loadout and state (in the field, studying, down, away). Teammates have name tags in the world and arrows on the minimap. Team kill feed, join/leave notices and announcements. **B / ping** places a marker that every teammate sees for 8 seconds.
- **Study stays local.** Questions, answers, scores and progress never leave the device. The only learning-related message is `{type:'reward', kind:'study'}` (the server assigns rounds by room difficulty), limited to one every 700 ms per pilot. The magazine is 15 and the reserve 985 (1,000 total).
- **Reconnect.** A dropped connection keeps the pilot's slot, score and ammunition for 25 seconds; the browser retries automatically (up to 8 attempts) and resumes the same slot. A hidden tab pauses the pilot (protected and shown as away in the roster) while the match goes on; leaving the route or pressing Leave closes the connection and frees the slot at once. If the server cannot be reached the page says so in Hebrew or English and offers SOLO.

## Protocol

- Version **13** (`CaptureSession.version` in `games/capture-point/session.js`, shared with the server). A client with another version is refused with a clear message. Errors: `full` (room or server), `gone` (room closed), `rooms` (room limit), `missing` (resume token expired), `error`.
- Lobby: `{version, lobby:true}`; the server answers `{version, lobby:{rooms:[{id, owner, difficulty, mapId, mode, next, phase, humans, cap, full, left}], max, open}}` and repeats it when it changes.
- Client → server: `{version, team:true, name, kit, room:'<id>'|'new', mode?, difficulty?, mapId?}` to join (or `{…, token}` to resume a slot), then commands allowed by `clean()`: `input`, `protect`, `reward` (study only), `reload`, `ping`, `pulse`, `claim`, `throw`, `deploy`, `swap`, each with a sequence number. Every discrete command has a minimum gap (`serve.GAPS`); at most 100 messages per second are processed per socket.
- Server → client: snapshots at 12 Hz from a 36 Hz simulation per room: the match info (`id`, `phase` live/break, `mode`, `next`, seconds `left`, `humans`, `cap`, `room`, `owner`), the pilot's own full record as `you`, the other pilots reduced to public fields, robots, the room’s fixed mapId, zones with elevation y, mode state (active hardpoint, data cores, waves, pings), recent events and traces. Numbers are rounded to 0.01. The resume token is sent only to its owner.
- Never add curriculum, answers, scores, account names or identifiers to this protocol.

## Measured load

Rooms are stepped independently, so the cost grows with the number of busy rooms. `node tests/capture_network_test.js` runs 12 independent pilots in one room over real WebSockets and prints the load: about 11.5 KB average per snapshot (max ~12.5 KB, i.e. ~140 KB/s per pilot at 12 Hz) and about 3 ms average per 36 Hz simulation step on a desktop CPU (≈10% of one core). The `--pipe` flag runs the same test over local IPC where TCP loopback is blocked.
