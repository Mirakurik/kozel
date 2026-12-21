/**
 * Карточка карты: классический вид «Червы/Пики» Windows (docs/UI_STYLE.md §4).
 * Белый фон, тонкая серая рамка, скругление, тень; индекс «ранг+масть» в левом
 * верхнем углу (+ зеркальный в правом нижнем); ♥♦ красные, ♠♣ чёрные.
 *
 * Козырь — деликатный золотой ★ в углу (без толстой золотой рамки).
 * Играбельные карты (проп playable) — зелёное свечение + лёгкий подъём
 * (тренд современных дураков); нелегальные — приглушение (dimmed).
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CARD_HEIGHT, CARD_WIDTH } from '../config';
import { isTrump } from '../rules';
import { SUIT_SYMBOL, type Card } from '../state';
import { COLORS } from '../theme';

interface CardViewProps {
  card: Card;
  /** Тап по карте — сыграть (на игровом экране). */
  onPress?: () => void;
  /** Карта не может быть сыграна (не наш ход / нелегальная) — приглушить. */
  dimmed?: boolean;
  /** Карта легальна и её можно сыграть — зелёное свечение + подъём. */
  playable?: boolean;
  /** Небольшой размер (для взятки и чужих рук). */
  small?: boolean;
}

export const CardView = memo(function CardView({
  card,
  onPress,
  dimmed = false,
  playable = false,
  small = false,
}: CardViewProps) {
  const red = card.suit === 'hearts' || card.suit === 'diamonds';
  const color = red ? COLORS.cardRed : COLORS.cardBlack;
  const trump = isTrump(card);

  const width = small ? CARD_WIDTH - 12 : CARD_WIDTH;
  const height = small ? CARD_HEIGHT - 12 : CARD_HEIGHT;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.card,
        { width, height, borderRadius: Math.round(width * 0.14) },
        trump && styles.trumpAccent,
        playable && !dimmed && styles.playable,
        dimmed && styles.dimmed,
        pressed && !!onPress && styles.pressed,
      ]}
    >
      <View style={styles.corner}>
        <Text style={[styles.rank, { color, fontSize: small ? 13 : 16 }]}>
          {card.rank}
        </Text>
        <Text style={[styles.suitSmall, { color }]}>{SUIT_SYMBOL[card.suit]}</Text>
      </View>
      <Text style={[styles.suitBig, { color, fontSize: small ? 18 : 24 }]}>
        {SUIT_SYMBOL[card.suit]}
      </Text>
      {/* Зеркальный индекс в правом нижнем углу — как у настоящих карт. */}
      {!small && (
        <View style={styles.cornerMirror} pointerEvents="none">
          <Text style={[styles.rank, { color }]}>{card.rank}</Text>
          <Text style={[styles.suitSmall, { color }]}>{SUIT_SYMBOL[card.suit]}</Text>
        </View>
      )}
      {trump && (
        <View style={styles.trumpBadge} pointerEvents="none">
          <Text style={[styles.trumpBadgeText, { fontSize: small ? 8 : 10 }]}>★</Text>
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.cardFace,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 4,
    // Классическая тень карты (RNW мапит shadow* в box-shadow).
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  // Козырь: деликатный акцент — тонкая золотая кромка + ★ (см. trumpBadge).
  trumpAccent: {
    borderColor: COLORS.trumpGold,
  },
  // Играбельная карта: зелёное свечение и лёгкий подъём (1.03).
  playable: {
    borderWidth: 2,
    borderColor: COLORS.playableGlow,
    shadowColor: COLORS.playableGlow,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    transform: [{ scale: 1.03 }],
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
  cornerMirror: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    alignItems: 'flex-end',
    transform: [{ rotate: '180deg' }],
  },
  trumpBadge: {
    position: 'absolute',
    top: 2,
    right: 3,
  },
  trumpBadgeText: {
    color: COLORS.trumpGold,
    fontWeight: '700',
  },
});
