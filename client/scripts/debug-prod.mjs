/**
 * Временная отладка: подключиться к проду, вывести ВСЕ события с таймингами.
 * Запуск: node client/scripts/debug-prod.mjs [URL]
 */
import { io } from 'socket.io-client';

const URL = process.argv[2] ?? 'https://kozel-q1hk.onrender.com';
const TRANSPORTS = process.argv[3] ? process.argv[3].split(',') : undefined;
const NICK = `Отладка-${Math.random().toString(36).slice(2, 6)}`;
const t0 = Date.now();
const log = (...a) =>
  console.log(`+${((Date.now() - t0) / 1000).toFixed(1)}s`, ...a);

log('connecting to', URL, 'as', NICK, 'transports=', TRANSPORTS ?? 'default');
const socket = io(URL, { reconnection: false, timeout: 15000, transports: TRANSPORTS });

socket.on('connect', () => {
  const engine = socket.io.engine;
  log('CONNECTED id=', socket.id, 'transport=', engine.transport.name);
  engine.on('upgrade', (t) => log('TRANSPORT UPGRADE ->', t.name));
  engine.on('error', (e) => log('ENGINE ERROR', e.message));
  log('emitting join');
  socket.emit('join', { nickname: NICK });
});
socket.on('connect_error', (e) => log('CONNECT_ERROR', e.message));
socket.on('disconnect', (reason) => log('DISCONNECT reason=', reason));
socket.onAny((event, ...args) => {
  const s = JSON.stringify(args);
  log('EVENT', event, s.length > 400 ? s.slice(0, 400) + '…' : s);
});

setTimeout(() => {
  log('emitting addBot');
  socket.emit('addBot');
}, 6000);

setTimeout(() => {
  // playCard без join — сервер обязан ответить событием 'error'
  // («Сначала займите место событием join»). Если и это молчит — события
  // клиента вообще не доходят до сервера.
  log('emitting playCard (ожидаем error-ответ)');
  socket.emit('playCard', { cardId: 'x' });
}, 10000);

setTimeout(() => {
  log('done, disconnecting');
  socket.disconnect();
  process.exit(0);
}, 25000);