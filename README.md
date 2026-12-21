# Козел (Kozel) — Online Multiplayer Card Game

**4 players, teams 0+2 vs 1+3**. Simplified MVP: one room, in-memory state, no database, free hosting (Hugging Face Spaces Docker).
Supports **computer opponents (bots)** and **auto-play for disconnected players**.

## Architecture

- **Server** (`server/`): Node.js + TypeScript + Socket.IO. Engine in `server/src/engine/` (cards, deck, trumps, trick, catch, scoring, game, config, state). Port 3000. Health: `{"ok":true}`.
- **Client** (`client/`): React Native + Expo (TypeScript, SDK 52). Screens: Login, Waiting, Game. Rules mirror in `client/src/rules.ts` for card dimming. Expo app port 7860 (via Tunnel or LAN).
  - Web mode (`expo start --web`) is **not** available — `react-dom`/`react-native-web` are not installed. Use devices/emulators or Expo Go.

## Quick Start

| Mode | Command |
|------|---------|
| **Server dev** | `cd server && npm run dev` (or `node dist/index.js`) |
| **Client dev** | `cd client && npx expo start` (device/emulator/Expo Go — not web) |
| **Build server** | `cd server && npm run build` (output: `dist/index.js`) |
| **Headless smoke** | `node server/dist/index.js` + `node client/scripts/smoke-bots.mjs` / `smoke-offline.mjs` |
| **Docker (HF Spaces)** | See `server/Dockerfile` — multi-stage `node:22-alpine`, app port 7860 |

## Bots & Auto-play

- **Bots**: added via the `addBot` event (waiting phase only) or the «🤖 Добавить бота» button.
  A bot plays a random legal card after 700 ms + up to 800 ms jitter. Nicknames «Бот 1»…«Бот 4».
- **Auto-play on disconnect**: if it's a disconnected player's turn, the server plays for them after 30 s.

## Deployment

- **Hugging Face Spaces**: `sdk: docker`, `app_port: 7860`. Uses `server/Dockerfile` + `server/README.md` YAML.
- **Server** listens on port 3000, CORS `origin: '*'`.
- **Client** connects to `http://localhost:3000` (dev) or HF Spaces URL (prod).

## Protocol (summary)

- **client → server**: `join {nickname}`, `playCard {cardId}`, `nextDeal`, `restart`, `addBot`
- **server → client**: `joined`, `state` (per-socket hands), `event` (broadcast), `error {message}`

See `docs/PROTOCOL.md` for full details.