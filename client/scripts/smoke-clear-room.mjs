/**
 * Headless-смоук №3: админ-очистка комнаты (этап 5, Шаг 2).
 *
 * Проверяет эндпоинт POST /admin/clear-room на живом сервере:
 *   1. щупает /health и наличие эндпоинта (404 → старый билд, не задеплоен);
 *   1.5. с ключом — предочистка: один вызов проверяет env (403 «не задан» →
 *        чистый выход) и ключ (403 «Неверный ключ» → бросок) ДО засорения —
 *        комната остаётся целой при любом «нет»;
 *   2. засоряет комнату: join + 3 бота (матч автостартует);
 *   3. вызывает очистку с ключом (CLEAR_ROOM_KEY);
 *   4. проверяет: боты удалены, живой игрок остался, фаза waiting;
 *   5. новый игрок может войти (главная боль прода — «Все места заняты»);
 *   6. сам за собой убирает комнату (даже при провале сценария).
 *
 * Запуск (сервер должен быть запущен, CLEAR_ROOM_KEY — задан на нём):
 *   node client/scripts/smoke-clear-room.mjs
 * Переменные окружения:
 *   SMOKE_URL      — адрес сервера (по умолчанию http://localhost:3000;
 *                    прод: https://kozel-q1hk.onrender.com)
 *   SMOKE_NICK     — ник «человека» (по умолчанию «Смоук-очистка»)
 *   CLEAR_ROOM_KEY — админ-ключ; ДОЛЖЕН совпадать с env сервера.
 *                    Без ключа скрипт только щупает /health и НЕ засоряет
 *                    комнату (иначе бы его пришлось чистить редеплоем).
 *
 * ⚠️ Запускай, когда в комнате нет живых игроков: очистка сбрасывает чужой
 *    матч (это админ-действие, сценарий рассчитан на опустевший прод).
 *
 * Код возврата: 0 — успех, 1 — провал.
 */
import { io } from 'socket.io-client';

const SERVER_URL = process.env.SMOKE_URL ?? 'http://localhost:3000';
const NICK = process.env.SMOKE_NICK ?? 'Смоук-очистка';
const ADMIN_KEY = process.env.CLEAR_ROOM_KEY;
const DEADLINE_MS = 60_000;

const errors = [];
let finished = false;
let latestState = null;
let addedBots = 0;
let polluted = false; // добавлен хотя бы один бот → при провале чистим

const deadline = setTimeout(
  () => finish(false, `тайм-аут сценария (${DEADLINE_MS / 1000} c)`),
  DEADLINE_MS,
);

function finish(ok, message) {
  if (finished) return;
  finished = true;
  clearTimeout(deadline);
  console.log(`[smoke-clear-room] ${ok ? 'УСПЕХ' : 'ПРОВАЛ'}: ${message}`);
  if (errors.length > 0) console.log('[smoke-clear-room] ошибки сервера:', errors);
  process.exit(ok ? 0 : 1);
}

/** Best-effort очистка при провале: не оставить комнату засорённой. */
async function cleanupOnFailure() {
  if (!polluted || !ADMIN_KEY) return;
  try {
    const res = await fetch(
      `${SERVER_URL}/admin/clear-room?key=${encodeURIComponent(ADMIN_KEY)}`,
      { method: 'POST' },
    );
    const body = await res.json().catch(() => null);
    console.log(
      `[smoke-clear-room] самоочистка после провала: HTTP ${res.status}`,
      body ? JSON.stringify(body) : '',
    );
  } catch (e) {
    console.log('[smoke-clear-room] самоочистка не удалась:', e.message);
  }
}

function fail(message) {
  cleanupOnFailure().finally(() => finish(false, message));
}

/** Дождаться первого события из списка (joined ИЛИ error). */
function raceOnce(socket, evA, evB, timeoutMs = 10_000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      detach();
      reject(new Error(`тайм-аут ожидания ${evA}/${evB}`));
    }, timeoutMs);
    const hA = (payload) => {
      detach();
      resolve({ ok: true, payload });
    };
    const hB = (payload) => {
      detach();
      resolve({ ok: false, message: payload?.message ?? 'неизвестная' });
    };
    const detach = () => {
      clearTimeout(t);
      socket.off(evA, hA);
      socket.off(evB, hB);
    };
    socket.on(evA, hA);
    socket.on(evB, hB);
  });
}

/**
 * Дождаться state, удовлетворяющего предикату.
 *
 * Сначала проверяем уже накопленный latestState (глобальный обработчик
 * пишет в него КАЖДОЕ событие 'state' с момента подключения). Иначе —
 * гонка: состояние могло прийти ДО регистрации обработчика ниже и быть
 * потеряно. Пример: третий addBot заносит последнее место — матч
 * автостартует внутри game.join(), и sync() рассылает ОДНО состояние
 * {botCount: 3, phase: 'playing'}, которое «съедает» предыдущее ожидание;
 * если первый ход у человека, новых событий не будет вовсе (scheduleTurn
 * молчит для онлайн-игрока) — ожидание phase !== 'waiting' висело бы 10 с.
 *
 * Проверка latestState + регистрация handler — один синхронный блок:
 * событие, доставленное после регистрации, поймает handler; доставленное
 * раньше — уже лежит в latestState. Окно для гонки отсутствует.
 */
function waitForState(socket, pred, timeoutMs = 10_000) {
  if (latestState !== null && pred(latestState)) return Promise.resolve(latestState);
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      detach();
      reject(new Error('тайм-аут ожидания состояния'));
    }, timeoutMs);
    const handler = (state) => {
      if (pred(state)) {
        detach();
        resolve(state);
      }
    };
    const detach = () => {
      clearTimeout(t);
      socket.off('state', handler);
    };
    socket.on('state', handler);
  });
}

const botCount = (s) => s.players.filter((p) => p?.isBot === true).length;
const freeSeats = (s) => s.players.filter((p) => p === null).length;

/** POST /admin/clear-room с ключом; бросает при HTTP-ошибке. */
async function adminClear() {
  const res = await fetch(
    `${SERVER_URL}/admin/clear-room?key=${encodeURIComponent(ADMIN_KEY ?? '')}`,
    { method: 'POST' },
  );
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.ok) {
    throw new Error(
      `clear-room: HTTP ${res.status} ${body ? JSON.stringify(body) : '(нет тела)'}`,
    );
  }
  return body;
}

async function main() {
  // 0) health + существование эндпоинта.
  const healthRes = await fetch(`${SERVER_URL}/health`);
  if (!healthRes.ok) throw new Error(`/health: HTTP ${healthRes.status}`);
  const health = await healthRes.json();
  const clearsBefore = health?.diag?.clears ?? null;

  if (!ADMIN_KEY) {
    finish(
      true,
      `health OK; CLEAR_ROOM_KEY не задан — сценарий засорения/очистки пропущен ` +
        `(иначе пришлось бы чистить комнату редеплоем). Задай ключ и повтори.`,
    );
    return;
  }

  // 0.5) Проверка ключа ДО засорения: очистка нашим ключом. Один вызов
  //   проверяет всё, и комната остаётся целой при любом «нет»:
  //   404 → старый билд; 403 «не задан» → env не задан на сервере (чистый
  //   выход — задай CLEAR_ROOM_KEY в дашборде Render); 403 «Неверный ключ»
  //   → ключ не подошёл (бросок — НЕ засоряем); 200 → ключ верен и комната
  //   предочищена (предусловие сценария: живых игроков нет).
  const pre = await fetch(
    `${SERVER_URL}/admin/clear-room?key=${encodeURIComponent(ADMIN_KEY)}`,
    { method: 'POST' },
  );
  const preBody = await pre.json().catch(() => null);
  if (pre.status === 404) {
    throw new Error(
      'эндпоинт /admin/clear-room не найден (404) — на сервере старый билд, ' +
        'задеплой Шаг 2 (push в main → авто-деплой Render)',
    );
  }
  if (pre.status === 403) {
    const why = preBody?.error ?? '(нет тела)';
    if (why.includes('не задан')) {
      finish(
        true,
        `эндпоинт есть, но CLEAR_ROOM_KEY не задан на сервере (${why}) — ` +
          `комната НЕ засорялась; задай ключ в дашборде Render и повтори`,
      );
      return;
    }
    throw new Error(
      `очистка не приняла ключ: ${why} — комната НЕ засорялась; сверь CLEAR_ROOM_KEY`,
    );
  }
  if (!pre.ok || !preBody?.ok) {
    throw new Error(
      `предочистка: HTTP ${pre.status} ${preBody ? JSON.stringify(preBody) : '(нет тела)'}`,
    );
  }
  console.log(
    `[smoke-clear-room] ключ принят, предочистка: удалено=${preBody.removed}, ` +
      `осталось=${preBody.kept}`,
  );

  // 1) подключение + join (при «ник занят/места заняты» — чистим и повторяем).
  const socket = io(SERVER_URL, { reconnection: false, timeout: 8_000 });
  socket.on('state', (s) => {
    latestState = s;
  });
  socket.on('error', (p) => {
    errors.push(p?.message ?? 'неизвестная');
  });
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', (e) => reject(new Error(`connect: ${e.message}`)));
  });

  socket.emit('join', { nickname: NICK });
  let joined = await raceOnce(socket, 'joined', 'error');
  if (!joined.ok && /занят|места/.test(joined.message)) {
    // Комната была засорена до нас — чистим и повторяем вход.
    console.log(`[smoke-clear-room] вход не удался (${joined.message}) — чищу комнату и повторяю`);
    await adminClear();
    socket.emit('join', { nickname: NICK });
    joined = await raceOnce(socket, 'joined', 'error');
  }
  if (!joined.ok) throw new Error(`join: ${joined.message}`);
  const mySeat = joined.payload.seat;

  // 2) засорение: три бота → полная комната → автостарт матча.
  for (let i = 0; i < 3; i++) {
    if (latestState && freeSeats(latestState) === 0) {
      throw new Error('свободных мест для ботов нет — комната засорена сильнее ожидаемого');
    }
    socket.emit('addBot');
    addedBots++;
    polluted = true;
    await waitForState(socket, (s) => botCount(s) >= i + 1);
  }
  await waitForState(socket, (s) => s.phase !== 'waiting');
  console.log('[smoke-clear-room] комната засорена: 3 бота, матч идёт — вызываю очистку');

  // 3) очистка.
  const result = await adminClear();
  if (result.removed < 3) {
    throw new Error(`очистка удалила только ${result.removed} мест (ожидал ≥ 3 ботов)`);
  }
  if (result.kept < 1) {
    throw new Error(`очистка удалила живого игрока (kept=${result.kept}, ожидал ≥ 1)`);
  }
  console.log(
    `[smoke-clear-room] очистка: удалено=${result.removed}, осталось=${result.kept}`,
  );

  // 4) состояние после очистки: waiting, ботов нет, живой игрок на месте.
  const after = await waitForState(
    socket,
    (s) => s.phase === 'waiting' && botCount(s) === 0,
  );
  if (!after.players.some((p) => p?.nickname === NICK)) {
    throw new Error('после очистки живой игрок пропал из комнаты');
  }

  // 5) новый игрок может войти (боль прода «Все места заняты» лечится).
  socket.disconnect();
  const socket2 = io(SERVER_URL, { reconnection: false, timeout: 8_000 });
  socket2.on('error', (p) => errors.push(p?.message ?? 'неизвестная'));
  await new Promise((resolve, reject) => {
    socket2.once('connect', resolve);
    socket2.once('connect_error', (e) => reject(new Error(`connect2: ${e.message}`)));
  });
  socket2.emit('join', { nickname: `${NICK}-2` });
  const joined2 = await raceOnce(socket2, 'joined', 'error');
  if (!joined2.ok) {
    socket2.disconnect();
    throw new Error(`новый игрок не смог войти после очистки: ${joined2.message}`);
  }
  socket2.disconnect(); // waiting → место освобождается, комната остаётся чистой

  // 6) диагностика: счётчик очисток нарос.
  const health2 = await fetch(`${SERVER_URL}/health`);
  const healthBody = await health2.json().catch(() => null);
  if (clearsBefore !== null && healthBody?.diag?.clears !== null && healthBody?.diag?.clears !== undefined) {
    if (healthBody.diag.clears <= clearsBefore) {
      console.log('[smoke-clear-room] предупреждение: diag.clears не вырос');
    }
  }

  finish(
    true,
    `очистка работает: боты удалены, живой игрок сохранён (место ${mySeat}), ` +
      `новый игрок входит; комната оставлена чистой`,
  );
}

main().catch((e) => fail(e.message));
