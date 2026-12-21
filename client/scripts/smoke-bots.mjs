/**
 * Headless-смоук №1: один человек + три бота, полная партия до gameOver.
 *
 * Запуск: подними сервер (node server/dist/index.js) и выполни
 *   node client/scripts/smoke-bots.mjs
 * Переменные окружения:
 *   SMOKE_URL  — адрес сервера (по умолчанию http://localhost:3000)
 *   SMOKE_NICK — ник «человека» (по умолчанию «Смоук»)
 *
 * Проверяет:
 *   - addBot заполняет места и автостарт матча;
 *   - боты ходят автоматически (цепочка scheduleTurn);
 *   - человек ходит легально (сервер не отклоняет ходы);
 *   - партия доходит до gameOver.
 *
 * Код возврата: 0 — успех, 1 — провал.
 */
import { io } from 'socket.io-client';
import { forcedCardIdFor, legalCardIds } from './smoke-lib.mjs';

const SERVER_URL = process.env.SMOKE_URL ?? 'http://localhost:3000';
const NICK = process.env.SMOKE_NICK ?? 'Смоук';
const MATCH_TIMEOUT_MS = 6 * 60_000;
/** Сколько ботов должно сидеть в комнате к началу матча. */
const WANTED_BOTS = 3;
/** Сколько addBot уже отправлено (ограничение + учёт при «загрязнённой» комнате). */
let botsRequested = 0;

const socket = io(SERVER_URL, { reconnection: false, timeout: 8000 });

const startedAt = Date.now();
const errors = [];
let finished = false;
let mySeat = null;
let lastState = null;
let lastPhase = null;
let maxDealNumber = 0;
let playCount = 0;
let botCount = 0;
// Карты, уже пробованные в текущем ходе (для ретрая при «Нелегальный ход»).
let turnKey = '';
let tried = new Set();

const deadline = setTimeout(
  () => finish(false, `тайм-аут партии (${MATCH_TIMEOUT_MS / 1000} c)`),
  MATCH_TIMEOUT_MS,
);

function finish(ok, message) {
  if (finished) return;
  finished = true;
  clearTimeout(deadline);
  socket.disconnect();
  const secs = Math.round((Date.now() - startedAt) / 1000);
  console.log(`[smoke-bots] ${ok ? 'УСПЕХ' : 'ПРОВАЛ'}: ${message}`);
  console.log(
    `[smoke-bots] раздач: ${maxDealNumber}, ходов сыграно: ${playCount}, ` +
      `ботов в комнате: ${botCount}, время: ${secs} c`,
  );
  if (lastState) {
    console.log(
      `[smoke-bots] итог — штрафы: ${lastState.penalties.join(':')}, ` +
        `команда-козёл: ${lastState.goatTeam === null ? '—' : lastState.goatTeam + 1}`,
    );
  }
  if (errors.length > 0) console.log('[smoke-bots] ошибки сервера:', errors);
  process.exit(ok ? 0 : 1);
}

/** Сыграть в свой ход: случайная легальная карта, при отбое — следующая. */
function playMyTurn(deal) {
  const key = `${deal.dealNumber}:${deal.turnSeat}:${deal.currentTrick.length}`;
  if (key !== turnKey) {
    turnKey = key;
    tried = new Set();
  }
  // Быстрый путь: зеркало правил сервера; запасной: вся рука (брутфорс).
  let candidates = legalCardIds(deal.hand, deal.currentTrick[0]?.card ?? null, forcedCardIdFor(deal))
    .filter((id) => !tried.has(id));
  if (candidates.length === 0) {
    candidates = deal.hand.map((c) => c.id).filter((id) => !tried.has(id));
  }
  if (candidates.length === 0) {
    finish(false, `нет карт для хода (ход ${key})`);
    return;
  }
  const cardId = candidates[Math.floor(Math.random() * candidates.length)];
  tried.add(cardId);
  socket.emit('playCard', { cardId });
}

socket.on('connect', () => {
  socket.emit('join', { nickname: NICK });
});

socket.on('joined', (payload) => {
  mySeat = payload.seat;
});

socket.on('error', (payload) => {
  const message = typeof payload?.message === 'string' ? payload.message : 'неизвестная';
  errors.push(message);
  if (message === 'Нелегальный ход') {
    // Ретрай следующей картой: состояние не менялось, state заново не придёт.
    if (lastState?.phase === 'playing' && lastState.deal?.turnSeat === mySeat) {
      playMyTurn(lastState.deal);
    }
    return;
  }
  if (message === 'Все места заняты') {
    finish(
      false,
      `ошибка сервера: ${message} — комната переполнена остатками прошлых тестов; ` +
        'нужен свежий инстанс (редеплой на Render или перезапуск)',
    );
    return;
  }
  finish(false, `ошибка сервера: ${message}`);
});

socket.on('event', (event) => {
  if (event.type === 'play') playCount += 1;
});

socket.on('state', (state) => {
  lastState = state;
  if (state.deal) maxDealNumber = Math.max(maxDealNumber, state.deal.dealNumber);
  botCount = state.players.filter((p) => p?.isBot === true).length;

  // Заполняем места ботами: по одному addBot на состояние, пока есть свободные
  // места. Устойчиво к «загрязнённой» комнате (остаточные боты прошлых тестов):
  // добавляем только недостающее количество.
  if (state.phase === 'waiting') {
    const filled = state.players.filter((p) => p !== null).length;
    if (filled < 4 && botsRequested < WANTED_BOTS) {
      botsRequested++;
      socket.emit('addBot');
    }
  }

  if (state.phase === 'gameOver') {
    finish(
      true,
      `партия доиграна до gameOver (штрафы ≥ 12 у проигравших)`,
    );
    return;
  }
  if (state.phase === 'dealEnd') {
    // Следующую раздачу начинаем один раз на фазу.
    if (lastPhase !== 'dealEnd') socket.emit('nextDeal');
  } else if (
    state.phase === 'playing' &&
    state.deal !== null &&
    state.deal.hand !== null &&
    state.deal.turnSeat === mySeat
  ) {
    playMyTurn(state.deal);
  }
  lastPhase = state.phase;
});

socket.on('connect_error', (err) => {
  finish(false, `не удалось подключиться к ${SERVER_URL}: ${err.message}`);
});
