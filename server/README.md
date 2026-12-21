---
title: Козёл — сервер
emoji: 🐐
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 7860
---

# Козёл — справочка

Ссылки: [корневой README](../../README.md) · [PROTOCOL.md](../../docs/PROTOCOL.md) · [RULES.md](../../docs/RULES.md)

Сервер карточной игры «Козёл» (4 игрока, команды 2×2). Node.js + TypeScript + Socket.IO, состояние в памяти, без БД.

## Подключение

- WebSocket: `io(SERVER_URL)` (Socket.IO v4)
- Healthcheck: `GET /` или `GET /health` → `{ ok: true }`
- Порт: `PORT` (по умолчанию 7860 на HF Spaces)

## Протокол

Клиент → сервер: `join {nickname}`, `playCard {cardId}`, `nextDeal`, `restart`.
Сервер → клиент: `joined`, `state` (индивидуально, чужие руки скрыты), `event` (общие события раздачи), `error {message}`.
