# Todo — Козел (Kozel)

## Next Steps (priority order)

- [P1] Разобраться, почему на проде (Render) сервер не отвечает на `join` при живом соединении:
      задеплоена диагностика (`GET /health` → `diag`), прогнать проб и прочитать счётчики.
- [P1] Живой тест с пользователем: 1 человек + 3 бота на устройствах/эмуляторах через https://kozel.onrender.com
      (на экране входа — поле «Адрес сервера»; web не работает — нет react-dom/react-native-web).
- [P2] Этап 3: коды комнат (сейчас один инстанс комнаты = все подключившиеся попадают в одну партию).

## Done (checking off as completed)

- [x] Деплой: GitHub `Mirakurik/kozel` → Render web service (free, Singapore, Node 24.x) → https://kozel.onrender.com;
      health `{"ok":true}`; но продакшн-смоук smoke-bots провалился (join без ответа) — см. PROGRESS.md.
- [x] Диагностика: локальный прогон на Node 22 и Node 24.13.0 (скачанный бинарник) — всё работает;
      проб curl (сырой engine.io polling) — сессия уничтожается сразу после приёма join-пакета.
- [x] Временная прода-диагностика в `/health` (diag.ts): счётчики + последние ошибки + отпечаток запроса.
- [x] HF Spaces отклонён: Docker Spaces требуют платный PRO (изменение политики, дек. 2026); Static Spaces не подходят.
- [x] Настройки Render: build `cd server && npm ci && npm run build`, start `cd server && npm start`
      (Root Directory нельзя менять после создания сервиса).
- [x] Добавлены `.gitignore`, `render.yaml` (Blueprint), `server/.nvmrc`; README.md обновлён (раздел Deployment).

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