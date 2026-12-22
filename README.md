# Козел (Kozel) — Online Multiplayer Card Game

**4 players, teams 0+2 vs 1+3**. Simplified MVP: one room, in-memory state, no database, free hosting (Render.com).
Supports **computer opponents (bots)** and **auto-play for disconnected players**.
**Production**: https://kozel-q1hk.onrender.com

## Architecture

- **Server** (`server/`): Node.js + TypeScript + Socket.IO. Engine in `server/src/engine/` (cards, deck, trumps, trick, catch, scoring, game, config, state). Port 3000. Health: `{"ok":true}`.
- **Client** (`client/`): React Native + Expo (TypeScript, SDK 52). Screens: Login, Waiting, Game. Rules mirror in `client/src/rules.ts` for card dimming. Expo app port 7860 (via Tunnel or LAN).
  - Web mode (`npx expo start --web`) works: `react-dom`/`react-native-web`/`@expo/metro-runtime`
    are installed (SDK 52 versions); open http://localhost:8081.

## Quick Start

| Mode | Command |
|------|---------|
| **Server dev** | `cd server && npm run dev` (or `node dist/index.js`) |
| **Client dev** | `cd client && npx expo start` (device/emulator/Expo Go — not web) |
| **Build server** | `cd server && npm run build` (output: `dist/index.js`) |
| **Headless smoke** | `node server/dist/index.js` + `node client/scripts/smoke-bots.mjs` / `smoke-offline.mjs` |
| **Docker (HF Spaces)** | See `server/Dockerfile` — multi-stage `node:22-alpine`, app port 7860 |

## Bots, Auto-play & Reconnect

- **Bots**: added via the `addBot` event (waiting phase only) or the «🤖 Добавить бота» button.
  A bot plays a random legal card after 700 ms + up to 800 ms jitter. Nicknames «Бот 1»…«Бот 4».
- **Auto-play on disconnect**: if it's a disconnected player's turn, the server plays for them after 30 s.
- **Rejoin by nickname**: after a connection drop the client re-sends `join` with the same nickname;
  the server returns the player to their seat instead of «никнейм уже занят».
- **Idle kick**: a socket silent for 30 minutes is disconnected (safe — the player can rejoin at any time).
- **Game UI**: trick cards appear near the player who played them; a `trickEnd` flash shows who took
  the trick (spring-in banner near the winner's seat, auto-hide ~1.5 s); team chips near each player.

## Deployment

- **Production**: https://kozel-q1hk.onrender.com — Render.com, free web service (region Frankfurt, Node 24.x).
  Health: `GET /health` → `{"ok":true,"diag":{…}}`. Free tier sleeps after 15 min idle (cold start ~30–60 s).
  **Note**: the subdomain `kozel.onrender.com` is taken by a third-party service, so Render auto-assigned
  the `-q1hk` suffix. Do not test against `kozel.onrender.com` — it is NOT this server.
- **Render service settings** (manual web service, repo `Mirakurik/kozel`, branch `main`):
  - Build Command: `cd server && npm ci && npm run build`
  - Start Command: `cd server && npm start`
  - The `cd server` prefix is required: `package.json` lives in `server/`, and Root Directory
    can't be changed after service creation. `render.yaml` in the repo is the Blueprint equivalent.
- **Hugging Face Spaces** — not used: Docker Spaces now require a paid PRO subscription
  (free tier = Static Spaces only, which can't run a Node/WebSocket server). `server/Dockerfile`
  is kept for reference (node:22-alpine, port 7860).
- **Server** listens on `PORT` (3000 locally; Render sets its own), CORS `origin: '*'`.
- **Client** connects to `http://localhost:3000` (dev) or `https://kozel-q1hk.onrender.com` (prod);
  the address is entered on the login screen («Адрес сервера»).
- **Admin clear-room**: `POST /admin/clear-room?key=…` сбрасывает комнату в `waiting`,
  удаляя ботов и призраков (живых игроков не трогает). Ключ задаётся env-переменной
  **`CLEAR_ROOM_KEY`** в дашборде Render (синхронизируется с репозиторием не будет —
  это секрет). Если env не задан, эндпоинт возвращает 403. Детали: `docs/PROTOCOL.md`
  → «Admin HTTP Endpoint».

## Protocol (summary)

- **client → server**: `join {nickname}`, `playCard {cardId}`, `nextDeal`, `restart`, `addBot`
- **server → client**: `joined`, `state` (per-socket hands), `event` (broadcast), `error {message}`

See `docs/PROTOCOL.md` for full details.