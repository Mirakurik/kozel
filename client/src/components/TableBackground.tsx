/**
 * Фон карточного стола: деревянный кант + зелёное сукно с вертикальным
 * градиентом («светлее в центре», как у классических Червы/Пики) —
 * спека: docs/UI_STYLE.md §3.
 *
 * Экраны оборачиваются в него и становятся прозрачными: контент ложится
 * на сукно. Safe-area отступы остаются СНАРУЖИ (App.tsx) — кант стола
 * не должен уходить под строку состояния/жест-бар (баг из живого теста).
 */
import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../theme';

interface TableBackgroundProps extends PropsWithChildren {
  /** Дополнительные стили корню (обычно flex: 1). */
  style?: StyleProp<ViewStyle>;
}

export function TableBackground({ children, style }: TableBackgroundProps) {
  return (
    <View style={[styles.frame, style]}>
      {/* Тёмная линия между деревом и сукном (2 px). */}
      <View style={styles.innerLine}>
        <LinearGradient
          colors={[COLORS.feltDark, COLORS.feltMid, COLORS.feltDark]}
          locations={[0, 0.5, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.felt}
        >
          {children}
        </LinearGradient>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
    backgroundColor: COLORS.wood,
    padding: 8,
    borderRadius: 18,
    // Тень канта — стол выглядит объёмным (как на скриншотах XP Hearts).
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  innerLine: {
    flex: 1,
    backgroundColor: COLORS.woodLine,
    borderRadius: 12,
    padding: 2,
  },
  felt: {
    flex: 1,
    borderRadius: 10,
  },
});
