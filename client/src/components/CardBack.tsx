/**
 * Рубашка карты (docs/UI_STYLE.md §4): классический красно-белый узор
 * ромбиком, как в XP Hearts. Без ассетов — ромбы из повёрнутых на 45°
 * View в сетке. Размер = размер карты (small — как у CardView).
 *
 * Использование: руки соперников (веер с нахлёстом), анимация раздачи.
 */
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { CARD_HEIGHT, CARD_WIDTH } from '../config';
import { COLORS } from '../theme';

interface CardBackProps {
  /** Небольшой размер (как у CardView small). */
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Ромбы: 3 в ширину × 4 в высоту — классическая клетка рубашки. */
const DIAMOND_COLS = 3;
const DIAMOND_ROWS = 4;
const CELL = 11;
const DIAMOND = 6;

export const CardBack = memo(function CardBack({ small = false, style }: CardBackProps) {
  const width = small ? CARD_WIDTH - 12 : CARD_WIDTH;
  const height = small ? CARD_HEIGHT - 12 : CARD_HEIGHT;

  const diamonds: JSX.Element[] = [];
  for (let i = 0; i < DIAMOND_COLS * DIAMOND_ROWS; i += 1) {
    diamonds.push(
      <View key={i} style={styles.diamondCell}>
        <View style={styles.diamond} />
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
              width: DIAMOND_COLS * CELL,
              height: DIAMOND_ROWS * CELL,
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
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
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
  diamondCell: {
    width: CELL,
    height: CELL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diamond: {
    width: DIAMOND,
    height: DIAMOND,
    backgroundColor: COLORS.cardBackPattern,
    transform: [{ rotate: '45deg' }],
  },
});
