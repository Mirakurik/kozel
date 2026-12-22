/**
 * Рубашка карты (docs/UI_STYLE.md §4): классический красно-белый узор
 * ромбиком, как в XP Hearts. Без ассетов — ромбы из повёрнутых на 45°
 * View в сетке. Размер: prop `small` (44×68, как CardView) или явные
 * `width`/`height` (например, маленький веер рук соперников 24×34).
 *
 * Использование: руки соперников (веер с нахлёстом), анимация раздачи.
 */
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { CARD_HEIGHT, CARD_WIDTH } from '../config';
import { shadow } from '../shadow';
import { COLORS } from '../theme';

interface CardBackProps {
  /** Небольшой размер (как у CardView small). */
  small?: boolean;
  /** Явные размеры (перекрывают small/базовый). */
  width?: number;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

/** Ромбы: 3 в ширину × 4 в высоту — классическая клетка рубашки. */
const DIAMOND_COLS = 3;
const DIAMOND_ROWS = 4;

export const CardBack = memo(function CardBack({
  small = false,
  width: widthProp,
  height: heightProp,
  style,
}: CardBackProps) {
  const width = widthProp ?? (small ? CARD_WIDTH - 12 : CARD_WIDTH);
  const height = heightProp ?? (small ? CARD_HEIGHT - 12 : CARD_HEIGHT);

  // Ячейка узора подстраивается под ширину (внутренняя рамка: отступ 3 + 1.5).
  const cell = Math.max(4, Math.floor((width - 9) / DIAMOND_COLS));
  const diamond = Math.max(2, Math.round(cell * 0.55));

  const diamonds: JSX.Element[] = [];
  for (let i = 0; i < DIAMOND_COLS * DIAMOND_ROWS; i += 1) {
    diamonds.push(
      <View key={i} style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: diamond, height: diamond, backgroundColor: COLORS.cardBackPattern, transform: [{ rotate: '45deg' }] }} />
      </View>,
    );
  }

  return (
    <View
      style={[
        styles.back,
        { width, height, borderRadius: Math.round(width * 0.14) },
        style,
      ]}
    >
      {/* Светлая внутренняя рамка — как у классических рубашек. */}
      <View style={styles.innerFrame}>
        <View
          style={[
            styles.diamondGrid,
            {
              width: DIAMOND_COLS * cell,
              height: DIAMOND_ROWS * cell,
            },
          ]}
        >
          {diamonds}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  back: {
    backgroundColor: COLORS.cardBackBase,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow('#000', 4, { offset: { width: 0, height: 2 }, opacity: 0.35 }),
    elevation: 3,
  },
  innerFrame: {
    ...StyleSheet.absoluteFillObject,
    margin: 3,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diamondGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});