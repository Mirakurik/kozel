/**
 * Кнопка в духе Windows 95/XP: цветная с объёмным бевелом — светлая кромка
 * сверху-слева, тёмная снизу-справа (план фазы 4, вариант B: цвет + бевел,
 * совместимо с сукном). При нажатии бевел инвертируется — кнопка
 * «вдавливается». Спека: docs/UI_STYLE.md §8.
 */
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Pressable, StyleSheet, Text } from 'react-native';
import { COLORS } from '../theme';

type Variant = 'green' | 'gold' | 'gray';

interface WinButtonProps {
  label: string;
  onPress: () => void;
  /** Цветовая схема: зелёная (основная), золотая (акцент), серая Win95. */
  variant?: Variant;
  disabled?: boolean;
  /** Переопределение отступов/размера (например, маленькая кнопка в шапке). */
  style?: StyleProp<ViewStyle>;
  /** Переопределение текста (например, fontSize поменьше в шапке). */
  textStyle?: StyleProp<TextStyle>;
}

/** Палитра бевела каждой схемы: bg, светлая кромка, тёмная кромка, текст. */
const VARIANTS: Record<Variant, { bg: string; light: string; dark: string; fg: string }> = {
  green: {
    bg: COLORS.btnGreen,
    light: 'rgba(255, 255, 255, 0.75)',
    dark: '#14532d',
    fg: '#ffffff',
  },
  gold: {
    bg: COLORS.btnGold,
    light: 'rgba(255, 255, 255, 0.65)',
    dark: '#a16207',
    fg: '#1c1917',
  },
  gray: {
    bg: COLORS.winFace,
    light: '#ffffff',
    dark: COLORS.winShadow,
    fg: '#1c1917',
  },
};

export function WinButton({ label, onPress, variant = 'green', disabled = false, style, textStyle }: WinButtonProps) {
  const v = VARIANTS[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: v.bg },
        // Бевел: поднята (pressed) → вдавлена (кромки инвертированы).
        pressed && !disabled
          ? {
              borderTopColor: v.dark,
              borderLeftColor: v.dark,
              borderBottomColor: v.light,
              borderRightColor: v.light,
            }
          : {
              borderTopColor: v.light,
              borderLeftColor: v.light,
              borderBottomColor: v.dark,
              borderRightColor: v.dark,
            },
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text style={[styles.text, { color: v.fg }, textStyle]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    // Углы почти квадратные — как у кнопок Windows 95.
    borderRadius: 3,
    borderWidth: 3,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 15,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.5,
  },
});