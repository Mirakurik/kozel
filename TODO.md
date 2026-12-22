# Todo — Козел (Kozel)

## Next Steps (priority order)

- [P0] **Этап 5 — быстрые UI-хвосты + очистка комнаты** (план согласован
      2026-12-22; файл плана: `PLAN_STAGE5.md`).
  - [x] Шаг 0 — живой тест игроком на проде завершён (прод `ed8096e`):
        ♦A, черпак, анимация ×1.5, бейдж «D» подтверждены игроком;
        разрешение на пуш получено (2026-12-22).
  - [x] Шаг 1 — UI-хвосты (2026-12-22, только клиент):
    1. `TeamChip` добавлен в `OpponentBox` (над ником, без чипа у пустого
       места) — чипы команд у всех четырёх мест;
    2. чистка RNW-депрекейшнов: хелпер `client/src/shadow.ts`
       (`shadow()`/`textShadow()`; web → CSS `boxShadow`/`textShadow`,
       iOS/Android → классический `shadow*`/`textShadow*` + `elevation`
       вызывающего стиля — вид native не меняется); применён в
       `Card`/`CardBack`/`TableBackground`/`WinDialog`/`GameScreen`/`App`;
       прямых `shadow*`/`textShadow*` в стилях не осталось;
    3. ревизия TODO.md выполнена — слоты взятки и плашка победителя
       списаны в Done (подтверждены живым тестом).
    Проверки: client+server `tsc --noEmit` — 0; Metro-бандл — HTTP 200;
    headless Chrome — DOM рисуется, 0 JS-ошибок, 0 warning'ов о
    деприкейшнах.
  - [x] Шаг 2 — очистка комнаты (Вариант А, 2026-12-22):
    1. админ-эндпоинт `POST /admin/clear-room?key=…` (`server/src/index.ts`):
       ключ сверяется с env `CLEAR_ROOM_KEY` (дашборд Render, `timingSafeEqual`);
       env не задан / ключ неверен → 403; иначе `Room.clearRoom()` →
       `200 { ok: true, removed, kept }`;
    2. `Room.clearRoom()` (`server/src/room.ts`): сброс в `waiting`, удаление
       ботов и призраков (`connected=false`), живые игроки пересаживаются
       через `join`, привязки `seatBySocket`/`socketIdBySeat` пересобираются,
       отложенный ход отменяется; идемпотентно; если остались все 4 живых —
       движок авто-стартует новый матч; счётчик `diag.clears`;
    3. тесты: `server/test/room.test.ts` — 7 тестов (боты/призраки/пересадка/
       привязки/идемпотентность/4 живых → авто-старт) — **123/123 vitest**;
    4. смоук-скрипт `client/scripts/smoke-clear-room.mjs` — щупает прод,
       засоряет комнату, чистит, сам убирает за собой даже при провале;
    5. доки: `docs/PROTOCOL.md` (раздел «Admin HTTP Endpoint»), README
       (env `CLEAR_ROOM_KEY`), render.yaml (комментарий).
    Авто-очистка при join НЕ сделана (опция плана) — риск сломать rejoin
    по нику; основную боль закрывают эндпоинт + смоук.
    ⚠️ Требуется вручную: env `CLEAR_ROOM_KEY` в дашборде Render.
  - [ ] Шаг 3 (опционально) — E2E протокольный тест (4 клиента
        socket.io-client против локального сервера; ♦A + `firstDeal` + черпак
        по wire; нужен `Room.dispose()`).
- [P0] **Этап 4 — Windows-стиль UI** (запрос игрока 2026-12-22; спека: `docs/UI_STYLE.md`,
      план: `/home/kelt/.opencode/plan/windows-style-ui.md`). Полный XP-look классических
      «Червы/Пики» + тренды современных карточных игр. Решения игрока: полный рестайл;
      `react-native-linear-gradient` — да; карты взятки в центр — да.
  - [x] Фаза 0 — Документация: `docs/UI_STYLE.md` + этот файл. (2026-12-22, `12f2a07`)
  - [x] Фаза 1 — Тема и стол: `client/src/theme.ts`, установка
        `react-native-linear-gradient`, `TableBackground` (дерево+сукно с градиентом),
        корни экранов на прозрачный фон. (2026-12-22)
  - [x] Фаза 2 — Карты: классическое лицо (тень, рамка, индекс), glow играбельных карт,
        `CardBack.tsx` (рубаха с узором), деликатный козырь (золотой акцент вместо рамки). (2026-12-22)
  - [x] Фаза 3 — Стол: аватары+кольца команд+золотой пульс хода (`TurnPulse`),
        карты взятки в центр (`TrickArea`, 4 слота крест-накрест), анимация сбора
        взятки (`FlyingCard`/`TrickFlightLayer`, карты улетают к победителю),
        анимация раздачи (`HandCard`, staggered slide-in), веер рубашек у
        соперников (`BackFan`). (2026-12-22)
  - [x] Фаза 4 — Интерфейс: Win95-бевел-кнопки (`WinButton`, green/gold/gray),
        диалоги dealEnd/gameOver и форма входа = окна Windows (`WinDialog`,
        синяя полоса заголовка), табло счёта (тёмная врезанная панель),
        Login/Waiting на новой теме. (2026-12-22)
  - [~] Фаза 5 — Проверка: ✅ `tsc --noEmit`, web-бандл Metro — 200, server
        116/116 vitest, доки обновлены, коммит+push `12ff5e2`; ✅ render error
        исправлены (см. ниже); ✅ живой тест игроком проведён — раунд 1
        исправлены (карты вне хода, панели счёта — см. «Фиксы живого теста»
        в Done); ✅ раунд 2 исправлены (♦A/черпак — регрессионные тесты,
        анимация ×1.5 — `FLY_TO_WINNER_MS` 750, бейдж дилера `DealerBadge`,
        `firstDeal` в протоколе — см. Done); ✅ прод развёрнут (`ed8096e`,
        комната чиста, `firstDeal` подтверждён щупом); ✅ живой тест игроком
        проведён (этап 5, Шаг 0 — ♦A/черпак/анимация/бейдж подтверждены).
  - [x] Фикс render error (2026-12-22, браузерный тест игрока): белый экран,
        `Uncaught TypeError: (0 , _index.requireNativeComponent) is not a function`.
        Корень: `react-native-linear-gradient@2.8.3` не имеет web-реализации —
        на web вызывает `requireNativeComponent('BVLinearGradient')`, который
        `react-native-web@0.19.13` не экспортирует; модуль выполняется на
        верхнем уровне → падает вся загрузка бандла. Фикс:
        `expo-linear-gradient@14.0.2` (named `LinearGradient`, API drop-in) в
        `TableBackground.tsx`/`WinDialog.tsx`, старый пакет удалён. Проверки:
        tsc — 0 ошибок; бандл — HTTP 200 (2.56 МБ), crash-пути нет; headless
        Chrome — `Running application "main"`, экран входа в DOM, ошибок нет;
        113/113 vitest; smoke-bots — УСПЕХ (5 раздач / 104 хода / 84 с).
        Известный безвредный warning: RNW-депрекейшн `shadow*` → `boxShadow`
        (P2-чистка, не ошибка).
  - Отложено (вернуться при наличии времени): «едущая» карта из руки в слот центра;
    веер своей руки с поворотом.

- [P1] **Этап 2 — UI/UX + стабильность соединения** (запрос игрока 2026-12-22; детали в PROGRESS.md):
  - [x] Карты взятки раскладывать возле соответствующих игроков (низ/лево/верх/право), а не в ряд в центре.
        Реализовано в фазе 3 этапа 4: `TrickArea` — 4 слота крест-накрест возле мест
        (`slotOf`/`seatOfSlot`). Подтверждено живым тестом (этап 5, Шаг 0). (2026-12-22)
  - [x] Анимация «кто забрал взятку»: по событию `trickEnd` — всплывающая плашка с картами и ником
        победителя возле его места + подсветка его места; автоскрытие ~1.5 с.
        Реализовано в фазе 3 этапа 4: `TrickFlashBanner` + подсветка `seatWin`
        (`TRICK_FLASH_MS`). Подтверждено живым тестом (этап 5, Шаг 0). (2026-12-22)
  - [x] Чуть крупнее шрифт строки «команда: штраф / очки / трюки» в шапке —
        заменено: счёт перенесён по бокам от верхнего игрока, очки крупно
        (18px) — см. «Фиксы живого теста» в Done. (2026-12-22)
  - [x] Метки «Команда 1/2» возле игроков: цветной чип у своего места и у каждого OpponentBox
        (партнёр — та же команда, левый/правый — противоположная; места 0+2 vs 1+3).
        Реализовано: `TeamChip` — у своей плашки и в `OpponentBox` (этап 5, Шаг 1). (2026-12-22)
  - [x] Стабильность: **rejoin по нику** на сервере (после обрыва игрок возвращается на своё место
        вместо «никнейм уже занят»), pingInterval 30s / pingTimeout 60s (сервер+клиент),
        handshake timeout 20s (холодный старт Render); idle-кик сокета после 30 мин молчания
        (безопасно благодаря авто-rejoin). Реализовано в фазе 3 этапа 4
        (`room.ts` rejoin, `index.ts` ping 30_000/60_000, `socket.ts` timeout 20_000,
        diag `rejoins`/`idleKicks`).
- [P1] Живой тест с пользователем: 1 человек + 3 бота через https://kozel-q1hk.onrender.com.
      **Web-версия теперь работает** (`npx expo start --web`: поставлены react-dom/react-native-web
      + expo-asset). Expo Go в Google Play (SDK 58) несовместим с проектом SDK 52 — либо браузер,
      либо Expo Go для SDK 52: https://expo.dev/go?sdkVersion=52&platform=android&device=true
      ✅ **Тест проведён** (этап 5, Шаг 0): ♦A, черпак, анимация ×1.5, бейдж «D» подтверждены;
      замечаний нет. Прод развёрнут (`ed8096e`). Push в `main` разрешён (авто-деплой + обнуление
      комнаты — принято как штатное поведение; очистка комнаты — Этап 5, Шаг 2).
      Принудительный редеплой: `POST https://api.render.com/v1/services/srv-dcknfm9ksfps73et9tsg/deploys`.
- [P2] Этап 3: коды комнат (Вариант Б — создание/вход по коду, лобби,
      мульти-комнаты). Крупная правка протокола и экранов — отдельное
      продуктовое решение (обсудить с игроком). Малая часть проблемы —
      очистка комнаты (Вариант А) — взята в этап 5, Шаг 2 (`PLAN_STAGE5.md`).

## Done (checking off as completed)

- [x] **Этап 5, Шаг 2 — очистка комнаты (2026-12-22, сервер)** — «загрязнение
       комнаты» больше не блокирует тесты:
       (1) `POST /admin/clear-room?key=…` (`server/src/index.ts`): ключ из env
       `CLEAR_ROOM_KEY` (дашборд Render), сравнение `timingSafeEqual`; env не
       задан/пуст → 403 «эндпоинт выключен», неверный ключ → 403; успех →
       `200 { ok: true, removed, kept }`;
       (2) `Room.clearRoom()` (`server/src/room.ts`): новый `Game`, фаза
       `waiting`; боты и призраки (`connected=false`) удалены; живые игроки
       пересажены через `join` (порядок мест 0..3), привязки
       `seatBySocket`/`socketIdBySeat` пересобраны, отложенный ход отменён;
       идемпотентно; все 4 живых → движок авто-стартует матч; `diag.clears++`;
       (3) `server/test/room.test.ts` — 7 vitest-тестов на фейковых сокетах
       (без сети): боты, призраки, пересадка живых, пересборка привязок
       (новый игрок занимает место — главная боль прода), идемпотентность,
       4 живых → авто-старт; **123/123 vitest**, client+server tsc — 0;
       (4) `client/scripts/smoke-clear-room.mjs` — headless-смоук №3: щупает
       /health и эндпоинт, засоряет комнату (join + 3 бота), чистит, проверяет
       waiting/боты/живого, новый игрок входит; самоочистка при провале; без
       ключа только щупает /health (комнату не трогает);
       (5) доки: `docs/PROTOCOL.md` (§ «Admin HTTP Endpoint»), README
       (Deployment: env `CLEAR_ROOM_KEY`), render.yaml (комментарий),
       `PLAN_STAGE5.md`. Авто-очистка при join не сделана (риск сломать
       rejoin по нику). Локальная проверка: сервер с ключом + смоук — УСПЕХ.
       ⚠️ Вручную: env `CLEAR_ROOM_KEY` в дашборде Render (иначе 403).

- [x] **Этап 5, Шаг 1 — UI-хвосты (2026-12-22, только клиент)** — два пункта
      плана + ревизия TODO:
      (1) `TeamChip` в `OpponentBox` (`GameScreen.tsx`): чип команды над ником
      под guard «место занято» — у всех четырёх мест; у своей плашки чип был
      раньше; пустое место — без чипа;
      (2) чистка RNW-депрекейшнов `shadow*`/`textShadow*`: создан хелпер
      `client/src/shadow.ts` — `shadow(color, radius, {offset?, opacity?})` и
      `textShadow(color, radius, offset?)`; на web ветка `Platform.OS === 'web'`
      шьёт CSS `boxShadow`/`textShadow` (альфа вшивается в hex-цвет через
      `withAlpha`), на iOS/Android — классический `shadow*`/`textShadow*`
      (вид native не меняется; `elevation` остаётся в вызывающем стиле —
      Android рисует тень им). Применён в `Card` (лицо + glow играбельных),
      `CardBack`, `TableBackground`, `WinDialog`, `GameScreen` (`seatNick`,
      `turnLabel`, `flash`), `App` (тост). Прямых `shadow*`/`textShadow*` в
      стилях не осталось — только native-ветка хелпера;
      (3) ревизия TODO.md: слоты взятки (`TrickArea`) и плашка победителя
      (`TrickFlashBanner`) — [x] (подтверждены живым тестом, Шаг 0).
      Проверки: client+server `tsc --noEmit` — 0; Metro-бандл (:8081) —
      HTTP 200 (2.57 МБ, `shadow.ts` в бандле); headless Chrome — экран
      входа в DOM, `r-boxShadow-*` классы present, **0 JS-ошибок и 0
      предупреждений о деприкейшнах** (раньше warn'ил `shadow*`).
      Сервер не менялся — редеплой не требуется, но пуш всё равно сделан
      (разрешение получено; прод перезадеплоится сам).

- [x] **Фиксы живого теста этапа 4 (2026-12-22, отчёт игрока)** — оба замечания:
      (1) карты некликабельны вне хода: `onPress` передаётся только играбельным
      картам (`playable ? … : undefined`, `HandCard.onPress` опционален;
      `Card.tsx` уже имел `disabled={!onPress}`) — тосты «ход отклонён» при
      клике не в свой ход и по нелегальной карте исчезли полностью;
      (2) счёт команд перенесён из шапки: новая панель `TeamScorePanel`
      (GameScreen) — две компактные тёмные врезки по бокам от верхнего игрока,
      **моя команда слева** (решение игрока), очки крупно 18px, ниже «штраф N»
      и «трюки N»; ширина 28% / отступы 2% — не наезжают на верхнего игрока
      на узких экранах. Старые стили `scoreboard`/`scoreTeam`/`score` удалены.
      Проверки: client+server tsc — 0 ошибок, vitest 113/113, web-бандл Metro —
      HTTP 200, headless Chrome — DOM 5706 байт (вход), 0 JS-ошибок.
      Доки: `docs/UI_STYLE.md` (§1 п.4, §2 палитра, §9, чеклист), этот файл,
      `PROGRESS.md`. Сервер не менялся — редеплой не нужен.

- [x] **Фиксы живого теста, раунд 2 (2026-12-22, отчёт игрока)** — 4 замечания:
      (1)+(2) ♦A вела не владелец / 6♣ не поймал Q♣ — движок корректен с
      `59e5634`, тесты против СТАРОГО прода; прод-щуп подтвердил НОВЫЙ прод;
      добавлены 3 интеграционных теста черпака через `playCard`
      (позитив+2 негатива) — всего 116/116;
      (3) анимация сбора взятки ×1.5: `FLY_TO_WINNER_MS` 500→750
      (`client/src/config.ts`); (4) бейдж дилера `DealerBadge` — золотая
      фишка «D» в углу аватара соперников и инлайн в своей плашке,
      следует за `dealerSeat` (ротируется каждую раздачу);
      протокол: `firstDeal` в `ClientDeal` (`server/src/room.ts`) — клиент
      эмулирует принудительную ♦A (`client/src/rules.ts`), доки
      `docs/PROTOCOL.md`. Проверки: client+server tsc — 0, vitest 116/116,
      smoke-bots — см. лог; сервер пересобран и перезапущен локально.
      ✅ прод развёрнут (`ed8096e`), комната очищена финальным редеплоем
      (push-триггерит авто-деплой; щуп подтвердил `firstDeal` на проде).

- [x] **Багфиксы живого теста (2026-12-22, отчёт игрока)** — оба P0 исправлены и проверены:
      (1) Safe-area: `react-native-safe-area-context` 4.12.0, entry `index.ts`→`index.tsx`, App в
      `SafeAreaProvider`, отступы `insets.top`/`insets.bottom` в корневом View — контент не перекрывает
      строку состояния телефона (Android 15 edge-to-edge / Expo Go). На десктоп-веб insets=0 (no-op).
      (2) Козыри: обязанность козырять определяется ведущей **картой** (`ledCard`), а не её мастью — ход
      J♦/Q♥/Q♠ обязывает отвечать козырем (убран баг `ledSuitIsTrump`, считавший козырным только ход ♣);
      обновлены server `trick.ts`/`game.ts`, client `rules.ts`/`GameScreen.tsx`, `smoke-lib.mjs` + оба
      smoke-вызова. Тесты: **113/113 vitest**, server/client `tsc` чистые; локальные смоуки: smoke-bots
      (5 раздач/106 ходов — УСПЕХ, 0 нелегальных ходов), smoke-offline (авто-ход 32 с — УСПЕХ).

- [x] **Root cause «прод не отвечает на join»** — мы тестировали против `kozel.onrender.com`, а это
      ЧУЖОЙ сервис (у него `/` отдаёт text/html, а `/health` — без diag; Render assignул нам суффикс
      `-q1hk` из-за коллизии имён). Наш URL: https://kozel-q1hk.onrender.com. На правильном URL всё
      работает: websocket-транспорт, `join` → `joined`/`state` мгновенно, `addBot` → «Бот N» (isBot),
      корректные ошибки. Код сервера ни при чём (диагностика diag.ts подтвердила: joins/events без ошибок).
- [x] Продакшн-смоук-скрипт сделан устойчивым к «загрязнённой» комнате: state-driven добавление ботов
      (по одному `addBot` на состояние, только недостающее место) + понятная ошибка при «Все места заняты».
      Локальная проверка после фикса: 6 раздач / 144 хода / штрафы 12:2 — УСПЕХ (118 с).
- [x] **Продакшн-смоук против https://kozel-q1hk.onrender.com — УСПЕХ**: свежий инстанс после редеплоя,
      3 раздачи / 72 хода / 76 с / штрафы 12:0 / exit 0; diag подтвердил чистый прогон
      (joins=1, events=23, handlerErrors/uncaught пустые). Сервер на Render = сервер локально.
- [x] Редеплой через Render API проверен: `POST /v1/services/srv-dcknfm9ksfps73et9tsg/deploys` —
      чистый in-memory для тестов; статус деплоя читается через `GET …/deploys`.
- [x] Деплой: GitHub `Mirakurik/kozel` → Render web service (free, Frankfurt, Node 24.x) → https://kozel-q1hk.onrender.com.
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