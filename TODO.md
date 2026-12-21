# Todo — Козел (Kozel)

## Next Steps (priority order)

- [P1] Живой тест с пользователем: 1 человек + 3 бота на устройствах/эмуляторах (`npx expo start`, web не работает — нет react-dom/react-native-web).
- [P1] Деплой на Hugging Face Spaces: ждём аккаунт и Write-токен; `server/Dockerfile` готов;
      проект не git-репозиторий → нужен `git init`/commit/push; затем проверка WebSocket по публичному URL.

## Done (checking off as completed)

- [x] Боты: `addBot` (только фаза 'waiting'), никнеймы «Бот N» с проверкой коллизий, `isBot` в PlayerState/ClientPlayer;
      стратегия — случайная легальная карта через `Game.legalCards(seat)`; задержка хода 700 мс + джиттер ≤800 мс.
- [x] Авто-ход при отключении: 30 с (`OFFLINE_TURN_DELAY_MS`), таймер в Room, пересоздаётся в `sync()` → `scheduleTurn()`.
- [x] Клиент: кнопка «🤖 Добавить бота» (WaitingScreen), 🤖-маркеры в SeatSlot и OpponentBox, `GameClient.addBot()`.
- [x] Тесты: +8 тестов ботов/legalCards — **110/110 vitest passing**; `tsc --noEmit` сервера и клиента — 0 ошибок.
- [x] Headless-смоук №1 (`client/scripts/smoke-bots.mjs`): 1 человек + 3 бота, полная партия до gameOver — УСПЕХ.
- [x] Headless-смоук №2 (`client/scripts/smoke-offline.mjs`): авто-ход за отключившимся через ~31 с — УСПЕХ.
- [x] `docs/PROTOCOL.md` обновлён (addBot, isBot, поведение ботов/авто-хода); PROGRESS.md, TODO.md обновлены.
- [x] Engine modules implemented: cards, deck, trumps, trick, catch, scoring, game, config, state.
- [x] Server: src/index.ts, src/room.ts, dist build, production health check.
- [x] Expo client: App.tsx, all screens, rules mirror, 0 TypeScript errors.
- [x] E2E smoke test PASSED (4 sockets → join → deal 1 → dealEnd → "пара" → deal 2).
- [x] `README.md`, `PROGRESS.md`, `TODO.md` created.
- [x] `docs/PROTOCOL.md`, `docs/RULES.md` created.
- [x] `server/README.md` updated with links.
- [x] `docs/` directory created.
- [x] Fixed auto-start test ("полная комната автоматически начинает раздачу"): `const g = gameWithPlayers()` so players join and auto-start triggers.
- [x] Fixed `craftEndgame` helper in `server/test/game.test.ts`: new signature `(g, hands: Card[][], scores, tricksTaken = [0, 0])`, direct per-seat hand assignment, no filler cards. All 5 failing tests fixed (валидация ×3, очки ×2) — engine was correct; tests updated to winner-takes-all logic (As,Kh,Qd,10d → Qd wins, 28 pts to team 0).
- [x] `npx vitest run` → **102/102 tests passing** (2026-12-21), `tsc --noEmit --strict` on tests: 0 errors.
- [x] Investigated `Shell.NotFoundError` on background server startup — NOT reproducible: `node dist/index.js` in `server/` starts fine, `/health` → `{"ok":true}`. Closed.
- [x] Cleaned language contamination in test file (Latin «swojego», Chinese «结束» fragments → proper Russian).