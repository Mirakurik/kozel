/**
 * Конфигурация клиента.
 *
 * Адрес сервера по умолчанию; пользователь может переопределить его
 * на экране входа (значение хранится в useState, без AsyncStorage).
 */
export const DEFAULT_SERVER_URL = 'http://localhost:3000';

/** Никнейм: от 1 до 20 символов (ограничение сервера). */
export const NICKNAME_MIN = 1;
export const NICKNAME_MAX = 20;

/** Размер карты в пунктах (≈56×80). */
export const CARD_WIDTH = 56;
export const CARD_HEIGHT = 80;

/** Через сколько миллисекунд скрывать тост об ошибке. */
export const TOAST_TIMEOUT_MS = 4000;

/** Сколько миллисекунд показывать плашку «кто взял взятку» (после trickEnd). */
export const TRICK_FLASH_MS = 1800;

/** Длительность полёта карт взятки к победителю (до плашки trickEnd). */
export const FLY_TO_WINNER_MS = 750;
