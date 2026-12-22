/**
 * Прода-диагностика (временная мера — удалить после выяснения проблемы
 * окружения Render).
 *
 * Счётчики и последние ошибки отдаются через GET /health, чтобы точно
 * определить, где обрывается связь:
 *   - httpRequests/connections не растут → запросы не доходят до приложения;
 *   - events/joins растут, handlerErrors непустой → исключение в обработчике;
 *   - events/joins растут без ошибок, но клиент ничего не получает →
 *     проблема на пути ответа (прокси Render/Cloudflare).
 * Поле diag.node/pid/startedAt одновременно служит маркером того, какой
 * билд реально запущен на проде.
 */
export interface Diagnostics {
  node: string;
  pid: number;
  startedAt: string;
  /** Все HTTP-запросы к приложению (включая /socket.io/ polling). */
  httpRequests: number;
  /** Сколько раз сработал io.on('connection'). */
  connections: number;
  /** Ошибки engine.io (connection_error и т.п.). */
  engineErrors: string[];
  /** Вызовы обработчиков событий комнаты (join/addBot/playCard/…). */
  events: number;
  /** Вызовы обработчика 'join'. */
  joins: number;
  /** Успешные rejoin по нику (игрок вернулся на своё место после обрыва). */
  rejoins: number;
  /** Сокеты, отключённые за 30 минут молчания (idle-кик). */
  idleKicks: number;
  /** Административные очистки комнаты (POST /admin/clear-room). */
  clears: number;
  /** Исключения внутри обработчиков комнаты. */
  handlerErrors: string[];
  /** uncaughtException/unhandledRejection. */
  uncaught: string[];
  /** Последний запрос к /socket.io/ (отпечаток прокси). */
  lastSocketIoRequest: string | null;
}

const MAX_RECORDS = 10;

export const diag: Diagnostics = {
  node: process.version,
  pid: process.pid,
  startedAt: new Date().toISOString(),
  httpRequests: 0,
  connections: 0,
  engineErrors: [],
  events: 0,
  joins: 0,
  rejoins: 0,
  idleKicks: 0,
  clears: 0,
  handlerErrors: [],
  uncaught: [],
  lastSocketIoRequest: null,
};

/** Записать ошибку в список (с меткой времени) и продублировать в консоль. */
export function recordError(list: string[], err: unknown): void {
  const raw = err instanceof Error ? (err.stack ?? err.message) : String(err);
  const line = `${new Date().toISOString()} ${raw}`;
  list.push(line);
  if (list.length > MAX_RECORDS) list.splice(0, list.length - MAX_RECORDS);
  console.error('[diag]', raw);
}