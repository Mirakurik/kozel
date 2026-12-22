/**
 * Кросс-платформенные тени (этап 5, Шаг 1 — чистка RNW-депрекейшнов).
 *
 * RNW (web) объявляет `shadow*`/`textShadow*` устаревшими и warn'ит в консоль
 * («Use boxShadow»/«Use textShadow»); вместо них на web нужно передавать
 * `boxShadow`/`textShadow` CSS-строками (RNW мапит их 1:1 в CSS).
 *
 * На native остаётся классический API, чтобы НЕ менять текущий вид:
 * - iOS: `shadow*` — единственный нативный API теней (в RN 0.76.9 iOS
 *   `boxShadow` не поддерживает);
 * - Android: тень рисует `elevation` у вызывающего стиля (shadow* на Android
 *   игнорируется и не warn'ит; `boxShadow` требует API 28+ и удвоился бы
 *   с elevation — поэтому не вводим его на Android).
 */
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

type Offset = { width: number; height: number };

/**
 * Прозрачность, вшитая в цвет: `#000` + 0.35 → `rgba(0, 0, 0, 0.35)`.
 * Понимает только hex #rgb/#rrggbb (единственные форматы в проекте);
 * прочие значения (rgba-строки и т.п.) возвращаются как есть — у них
 * альфа уже задана явно.
 */
function withAlpha(color: string, alpha: number): string {
  if (alpha >= 1) return color;
  const hex = color.replace('#', '');
  if (hex.length !== 3 && hex.length !== 6) return color;
  const full =
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Тень view. Web — CSS `boxShadow`; iOS/Android — классический `shadow*`
 * (на Android фактическую тень даёт `elevation` вызывающего стиля).
 *
 * @param color  цвет тени (hex или готовая rgba-строка);
 * @param radius радиус размытия;
 * @param options.offset  смещение (по умолчанию {0, 2});
 * @param options.opacity прозрачность тени (по умолчанию 1).
 */
export function shadow(
  color: string,
  radius: number,
  options: { offset?: Offset; opacity?: number } = {},
): ViewStyle {
  const offset = options.offset ?? { width: 0, height: 2 };
  const opacity = options.opacity ?? 1;
  if (Platform.OS === 'web') {
    return {
      boxShadow: `${offset.width}px ${offset.height}px ${radius}px ${withAlpha(
        color,
        opacity,
      )}`,
    };
  }
  return {
    shadowColor: color,
    shadowOpacity: opacity,
    shadowRadius: radius,
    shadowOffset: offset,
  };
}

/**
 * Тень текста. Web — CSS `textShadow` (RNW); iOS/Android — `textShadow*`
 * (единственный нативный API; на native RNW-предупреждений нет).
 *
 * @param color  цвет тени (rgba-строка или hex);
 * @param radius радиус размытия;
 * @param offset смещение (по умолчанию {0, 1}).
 */
export function textShadow(
  color: string,
  radius: number,
  offset: Offset = { width: 0, height: 1 },
): TextStyle {
  if (Platform.OS === 'web') {
    // RNW пробрасывает `textShadow` как CSS text-shadow; в типах RN 0.76.9
    // этого пропа нет — приведение безопасно (web-only ветка).
    return {
      textShadow: `${offset.width}px ${offset.height}px ${radius}px ${color}`,
    } as TextStyle;
  }
  return {
    textShadowColor: color,
    textShadowOffset: offset,
    textShadowRadius: radius,
  };
}