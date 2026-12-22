import express from 'express';
import cors from 'cors';
import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { Server } from 'socket.io';
import { Room } from './room.js';
import { diag, recordError } from './diag.js';

const app = express();
app.use(cors());

// Счётчик HTTP-запросов + отпечаток последнего запроса к /socket.io/ —
// прода-диагностика (см. diag.ts).
app.use((req, _res, next) => {
  diag.httpRequests++;
  if (req.url?.startsWith('/socket.io/')) {
    diag.lastSocketIoRequest = JSON.stringify({
      method: req.method,
      httpVersion: req.httpVersion,
      url: req.url,
      headers: {
        'content-type': req.headers['content-type'] ?? null,
        upgrade: req.headers['upgrade'] ?? null,
        via: req.headers['via'] ?? null,
        'cf-ray': req.headers['cf-ray'] ?? null,
        'x-forwarded-for': req.headers['x-forwarded-for'] ?? null,
        'x-forwarded-proto': req.headers['x-forwarded-proto'] ?? null,
      },
    });
  }
  next();
});

// Healthcheck: { ok: true } + прода-диагностика.
app.get(['/', '/health'], (_req, res) => {
  res.json({ ok: true, diag });
});

// Незакрытые исключения: записать и НЕ завершать процесс — иначе при каждом
// крэше теряется in-memory диагностика и Render молча перезапускает сервис.
// Временная мера для отладки прода (после фикса убрать).
process.on('uncaughtException', (err) => {
  recordError(diag.uncaught, err);
});
process.on('unhandledRejection', (reason) => {
  recordError(diag.uncaught, reason);
});

const server = createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  // Мягкие ping-таймауты: дефолтные 25s/20s обрывают троттлинг фоновых
  // вкладок мобильных браузеров (таймеры уснуты → pong не приходит).
  // 30s/60s переживают блокировку экрана и медленный холодный старт Render.
  pingInterval: 30_000,
  pingTimeout: 60_000,
});

// Ошибки engine.io (в т.ч. premature close polling-соединения).
(io.engine as unknown as { on(ev: string, cb: (err: Error) => void): void }).on(
  'connection_error',
  (err) => recordError(diag.engineErrors, err.message),
);

// Один экземпляр комнаты (и внутри неё один Game) на весь сервер.
const room = new Room(io);

/**
 * Административная очистка комнаты (этап 5, Шаг 2 — лечит «загрязнение
 * комнаты» остаточными ботами и призраками, из-за которого тесты прода
 * дважды упирались в «Все места заняты»).
 *
 * POST /admin/clear-room?key=… — ключ сверяется с env CLEAR_ROOM_KEY
 * (ставится в дашборде Render); если env не задан — эндпоинт выключен (403).
 * Сбрасывает комнату в 'waiting', удаляет ботов и дисконнект-игроков;
 * живых игроков не трогает (см. Room.clearRoom). Идемпотентен.
 */
app.post('/admin/clear-room', (req, res) => {
  const expected = process.env.CLEAR_ROOM_KEY;
  const provided = req.query.key;
  if (expected === undefined || expected.length === 0) {
    res.status(403).json({ ok: false, error: 'CLEAR_ROOM_KEY не задан — эндпоинт выключен' });
    return;
  }
  if (typeof provided !== 'string' || !safeEquals(provided, expected)) {
    res.status(403).json({ ok: false, error: 'Неверный ключ' });
    return;
  }
  const result = room.clearRoom();
  console.log(
    `[admin] clear-room: удалено мест=${result.removed}, осталось игроков=${result.kept}`,
  );
  res.json({ ok: true, ...result });
});

/** Сравнение строк без утечки времени по длине/содержимому (админ-ключ). */
function safeEquals(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

io.on('connection', (socket) => {
  diag.connections++;
  room.handleConnection(socket);
});

const port = Number(process.env.PORT ?? 3000);
server.listen(port, () => {
  console.log(`kozel server listening on http://localhost:${port}`);
  console.log('[diag] started', JSON.stringify(diag));
});