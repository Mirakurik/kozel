# Progress — Козел (Kozel)

## Current State (as of 2026-12-22)

### Этап 5: Шаг 2 завершён (2026-12-22)

- **Шаг 0 ✅** — живой тест игроком на проде проведён: ♦A, черпак, анимация
  ×1.5, бейдж «D» подтверждены; разрешение на пуш получено.
- **Шаг 1 ✅** — UI-хвосты (только клиент):
  1. `TeamChip` добавлен в `OpponentBox` (над ником, под guard «место занято»)
     — чипы команд у всех четырёх мест;
  2. чистка RNW-депрекейшнов: хелпер **`client/src/shadow.ts`** —
     `shadow()`/`textShadow()`; web → CSS `boxShadow`/`textShadow`
     (альфа вшита в hex-цвет), iOS/Android → классический `shadow*`/
     `textShadow*` + `elevation` вызывающего стиля (вид native не меняется).
     Применён в `Card`/`CardBack`/`TableBackground`/`WinDialog`/`GameScreen`/
     `App`; прямых `shadow*`/`textShadow*` в стилях не осталось;
  3. ревизия TODO.md — слоты взятки и плашка победителя списаны в Done.
  Проверки: client+server `tsc --noEmit` — 0; Metro-бандл — HTTP 200;
  headless Chrome — DOM рисуется, 0 JS-ошибок, **0 warning'ов о
  деприкейшнах**. Сервер не менялся.
- **Шаг 2 ✅** — очистка комнаты (Вариант А; лечит «загрязнение комнаты»,
  которое дважды блокировало тесты прода — чистили редеплоем):
  1. **Админ-эндпоинт** `POST /admin/clear-room?key=…`
     (`server/src/index.ts`): ключ сверяется с env **`CLEAR_ROOM_KEY`**
     (дашборд Render; `timingSafeEqual`); env не задан/ключ неверен → 403;
     успех → `200 { ok: true, removed, kept }`;
  2. **`Room.clearRoom()`** (`server/src/room.ts`): новый `Game`, фаза
     `waiting`; боты и призраки (`connected=false`) удалены; живые игроки
     пересажены через `join` (места 0..3), привязки `seatBySocket`/
     `socketIdBySeat` пересобраны, отложенный ход отменён; идемпотентно;
     все 4 живых → движок авто-стартует новый матч; счётчик `diag.clears`;
  3. **Тесты**: `server/test/room.test.ts` — 7 vitest-тестов на фейковых
     сокетах (боты, призраки, пересадка, пересборка привязок — новый игрок
     входит, идемпотентность, 4 живых → авто-старт); **123/123 vitest**,
     client+server `tsc --noEmit` — 0;
  4. **Смоук-скрипт** `client/scripts/smoke-clear-room.mjs`: щупает прод,
     засоряет комнату (join + 3 бота), чистит, проверяет результат, новый
     игрок входит; самоочистка при провале; без ключа только /health;
  5. **Доки**: `docs/PROTOCOL.md` (§ «Admin HTTP Endpoint»), README
     (Deployment), render.yaml (комментарий).
  Авто-очистка при join НЕ сделана (опция плана — риск сломать rejoin по
  нику). ⚠️ **Вручную**: env `CLEAR_ROOM_KEY` в дашборде Render (иначе
  эндпоинт возвращает 403 «не задан»).
- **Шаг 3 (опционально)** — E2E протокольный тест: 4 клиента
  socket.io-client против локального сервера (♦A + `firstDeal` + черпак по
  wire); нужен `Room.dispose()` для чистки таймеров.
- **Отложено**: «едущая» карта из руки в слот; веер своей руки; коды комнат
  (Вариант Б — продуктовое решение, отдельный этап).

### Этап 4: Windows-стиль UI (2026-12-22, в работе)

Полный рестайл под классические «Червы/Пики» (Win95/XP) + тренды современных карточных игр.
Спека: `docs/UI_STYLE.md`; план: 5 фаз (фаза 0 — доки ✅ `12f2a07`).

- **Фаза 0 ✅** — `docs/UI_STYLE.md` (палитра, спецификация стола/карт/мест/интерфейса,
  раздел «что берём из современных игр»), запись в TODO.md.
- **Фаза 1 ✅** — тема и стол:
  - `client/src/theme.ts` — единая палитра (сукно `#0f6b38→#17854a`, дерево `#8a5a2e`,
    золото `#d4af37`, карты, бевел, команды) — источник токенов для всех экранов;
  - зависимость `react-native-linear-gradient@2.8.3` (expo install, совместима с SDK 52);
  - `client/src/components/TableBackground.tsx` — деревянный кант (8 px) + тёмная линия
    (2 px) + сукно с вертикальным градиентом «светлее в центре» + тень/скругления;
  - Login/Waiting/GameScreen: фоны → `transparent`, экраны обёрнуты в `TableBackground`;
    safe-area отступы в App.tsx остались СНАРУЖИ канта (багфикс `39f0861` не сломан),
    полосы safe-area — цвет дерева;
  - проверка: `tsc --noEmit` — 0 ошибок; web-бандл Metro (:8081) собирается (HTTP 200).
- **Фаза 2 ✅** — карты классические:
  - `Card.tsx`: белый фон, рамка `cardBorder`, скругление 14%, тень; индекс ранг+масть
    в левом верхнем углу + **зеркальный индекс** в правом нижнем (поворот 180°);
    козырь — деликатный золотой ★ + тонкая золотая кромка (вместо толстой рамки);
  - **glow играбельных карт** (проп `playable`): зелёная рамка `playableGlow` +
    свечение + подъём scale 1.03; нелегальные — приглушение (как раньше);
    GameScreen передаёт `playable = myTurn && legal`;
  - `CardBack.tsx`: рубашка — красная основа + светлая внутренняя рамка + сетка
    ромбиков (повёрнутые на 45° View, без ассетов), размер = размеру карты;
  - размеры карт оставлены 56×80 (крупнее — только если попросит живой тест);
  - проверка: `tsc --noEmit` — 0 ошибок; web-бандл собирается (HTTP 200).
- **Фаза 3 ✅** — стол, взятка и анимации:
  - `config.ts`: `FLY_TO_WINNER_MS = 500` (окно анимации сбора взятки);
  - **центральная область взятки** (`TrickArea` в GameScreen): 4 слота
    крест-накрест 44×68 на 180×180 (низ — я, лево — следующий, верх — партнёр,
    право), пустой слот — пунктирная разметка; карты берются из `deal.currentTrick`
    по местам (`seatOfSlot`);
  - **сбор взятки**: `TrickFlightLayer`/`FlyingCard` — absolute-копии карт
    вылетают из слотов к победителю по детерминированной геометрии
    (`SLOT_TOPLEFT` + `SLOT_DIR` + `FLY_DIST = 130`, без layout-измерений),
    stagger `i*45` мс, в конце scale+fade; снимок `plays` делается в App.tsx
    по событию trickEnd из зеркала state (`stateRef`) — сервер шлёт `event`
    раньше `state` и очищает `currentTrick` (room.ts/game.ts);
  - **аватары мест** (OpponentBox переписан): кружок 48×48 с кольцом цвета
    команды, инициал/🤖; золотой пульс хода (`TurnPulse`, Animated.loop 650 мс,
    scale 1→1.3 / opacity 0.25→1); веер рубашек (`BackFan`: до 6 × 24×34,
    нахлёст −14, поворот ±5°) + точный счётчик; подложка мест →
    `rgba(0,0,0,0.28)`; карты взятки убраны с плашек мест (теперь в центре);
  - **анимация раздачи** (`HandCard`): влёт сверху translateY −70→0 при
    монтировании, stagger `min(index,11)*55` мс, 260 мс, easing out-cubic;
    key = card.id — пересортировка не перезапускает;
  - проверка: `tsc --noEmit` — 0 ошибок; server **113/113 vitest**;
    web-бандл Metro :8081 — HTTP 200; `smoke-bots.mjs` — УСПЕХ
    (6 раздач / 144 хода / штрафы 4:14, 121 с).
- **Фаза 4 ✅** — Win95-хром интерфейса:
  - `theme.ts`: токены Win95 — `winFace` (#c0c0c0), `winShadow` (#7a7a72),
    `winBg` (#ece9d8), `titleBlue`/`titleBlueEnd` (градиент заголовка);
  - **`WinButton.tsx`** — цветная кнопка с бевелом (вариант B из плана):
    светлая кромка верх-лево / тёмная низ-право, при нажатии кромки
    инвертируются («вдавливание»); варианты `green`/`gold`/`gray`,
    проп `textStyle` для компактных кнопок в шапке;
  - **`WinDialog.tsx`** — классическое окно: панель `winBg` с бевелом +
    полоса заголовка (синий градиент, белый жирный текст);
  - LoginScreen: форма входа = `WinDialog` («Подкидной дурак»), поля
    ввода «утоплены» (тёмная кромка верх-лево, светлая низ-право);
  - WaitingScreen: «🤖 Добавить бота» (`gold`) и «Выйти» (`gray`);
  - GameScreen: «Выйти» в шапке — компактная `gray`-кнопка; **табло
    счёта** — тёмная врезанная панель (`panelDark` + инвертированный
    бевел), команды своим цветом (14px/800), цифры `panelText`;
    модалки dealEnd/gameOver = `WinDialog` + бевел-кнопки
    («Следующая раздача» green, «Новый матч» gold);
  - проверка: `tsc --noEmit` — 0 ошибок; web-бандл Metro :8081 — HTTP 200
    (2.74 МБ, новые компоненты в бандле).
- **Фаза 5 — живой тест; фикс render error (2026-12-22)**:
  - первый браузерный тест игрока дал белый экран + render error;
  - **корень**: `react-native-linear-gradient@2.8.3` не имеет web-реализации —
    на web `index.js` выбирает Windows-вариант, `common.js` на верхнем уровне
    модуля вызывает `requireNativeComponent('BVLinearGradient')`, а
    `react-native-web@0.19.13` этот экспорт не даёт → `TypeError` при загрузке
    бандла, приложение не монтируется (воспроизведено headless Chrome:
    `Uncaught TypeError: (0 , _index.requireNativeComponent) is not a function`,
    DOM 1311 байт). Пакет использовался в `TableBackground`/`WinDialog` с фазы 1;
  - опровергнуто: гипотеза про выход индекса за диапазон в слотах
    (`seatOfSlot`/`slotOf` всегда возвращают валидный `Slot`);
  - **фикс**: `expo-linear-gradient@14.0.2` (named-экспорт `LinearGradient`,
    API drop-in: `colors`/`locations`/`start`/`end`/`style`) — импорты заменены
    в `TableBackground.tsx` и `WinDialog.tsx`; `react-native-linear-gradient`
    удалён из `package.json`/lockfile;
  - проверки: `tsc --noEmit` — 0 ошибок; web-бандл — HTTP 200 (2.56 МБ),
    `BVLinearGradient` в бандле — 0 вхождений; headless Chrome — без ошибок,
    `Running application "main"`, экран входа в DOM (5706 байт); server
    **113/113 vitest**; `smoke-bots.mjs` — УСПЕХ (5 раздач / 104 хода /
    штрафы 12:2, 84 с);
  - известный безвредный warning в консоли web: RNW-депрекейшн `shadow*`/
    `textShadow*` → `boxShadow` (не ошибка; чистка — отдельная P2-задача).
- **Фиксы живого теста этапа 4 (2026-12-22, отчёт игрока)** — два замечания:
  1. **Карты некликабельны вне хода** (клик вызывал ошибку-тост «ход отклонён»):
     `onPress` у `HandCard` теперь опционален и передаётся только играбельным
     картам (`playable ? () => onPlayCard(card.id) : undefined`); `Card.tsx`
     уже имел `disabled={!onPress}` — Pressable неактивен, тосты исчезли.
     Нелегальные карты в свой ход тоже некликабельны (раньше кликались и
     падали в тост — хотя и были приглушены). Сервер не менялся.
  2. **Счёт команд перенесён по бокам от верхнего игрока**: вместо табло
     `scoreboard` в шапке — компонент `TeamScorePanel` (GameScreen): две
     компактные тёмные врезанные панели (XP Hearts) на уровне мест (`top: 64`),
     **моя команда слева, соперники справа** (решение игрока); внутри: имя
     команды (11px, цвет) → очки (18px bold) → «штраф N» и «трюки N» отдельными
     строками (10px, без обрезки). Проценты вместо пикселей (ширина 28%,
     отступы 2%) — не наезжают на верхнего игрока даже на 320px. При
     `deal === null` — только штраф. Старые стили `scoreboard`/`scoreTeam`/
     `score` удалены; `TEAM_NAMES` в шапке больше не рендерится.
  - проверки: client+server `tsc --noEmit` — 0 ошибок; server **113/113
    vitest**; web-бандл Metro :8081 — HTTP 200; headless Chrome — экран входа
    в DOM (5706 байт), 0 JS-ошибок. Серверный код не менялся — редеплой не
    нужен. Доки: `docs/UI_STYLE.md` (§1 п.4, §2, §9, чеклист), `TODO.md`.
  - ⏳ повторный живой тест игроком (карты вне хода, панели, узкий экран).
- **Фиксы живого теста, раунд 2 (2026-12-22, отчёт игрока)** — 4 замечания:
  1. **Первый ход матча вёл не ♦A** — движок корректен с `59e5634`
     (`Game.legalCards`: `deal.firstDeal && пустая взятка && трюков 0` →
     легальна только `Ad`), покрыто юнит-тестами; баг живого теста был
     против СТАРОГО прода (до `59e5634`). Прод-щуп (`/tmp/opencode/
     probe-prod.mjs`) подтвердил: прод НОВЫЙ, `turnSeat` = владелец ♦A.
     Добавлены 3 интеграционных теста черпака через `playCard`
     (позитив: Q♣+6♣ → `catchInfo {catcherSeat:1, queenSeat:0}`, штраф 4;
     негативы: 6♣ партнёра, 6♣ до Q♣ → нет черпака). Всего **116/116**.
  2. **6♣ не поймал Q♣** — тот же корень (старый прод). `checkQueenCatch`
     в `engine/catch.ts` корректна; регрессия закрыта тестами из п.1.
  3. **Анимация забирания карт ×1.5 медленнее**: `FLY_TO_WINNER_MS`
     500→750 (`client/src/config.ts`); полёт = 750−170, stagger i×45,
     max 135 → 580+135 < 750 — всё укладывается в окно.
  4. **Подсветка раздающего каждый раунд**: компонент `DealerBadge` —
     золотая «фишка» 18×18 с «D» (XP-бевел: фон `#fbbf24`, кромка
     `#78350f`, текст `#451a03`) в углу аватара соперников
     (`dealerBadgeCorner`) и инлайн в своей плашке; бейдж следует за
     `dealerSeat`, который ротируется каждую раздачу (`nextDeal`).
  - **Протокол**: поле `firstDeal: boolean` в `ClientDeal`
    (`server/src/room.ts` + `buildClientDeal`) — клиент эмулирует
    принудительную ♦A (`client/src/rules.ts`: `isLegalPlay(..., forcedCardId)`,
    `state.ts`, `GameScreen.tsx`), сервер остаётся авторитетом
    (нелегальный ход отклоняется). Задокументировано в `docs/PROTOCOL.md`
    (wire-формат `ClientDeal`: `hand` своя / `handCounts` чужие, `firstDeal`).
    `smoke-lib.mjs` использует `deal.firstDeal ?? dealNumber === 1`.
  - проверки: client+server `tsc --noEmit` — 0; server **116/116 vitest**;
    локальный сервер пересобран и перезапущен (dist 22.12 04:45);
    smoke-bots — УСПЕХ (7 раздач / 148 ходов / 126 с, штрафы 12:6,
    gameOver). Прод: push-триггернул редеплой (Blueprint синхронизится
    с `main`), щуп подтвердил `firstDeal` в `ClientDeal` на проде;
    комната прода очищена финальным редеплоем (после щупов в ней
    оставались занятые места — боты/дисконнект-игроки не освобождают
    слоты, эта задача в P2-бэклоге).
  - ⏳ повторный живой тест игроком (прод развёрнут и чист).

### Этап 2: UI/UX + стабильность соединения (2026-12-22)

**Статус (2026-12-22): закрыт.** Пункты 1, 2, 5 реализованы в фазе 3
этапа 4 (`TrickArea` — слоты крест-накрест возле мест, `TrickFlashBanner` +
подсветка `seatWin`, rejoin по нику, ping 30/60, handshake timeout 20 с,
idle-кик 30 мин); пункт 3 закрыт переносом счёта по бокам от верхнего игрока
(фиксы живого теста); пункт 4 закрыт Этапом 5, Шаг 1 — `TeamChip` добавлен
в `OpponentBox`. Детали статусов — в `TODO.md`.

Запрос игрока после первого запуска в браузере (Expo Go в стore = SDK 58 несовместим с проектом SDK 52;
web-версия починена — поставлены `react-dom`, `react-native-web`, `@expo/metro-runtime` и прямой
зависимостью `expo-asset`, без него Metro SDK 52 не стартовал):

1. **Карты взятки возле игроков** — каждая сыгранная карта рисуется около того места, которое её сыграло
   (своя — снизу над рукой, следующий ходящий — слева, партнёр — сверху, предыдущий — справа),
   а не в ряд в центре стола.
2. **Анимация «кто забрал взятку»** — сервер уже слал событие `trickEnd { winnerSeat, team, points, cards }`,
   клиент его игнорировал. Теперь: по `trickEnd` всплывает плашка (Animated: spring-in → пауза → fade-out)
   с мини-картами взятки, ником победителя и «+N очков» возле места победителя; место победителя
   подсвечивается; если победил игрок — плашка и в своей зоне. Автоскрытие ~1.5 с + страховочный таймер.
3. **Крупнее шрифт** строки «Команда N: штраф … · очки … · трюки …» в шапке (11 → 14).
4. **Метки команд возле игроков** — цветной чип «Команда 1/2» (TEAM_COLORS) у своего места и у каждого
   OpponentBox; партнёр (напротив) всегда той же команды, левый/правый — противоположной (места 0+2 vs 1+3).
5. **Стабильность соединения** (причина «выкидывало за долгое ожидание»): обрыв связи (телефон/вкладка
   уснули, Render уснул) → socket.io переподключается и шлёт `join` с тем же ником, но сервер отклонял его
   («никнейм уже занят» — место заняло старое connected:false соединение) → игрок терял возможность играть.
   Фиксы:
   - **rejoin по нику** (`room.ts`): если есть отключившийся не-бот игрок с тем же ником — возвращаем его
     на то же место (`connected: true`, новый socket.id), вместо отказа;
   - мягкие ping-таймауты: сервер `pingInterval: 30s / pingTimeout: 60s` (дефолтные 25s/20s рвались на
     троттлинге фоновых вкладок мобильных браузеров), клиент `timeout: 20s` (handshake на холодный старт);
   - **idle-кик через 30 мин** молчания сокета (свип каждую минуту, счётчик `diag.idleKicks`) — явное
     требование «выкидывать после 30 минут»; безопасно, т.к. авто-rejoin возвращает игрока на место;
   - diag: счётчики `rejoins`, `idleKicks`.

### Боты и авто-ход ✅ (Этап 1)
- **Движок**: `PlayerState.isBot: boolean`; `Game.join(nickname, { isBot })`; `Game.legalCards(seat): Card[]`
  — список легальных карт для хода (принудительная ♦A в первой взятке матча → фильтрует через `isLegalPlay`).
- **Сервер** (`room.ts`):
  - Событие `addBot` — бот садится только в фазе 'waiting'; никнеймы «Бот 1»…«Бот 4» с проверкой коллизий.
  - Ход бота: случайная легальная карта через `legalCards(seat)`, задержка 700 мс + до 800 мс джиттера
    (`BOT_TURN_DELAY_BASE_MS`), цепочка `scheduleTurn()` → `autoPlay()` → `clearTurnTimer()`.
  - **Авто-ход при отключении**: если ход отключившегося игрока (место занято, `connected: false`) —
    через 30 секунд (`OFFLINE_TURN_DELAY_MS`) сервер ходит за него; таймер пересоздаётся в `sync()`.
  - `restartMatch` сохраняет `isBot` игроков.
- **Клиент**: `ClientPlayer.isBot`; метод `GameClient.addBot()`; кнопка «🤖 Добавить бота» в WaitingScreen
  (при `filled < 4` и `status === 'connected'`); 🤖-маркеры в SeatSlot и OpponentBox.
- **Тесты**: +8 тестов ботов/legalCards в `game.test.ts` — **110/110 vitest passing**; `tsc --noEmit` сервера и клиента — 0 ошибок.

### Headless-смоук-тесты ✅ (2026-12-21)
- `client/scripts/smoke-lib.mjs` — зеркало легальности (TRUMPS, legalCardIds, эвристика принудительной ♦A).
- `client/scripts/smoke-bots.mjs` — 1 человек + 3 бота, полная партия: **УСПЕХ**
  (4 раздачи, 96 ходов = 24×4, штрафы 0:12, команда-козёл 2, 80 секунд, ошибок сервера нет).
- `client/scripts/smoke-offline.mjs` — 2 человека + 2 бота, обрыв соединения A после первой взятки: **УСПЕХ**
  (сервер сыграл за A через 31 секунду, карта Jh, партия не зависла).

### Деплой: Render.com ✅ (2026-12-21)
- **HF Spaces отклонён**: Docker Spaces теперь требуют платную подписку PRO (проверено через API и docs);
  free-тариф — только Static Spaces (статика, без Node-сервера). `server/Dockerfile` оставлен в репозитории для справочности.
- **GitHub**: https://github.com/Mirakurik/kozel (ветка `main`, публичный). Добавлены `.gitignore`, `render.yaml` (Blueprint).
- **Render**: web service `kozel` (`srv-dcknfm9ksfps73et9tsg`), free-план, регион **Frankfurt**, Node 24.x
  (рантайм v24.24.0), авто-деплой из `main`. Настройки: build `cd server && npm ci && npm run build`,
  start `cd server && npm start`. Префикс `cd server` обязателен: `package.json` лежит в `server/`,
  а Root Directory у созданного сервиса не меняется.
- **⚠️ URL прода — https://kozel-q1hk.onrender.com**. Поддомен `kozel.onrender.com` занят **чужим**
  сервисом, поэтому Render при создании автоматически добавил суффикс `-q1hk`. До этого «продакшн-смоук»
  били в чужой сервер (у него свой socket.io: handshake проходит, но на наши события он не отвечает;
  `/` отдаёт text/html вместо нашего JSON) — отсюда «join без ответа» и 0 раздач за 6 минут.
  Код сервера ни при чём: подтверждено локальным прогоном на Node 22 и 24 + diag-счётчиками прода.
- **Проверка на правильном URL** (`debug-prod.mjs`): websocket-транспорт, `join` → `joined`/`state`
  мгновенно, `addBot` → «Бот 1» (`isBot: true`), нелицегальный ход → корректная ошибка. **ВСЁ РАБОТАЕТ.**
- **Продакшн-смоук №1 провалился по вине теста, не сервера**: после debug-prod в комнате остался
  «Бот 1» (у ботов нет сокета → `disconnect`/`leave()` не вызываются → место занято навсегда),
  а скрипт вслепую слал 3×`addBot`: третий приходил уже после автостарта матча →
  «Ботов можно добавить только до начала матча». Счётчики diag подтвердили сценарий
  (joins=2, events=9, ошибок обработчиков нет).
- **Фикс смоук-скрипта**: state-driven добавление ботов (по одному `addBot` на состояние, только
  недостающие места) + понятная ошибка при «Все места заняты». Локальная проверка: **6 раздач,
  144 хода, штрафы 12:2 — УСПЕХ (118 с)**.
- **Продакшн-смоук №2 на свежем инстансе — УСПЕХ**: 3 раздачи, 72 хода, 76 с, штрафы 12:0,
  exit 0. Diag подтвердил чистый прогон (joins=1, events=23 ≈ join + 3×addBot + ходы человека,
  handlerErrors/uncaught пустые). **Сервер на Render работает так же, как локально.**
- **Редеплой через Render API** проверен: `POST /v1/services/{id}/deploys` (сборка ~30 с) —
  способ получить чистую in-memory комнату перед тестами.
- **Диагностика прода** (временная мера, `server/src/diag.ts`): счётчики httpRequests/connections/
  events/joins, списки engineErrors/handlerErrors/uncaught и отпечаток последнего /socket.io/-запроса
  в `GET /health`. Свою задачу выполнила (см. выше); после живого теста можно убрать.
- Free-план Render: засыпание после 15 мин простоя, холодный старт ~30–60 с (Socket.IO переподключается сам).

### Engine ✅
- `cards.ts` — card type, `makeCard`, `CARD_POINTS` (A=11, 10=10, K=4, Q=3, J=2, 6=0).
- `deck.ts` — createDeck, shuffle, deal (24 cards, 6 per player).
- `trumps.ts` — TRUMP_ORDER (12 permanent trumps: 6♣ > Q♣ > Qs > Qh > Qd > Jc > Js > Jh > Jd > Ac > 10c > Kc), isTrump, trumpStrength, NORMAL_RANK_STRENGTH (A>10>K>6).
- `catch.ts` — checkQueenCatch, CATCHER_CARD='6c'. Queen catch: if Q♣ on table and opponent plays 6♣ → deal ends immediately, 4-point penalty to Q♣ team, trick points discarded.
- `scoring.ts` — scoreDeal(teamPoints, config) → DealResult {teamPoints, winner, penalty, catchTriggered}. ≥61 → loser gets 2 (31–59 pts) or 4 (≤30 pts). 60:60 → reset both penalties.
- `trick.ts` — `isLegalPlay(hand, card, ledCard, mustTrumpWhenVoid, forcedCardId)`. Обязанность
  козырять определяется **ведущей картой** (ledCard), а не её мастью: ход любого из 12 постоянных
  козырей (в т.ч. Q/J ♠♥♦) обязывает отвечать козырем. `ledSuitIsTrump` удалён (баг J♦-хода).
- `game.ts` — Game class: join/leave, playCard (forced ♦A on first trick of match), resolveTrick (winner takes ALL points), finishDeal, nextDeal, dealer rotation, checkGameOver, auto-redeal if team has no Queen.
- `config.ts` — GameConfig: suitPoints=30, deckPoints=120, cardsPerPlayer=6, takeThreshold=61, penaltyPair=2, penaltyCherkak=4, loseThreshold=12, drawResetScores=true.

### Tests ✅
- 7 test files in `server/test/`: cards.test.ts, catch.test.ts, deck.test.ts, game.test.ts, scoring.test.ts, trumps.test.ts, trick.test.ts.
- **113/113 tests passing** (`npx vitest run`, 2026-12-22; +1 тест козырного ответа по ведущей КАРТЕ).
- All 5 former failures in `game.test.ts` were test bugs, engine was correct; fixed:
  - `craftEndgame` helper rewritten: now takes `hands: Card[][]` (per-seat hands, no filler cards), `scores`, `tricksTaken = [0, 0]`; old version passed `Card[][]` where `Card[]` was expected and misused `makeCard('6c')` (wrong signature) producing garbage cards.
  - Follow-suit test: Boris's hand is now `[Kh, 6s]` so Kh is genuinely illegal (he holds a spade).
  - First-deal test: leader seat captured before plays (`deal` is mutated in place — the old assertion compared a value with itself).
  - Scoring tests updated to engine logic (winner takes ALL trick points): in trick As+Kh+Qd+10d the winner is seat 2 (Qd is a permanent trump), 28 points to team 0; «пара» test uses scores [30, 35] → final [58, 35]; tricksTaken seeded [3, 2] so the final trick ends the deal.
- `tsc --noEmit --strict` on test file: 0 errors.
- Language contamination cleaned: Latin «swojego» and Chinese «结束» fragments in test names replaced with proper Russian.

### Server ✅
- `src/index.ts` — Socket.IO entry, CORS `origin: '*'`, port 3000. Health: `{"ok":true}`.
- `src/room.ts` — Room wrapper: handleConnection, sync(), buildClientState/Deal, restartMatch.
- `dist/index.js` — build output verified.
- Production build: `npm run build` → `dist/index.js`, `/health` → `{"ok":true}`.
- Background server startup VERIFIED WORKING (2026-12-21): `node dist/index.js` in `server/` starts fine and responds on `/health`. The previously reported `Shell.NotFoundError` is NOT reproducible — closed.

### Client ✅
- `client/src/App.tsx`, `index.tsx`, screens (Login, Waiting, Game), components.
- `client/src/rules.ts` — mirror of engine rules (TRUMP_ORDER, isTrump, isLegalPlay по ведущей КАРТЕ).
  Verified matching with server.
- `npx tsc --noEmit` → 0 errors.
- E2E smoke test PASSED (`/tmp/kozel-smoke/smoke.mjs`): 4 sockets → join → illegal-play negative test → full deal 1 → dealEnd [35:85] → "пара" (2 pts to team 0) → deal 2 with dealer rotation.

### Protocol ✅
- `docs/PROTOCOL.md` — full Socket.IO protocol (all events, payloads, session flow), expanded from server/README.md.
  Обновлено: событие `addBot`, `isBot` в PlayerState, поведение ботов (700 мс + джиттер), авто-ход за отключившимся (30 с).

### Documentation ✅
- `README.md` — game description, architecture, dev/prod launch, links.
- `docs/PROTOCOL.md`, `docs/RULES.md` — protocol and game rules.
- `PROGRESS.md` — this file.
- `TODO.md` — backlog; only optional P2 items remain.

### Todo / Backlog
- [x] Живой тест с пользователем: 1 человек + 3 бота на устройствах/эмуляторах через https://kozel-q1hk.onrender.com
      — **проведён** (этап 5, Шаг 0): ♦A/черпак/анимация/бейдж подтверждены, замечаний нет.
- [ ] Этап 5 (план: `PLAN_STAGE5.md`): Шаг 1 ✅ (2026-12-22); остаток — Шаг 2 —
      очистка комнаты (Вариант А: `POST /admin/clear-room`).
- [ ] Этап 3: коды комнат (Вариант Б — продуктовое решение; один инстанс комнаты =
      все подключившиеся с URL попадают в одну партию; остаточные боты навсегда
      занимают места — лечится Шагом 2 этапа 5 либо кодами комнат).

## History

- **2026-12-22**: Этап 5, Шаг 2 — очистка комнаты (Вариант А). (1) Админ-
  эндпоинт `POST /admin/clear-room?key=…` (`server/src/index.ts`): ключ из env
  `CLEAR_ROOM_KEY` (дашборд Render), сравнение `timingSafeEqual`; env не задан
  → 403 «эндпоинт выключен», неверный ключ → 403; успех → `{ ok: true, removed,
  kept }`. (2) `Room.clearRoom()` (`server/src/room.ts`): сброс в `waiting`,
  удаление ботов и призраков (`connected=false`), пересадка живых игроков
  через `join`, пересборка `seatBySocket`/`socketIdBySeat`, отмена отложенного
  хода; идемпотентно; 4 живых → авто-старт нового матча; `diag.clears++`.
  (3) `server/test/room.test.ts` — 7 тестов (фейковые сокеты, без сети):
  боты, призраки, пересадка, привязки (новый игрок входит — главная боль
  прода), идемпотентность, авто-старт; **123/123 vitest**, client+server
  tsc — 0. (4) Смоук `client/scripts/smoke-clear-room.mjs` — щупает прод,
  засоряет/чистит комнату, самоочистка при провале. Первый локальный прогон
  вскрыл гонку в самом смоке: третий `addBot` автостартует матч, и sync()
  рассылает ОДНО состояние `{botCount: 3, phase: 'playing'}`, которое
  «съедало» ожидание по числу ботов; если первый ход у человека, новых
  событий не приходит → тайм-аут (провал вероятностный — зависело от того,
  чей первый ход). Фикс: `waitForState` сначала проверяет накопленный
  `latestState` (глобальный хендлер пишет туда каждое состояние), проверку
  и регистрацию хендлера делает одним синхронным блоком — окно гонки
  закрыто; 4/4 локальных прогонов стабильно УСПЕХ. (5) Доки: `docs/PROTOCOL.md` (§ «Admin HTTP
  Endpoint»), README (env), render.yaml, `PLAN_STAGE5.md`, `TODO.md`,
  `PROGRESS.md`. Авто-очистка при join не сделана (риск сломать rejoin по
  нику). ⚠️ Вручную: env `CLEAR_ROOM_KEY` в дашборде Render.
- **2026-12-22**: Этап 5, Шаг 0 + Шаг 1. **Шаг 0** — живой тест игроком на
  проде проведён (♦A, черпак, анимация ×1.5, бейдж «D» подтверждены);
  разрешение на пуш получено. **Шаг 1** — UI-хвосты (только клиент):
  (1) `TeamChip` в `OpponentBox` — чипы команд у всех четырёх мест (остаток
  этапа 2 закрыт); (2) чистка RNW-депрекейшнов: хелпер `client/src/shadow.ts`
  (`shadow()`/`textShadow()`; web → CSS `boxShadow`/`textShadow` с альфой,
  вшитой в hex-цвет; iOS/Android → классический `shadow*`/`textShadow*` +
  `elevation` вызывающего стиля — вид native не меняется), применён в
  `Card`/`CardBack`/`TableBackground`/`WinDialog`/`GameScreen`/`App`;
  прямых `shadow*`/`textShadow*` в стилях не осталось; (3) ревизия TODO.md —
  слоты взятки и плашка победителя списаны в Done. Проверки: client+server
  `tsc --noEmit` — 0; Metro-бандл — HTTP 200; headless Chrome — DOM рисуется,
  0 JS-ошибок, 0 warning'ов о деприкейшнах (раньше warn'ил `shadow*`).
  Доки: `docs/UI_STYLE.md` (§4, новый §11 «Тени», чеклист), `TODO.md`,
  `PROGRESS.md`. Сервер не менялся.
- **2026-12-22**: Прод развёрнут (`ed8096e`, инстанс 00:50:48 UTC), комната
  очищена финальным редеплоем; щуп подтвердил `firstDeal` в `ClientDeal` на
  проде. Выяснено: **push в `main` автоматически триггерит деплой** Render
  Blueprint (прежняя запись «без autoDeploy» устарела). Согласован и сохранён
  план этапа 5 — **`PLAN_STAGE5.md`**: Шаг 0 — живой тест игроком; Шаг 1 —
  UI-хвосты (`TeamChip` у `OpponentBox`, чистка RNW-депрекейшнов
  `shadow*`/`textShadow*` → `boxShadow` c `Platform.select`); Шаг 2 —
  очистка комнаты (Вариант А: админ-эндпоинт `POST /admin/clear-room?key=…`,
  env `CLEAR_ROOM_KEY`); Шаг 3 (опционально) — E2E протокольный тест.
  Документация обновлена: `TODO.md` (этап 5, статусы этапа 2 — пункты 1/2/3/5
  закрыты, остаток TeamChip), `PROGRESS.md`.
- **2026-12-22**: Фикс render error (браузерный тест игрока, этап 4 / фаза 5).
  Корень: `react-native-linear-gradient` не имеет web-сборки — на web пакет
  вызывает `requireNativeComponent('BVLinearGradient')`, который
  `react-native-web` не экспортирует → `TypeError` при загрузке бандла, белый
  экран (воспроизведено headless Chrome). Фикс: `expo-linear-gradient@14.0.2`
  (drop-in) в `TableBackground`/`WinDialog`, старый пакет удалён. Проверки:
  tsc 0 ошибок, бандл 200 без crash-пути, headless Chrome — экран входа
  рисуется, консоль чистая; 113/113 vitest; smoke-bots УСПЕХ.
- **2026-12-22**: Этап 4 — Windows-стиль UI, фазы 1–4 (рестайл под классические
  «Червы/Пики» XP + тренды современных карточных игр; спека `docs/UI_STYLE.md`).
  (1) Тема и стол: `theme.ts` (палитра-токены), `react-native-linear-gradient`,
  `TableBackground` — дерево+сукно с градиентом, корни экранов прозрачные
  (`3737c43`). (2) Карты: классическое лицо + зеркальный индекс, деликатный
  козырь, glow играбельных, `CardBack` с ромбиками (`e3b7f62`). (3) Стол и
  анимации: TrickArea — 4 слота крест-накрест в центре, сбор взятки
  (FlyingCard/TrickFlightLayer к победителю), аватары с кольцами команд +
  золотой пульс хода, веер рубашек, staggered раздача (`ac1cd96`).
  (4) Win95-хром: `WinButton` (бевел, green/gold/gray), `WinDialog` (окно с
  синим заголовком) — модалки dealEnd/gameOver + форма входа; табло счёта —
  тёмная врезанная панель; поля ввода «утоплены». Проверки: tsc 0 ошибок,
  113/113 vitest, web-бандл 200, smoke-bots УСПЕХ. Осталось: фаза 5 — живой
  тест игроком.
- **2026-12-22**: Багфиксы живого теста (отчёт игрока 2026-12-22).
  (1) **Козыри**: убран баг `ledSuitIsTrump` — обязанность козырять определяется теперь ведущей
  **картой** (`ledCard`), а не её мастью; ход J♦/Q♥/Q♠ обязывает отвечать козырем (раньше «козырным»
  считался только ход ♣). Сигнатура `isLegalPlay`: `(hand, card, ledCard, mustTrumpWhenVoid,
  forcedCardId)`; обновлены server `trick.ts`+`game.ts`, клиент mirror `rules.ts`+`GameScreen.tsx`,
  `smoke-lib.mjs` + оба smoke-вызова. +1 тест (ходы J♦/Q♥) → **113/113 vitest**, сервер/клиент tsc чистые.
  (2) **Safe-area**: добавлен `react-native-safe-area-context` (4.12.0), точка входа `index.ts`→`index.tsx`,
  App обёрнут в `SafeAreaProvider`, в корневом View отступы `insets.top`/`insets.bottom` — контент больше
  не перекрывает строку состояния телефона (Android 15 edge-to-edge / Expo Go).
  Обновлены docs/RULES.md, docs/PROTOCOL.md, PROGRESS.md, TODO.md.
- **2026-12-21**: Root cause «прод не отвечает на join» найден: тесты били в `kozel.onrender.com` —
  чужой сервис; наш URL — `https://kozel-q1hk.onrender.com` (суффикс из-за коллизии поддоменов).
  На правильном URL всё работает (debug-prod: websocket/join/addBot/ошибки). Первый продакшн-смоук
  провалился из-за остаточного бота от предыдущего теста + вслепых 3×addBot (сервер был прав);
  скрипт переведён на state-driven добавление ботов (локально: 6 раздач/144 хода — УСПЕХ).
  **Продакшн-смоук №2 на свежем инстансе — УСПЕХ**: 3 раздачи, 72 хода, 76 с, штрафы 12:0, exit 0;
  diag подтвердил чистый прогон. Проверен редеплой через Render API.
  Обновлены README.md, TODO.md, PROGRESS.md, debug-prod.mjs.
- **2026-12-21**: Этап 1 — боты и авто-ход. Движок: `isBot`, `legalCards(seat)`. Сервер: `addBot`, ход ботов
  (700 мс + джиттер), авто-ход за отключившимся (30 с). Клиент: кнопка «Добавить бота», 🤖-маркеры.
  Тесты: 110/110. Headless-смоук: smoke-bots (полная партия с 3 ботами — УСПЕХ), smoke-offline
  (авто-ход через 31 с — УСПЕХ). Обновлены PROTOCOL.md, PROGRESS.md, TODO.md.
- **2026-12-21**: Fixed all 5 failing tests in `server/test/game.test.ts` — craftEndgame rewrite, hand composition (Борис `[Kh, 6s]`), self-referential first-deal assertion, scoring expectations to winner-takes-all logic. Cleaned language contamination in test file. Vitest: **102/102 passing**, 0 TS errors. Verified server startup works (`Shell.NotFoundError` not reproducible). Updated TODO.md / PROGRESS.md.
- **2026-12-21**: Project init — created README.md, PROGRESS.md, TODO.md, docs/ directory. Fixed auto-start test (`gameWithPlayers()`). Restored `craftEndgame` helper in test file.
- **Prior**: Engine modules implemented (cards, deck, trumps, trick, catch, scoring, game, config, state). Server with Socket.IO room. Expo client complete. E2E smoke test passed. 7 test files created.
- **Prior**: 3 tests failing in game.test.ts (craftEndgame missing, auto-start test, scoring expectations). Background server startup error.