/**
 * Headless-смоук №2: авто-ход за отключившимся игроком.
 *
 * Сценарий: два человека (A и B) + два бота. После первой взятки человек A
 * обрывает соединение. B остаётся и наблюдает: когда очередь дойдёт до места
 * A, сервер должен через ~30 секунд сыграть за него легальную карту
 * (OFFLINE_TURN_DELAY_MS в server/src/room.ts) — партия не зависает.
 *
 * Запуск: подними сервер (node server/dist/index.js) и выполни
 *   node client/scripts/smoke-offline.mjs
 * Переменные окружения:
 *   SMOKE_URL — адрес сервера (по умолчанию http://localhost:3000)
 *
 * Код возврата: 0 — успех, 1 — провал.
 */
import { io } from 'socket.io-client';
import { forcedCardIdFor, legalCardIds } from './smoke-lib.mjs';

const SERVER_URL = process.env.SMOKE_URL ?? 'http://localhost:3000';
const RUN_TIMEOUT_MS = 3 * 60_000;
/** Окно наблюдения авто-хода: 30 c таймер + запас на очередь ходов ботов. */
const AUTOPLAY_MIN_MS = 20_000;
const AUTOPLAY_MAX_MS = 50_000;
/** Сколько ждём авто-ход после отключения, прежде чем сдаваться. */
const AUTOPLAY_GIVEUP_MS = 75_000;

const socketA = io(SERVER_URL, { reconnection: false, timeout: 8000 }); // отключится
const socketB = io(SERVER_URL, { reconnection: false, timeout: 8000 }); // наблюдатель

const startedAt = Date.now();
const errors = [];
let finished = false;
let seatA = null;
let seatB = null;
let disconnectedAt = null;
let autoplayAt = null;
let giveupTimer = null;
const runDeadline = setTimeout(
  () => finish(false, `тайм-аут сценария (${RUN_TIMEOUT_MS / 1000} c)`),
  RUN_TIMEOUT_MS,
);

// Счётчик сыгранных карт (по событиям 'play' на сокете B).
let playCount = 0;

function finish(ok, message) {
  if (finished) return;
  finished = true;
  clearTimeout(runDeadline);
  if (giveupTimer) clearTimeout(giveupTimer);
  socketA.disconnect();
  socketB.disconnect();
  const secs = Math.round((Date.now() - startedAt) / 1000);
  console.log(`[smoke-offline] ${ok ? 'УСПЕХ' : 'ПРОВАЛ'}: ${message}`);
  console.log(`[smoke-offline] ходов сыграно: ${playCount}, время: ${secs} c`);
  if (errors.length > 0) console.log('[smoke-offline] ошибки сервера:', errors);
  process.exit(ok ? 0 : 1);
}

/** Игрок-человек: своё место, свой сокет, своё состояние, своя логика хода. */
function makeHuman(socket, name) {
  const human = { socket, seat: null, state: null, turnKey: '', tried: new Set() };

  socket.on('connect', () => socket.emit('join', { nickname: name }));
  socket.on('joined', (payload) => {
    human.seat = payload.seat;
    if (name === 'A') seatA = payload.seat;
    if (name === 'B') seatB = payload.seat;
  });
  socket.on('error', (payload) => {
    const message = typeof payload?.message === 'string' ? payload.message : 'неизвестная';
    errors.push(message);
    if (message === 'Нелегальный ход' && human.state?.phase === 'playing') {
      play(human, human.state.deal);
    }
  });

  socket.on('state', (state) => {
    human.state = state;
    if (name === 'B') onStateB(state);
    if (
      state.phase === 'playing' &&
      state.deal !== null &&
      state.deal.hand !== null &&
      state.deal.turnSeat === human.seat
    ) {
      play(human, state.deal);
    }
  });

  return human;
}

function play(human, deal) {
  if (deal === null || deal.hand === null) return;
  const key = `${deal.dealNumber}:${deal.turnSeat}:${deal.currentTrick.length}`;
  if (key !== human.turnKey) {
    human.turnKey = key;
    human.tried = new Set();
  }
  let candidates = legalCardIds(deal.hand, deal.currentTrick[0]?.card ?? null, forcedCardIdFor(deal))
    .filter((id) => !human.tried.has(id));
  if (candidates.length === 0) {
    candidates = deal.hand.map((c) => c.id).filter((id) => !human.tried.has(id));
  }
  if (candidates.length === 0) return; // подождём следующего state
  const cardId = candidates[Math.floor(Math.random() * candidates.length)];
  human.tried.add(cardId);
  human.socket.emit('playCard', { cardId });
}

const humanA = makeHuman(socketA, 'A');
const humanB = makeHuman(socketB, 'B');

function onStateB(state) {
  // Матч начался, когда заняты все 4 места (A + B + два бота).
  const filled = state.players.filter((p) => p !== null).length;
  if (filled < 4 || state.phase !== 'playing') return;

  // A добавляет ботов — ждём окончания первой взятки и отключаемся.
  if (disconnectedAt === null && playCount >= 4) {
    disconnectedAt = Date.now();
    console.log(`[smoke-offline] первая взятка сыграна, обрываем соединение A…`);
    socketA.disconnect();

    giveupTimer = setTimeout(() => {
      finish(false, 'авто-ход за отключившимся A не произошёл за отведённое время');
    }, AUTOPLAY_GIVEUP_MS);
  }
}

socketB.on('event', (event) => {
  if (event.type === 'play') {
    playCount += 1;
    if (disconnectedAt !== null && event.seat === seatA && autoplayAt === null) {
      const dt = Date.now() - disconnectedAt;
      if (dt >= AUTOPLAY_MIN_MS && dt <= AUTOPLAY_MAX_MS) {
        autoplayAt = dt;
        finish(
          true,
          `сервер сыграл за отключившегося A через ${Math.round(dt / 1000)} c ` +
            `(карта ${event.card.id}) — партия не зависла`,
        );
      } else {
        finish(
          false,
          `авто-ход A пришёл слишком ${dt < AUTOPLAY_MIN_MS ? 'рано' : 'поздно'}: ${dt} мс`,
        );
      }
    }
  }
});

// Join каждого человека отправляется в makeHuman (на событие 'connect').
// После join обоих людей A добавляет двух ботов — матч стартует автоматически.
socketA.on('joined', () => {
  // Дожидаемся, пока B тоже сядет (иначе addBot может занять место B).
  const waitForB = setInterval(() => {
    if (seatB !== null) {
      clearInterval(waitForB);
      socketA.emit('addBot');
      socketA.emit('addBot');
    }
  }, 100);
});

socketA.on('connect_error', (err) => {
  finish(false, `A: не удалось подключиться к ${SERVER_URL}: ${err.message}`);
});
socketB.on('connect_error', (err) => {
  finish(false, `B: не удалось подключиться к ${SERVER_URL}: ${err.message}`);
});
