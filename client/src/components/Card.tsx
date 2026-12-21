/**
 * Карточка карты: ранг + символ масти текстом (~56×80).
 * ♥♦ — красные, ♣♠ — чёрные; козыри помечаются золотой рамкой.
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CARD_HEIGHT, CARD_WIDTH } from '../config';
import { isTrump } from '../rules';
import { SUIT_SYMBOL, type Card } from '../state';

interface CardViewProps {
  card: Card;
  /** Тап по карте — сыграть (на игровом экране). */
  onPress?: () => void;
  /** Карта не может быть сыграна (не наш ход / нелегальная) — приглушить. */
  dimmed?: boolean;
  /** Небольшой размер (для взятки и чужих рук). */
  small?: boolean;
}

const RED = '#c62828';
const BLACK = '#1a1a1a';

export const CardView = memo(function CardView({
  card,
  onPress,
  dimmed = false,
  small = false,
}: CardViewProps) {
  const red = card.suit === 'hearts' || card.suit === 'diamonds';
  const color = red ? RED : BLACK;
  const trump = isTrump(card);

  const width = small ? CARD_WIDTH - 12 : CARD_WIDTH;
  const height = small ? Math.round((CARD_HEIGHT - 12) * 1) : CARD_HEIGHT;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.card,
        { width, height, borderRadius: Math.round(width * 0.14) },
        trump && styles.trumpBorder,
        dimmed && styles.dimmed,
        pressed && !!onPress && styles.pressed,
      ]}
    >
      <View style={styles.corner}>
        <Text style={[styles.rank, { color }]}>{card.rank}</Text>
        <Text style={[styles.suitSmall, { color }]}>{SUIT_SYMBOL[card.suit]}</Text>
      </View>
      <Text style={[styles.suitBig, { color, fontSize: small ? 18 : 24 }]}>
        {SUIT_SYMBOL[card.suit]}
      </Text>
      {trump && (
        <View style={styles.trumpBadge}>
          <Text style={styles.trumpBadgeText}>★</Text>
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fdfdf5',
    borderWidth: 1.5,
    borderColor: '#b9b9ad',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 4,
  },
  trumpBorder: {
    borderColor: '#c9a227',
    borderWidth: 2,
  },
  dimmed: {
    opacity: 0.35,
  },
  pressed: {
    transform: [{ scale: 0.95 }],
  },
  corner: {
    alignItems: 'flex-start',
  },
  rank: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 18,
  },
  suitSmall: {
    fontSize: 13,
    lineHeight: 14,
  },
  suitBig: {
    alignSelf: 'center',
    fontWeight: '700',
  },
  trumpBadge: {
    position: 'absolute',
    top: 2,
    right: 3,
  },
  trumpBadgeText: {
    fontSize: 9,
    color: '#c9a227',
  },
});
