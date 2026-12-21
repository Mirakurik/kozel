/**
 * Классическое окно Windows: светло-серая панель (#ece9d8) с бевелом и
 * полосой заголовка — синий градиент, белый жирный текст (как диалоги
 * Microsoft Hearts/Spades XP-эры). Спека: docs/UI_STYLE.md §8.
 *
 * Используется для модалок dealEnd/gameOver и формы входа.
 */
import type { PropsWithChildren } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../theme';

interface WinDialogProps extends PropsWithChildren {
  /** Текст полосы заголовка. */
  title: string;
  style?: StyleProp<ViewStyle>;
}

export function WinDialog({ title, children, style }: WinDialogProps) {
  return (
    <View style={[styles.window, style]}>
      {/* Полоса заголовка: синий градиент, белая жирная надпись. */}
      <LinearGradient
        colors={[COLORS.titleBlue, COLORS.titleBlueEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.titleBar}
      >
        <Text style={styles.titleText} numberOfLines={1}>
          {title}
        </Text>
      </LinearGradient>
      {/* Тело окна: светло-серый фон Windows, содержимое по центру. */}
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  window: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.winBg,
    // Бевел окна: светлая кромка сверху-слева, тёмная снизу-справа.
    borderWidth: 2,
    borderTopColor: '#ffffff',
    borderLeftColor: '#ffffff',
    borderBottomColor: COLORS.winShadow,
    borderRightColor: COLORS.winShadow,
    borderRadius: 4,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  titleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  titleText: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    padding: 18,
    alignItems: 'center',
  },
});