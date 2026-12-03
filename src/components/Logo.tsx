import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  interpolateColor,
  cancelAnimation,
  useReducedMotion,
  Easing,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import { colors, fonts } from '@/theme/theme';
import { copy } from '@/content/copy';

// ワイワイ！ logotype, L2 "pass the phone" (2026-12-03; design/mockups/motion-mockups.html).
// The five glyphs sit on an arc like players around a table. A phone hops seat to seat and
// whoever holds it lights up in a riso ink: the app's own mechanic (スマホ1台をまわす) as the mark.
// Doubles as the boot loader, the way wikirace's loader fills in its route.
// Glyphs come from copy.brand.name so the logo can't drift from the brand string.

const BOX_W = 260;
const BOX_H = 136;
const SEATS: [number, number][] = [
  [24, 110],
  [76, 66],
  [130, 50],
  [184, 66],
  [236, 110],
];
const INK = [colors.blue, colors.yellow, colors.primary, colors.blue, colors.primary];
const CYCLE_MS = 3200;
const HOLD = 0.62; // share of each step the phone rests on a seat

function litAmount(phase: number, i: number) {
  'worklet';
  const d = (phase - i + SEATS.length) % SEATS.length;
  if (d < 0.08) return d / 0.08;
  if (d < HOLD) return 1;
  if (d < HOLD + 0.12) return 1 - (d - HOLD) / 0.12;
  return 0;
}

function Seat({ i, ch, phase, s, still }: { i: number; ch: string; phase: SharedValue<number>; s: number; still: boolean }) {
  const r = (i === SEATS.length - 1 ? 25 : 22) * s;
  const st = useAnimatedStyle(() => {
    const L = still ? 1 : litAmount(phase.value, i);
    return {
      backgroundColor: interpolateColor(L, [0, 1], [colors.bg, INK[i]]),
      borderColor: interpolateColor(L, [0, 1], ['rgba(24,32,61,0.4)', colors.text]),
      transform: [{ scale: 1 + 0.1 * L }],
    };
  });
  const tx = useAnimatedStyle(() => {
    const L = still ? 1 : litAmount(phase.value, i);
    const on = INK[i] === colors.yellow ? colors.text : colors.cream;
    return { color: interpolateColor(L, [0, 1], ['rgba(24,32,61,0.45)', on]) };
  });
  return (
    <Animated.View
      entering={ZoomIn.delay(80 + i * 90).springify().damping(12)}
      style={[
        styles.seat,
        {
          left: SEATS[i][0] * s - r,
          top: SEATS[i][1] * s - r,
          width: r * 2,
          height: r * 2,
          borderRadius: r,
          borderWidth: Math.max(1.5, 2.2 * s),
        },
        st,
      ]}
    >
      <Animated.Text
        style={[{ fontFamily: fonts.display, fontSize: (i === SEATS.length - 1 ? 28 : 22) * s, includeFontPadding: false }, tx]}
      >
        {ch}
      </Animated.Text>
    </Animated.View>
  );
}

export function Logo({ size = 1 }: { size?: number }) {
  const reduce = useReducedMotion();
  const phase = useSharedValue(0);
  const glyphs = Array.from(copy.brand.name).slice(0, SEATS.length);
  useEffect(() => {
    if (reduce) return;
    phase.value = 0;
    phase.value = withRepeat(withTiming(SEATS.length, { duration: CYCLE_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(phase);
  }, [phase, reduce]);

  const s = size;
  const phoneStyle = useAnimatedStyle(() => {
    const raw = reduce ? 2 : phase.value;
    const p = Number.isFinite(raw) ? Math.max(0, raw) : 0;
    const seg = Math.floor(p) % SEATS.length;
    const u = p - Math.floor(p);
    const a = SEATS[seg] ?? SEATS[0];
    const b = SEATS[(seg + 1) % SEATS.length] ?? SEATS[0];
    let w = 0;
    if (u > HOLD) {
      const x = (u - HOLD) / (1 - HOLD);
      w = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    }
    const x = a[0] + (b[0] - a[0]) * w;
    const y = a[1] + (b[1] - a[1]) * w - Math.sin(Math.PI * w) * 16;
    const tilt = ((x - BOX_W / 2) / (BOX_W / 2)) * 22;
    return {
      transform: [{ translateX: x * s - 10 * s }, { translateY: (y - 40) * s - 16 * s }, { rotate: `${tilt}deg` }],
    };
  });

  return (
    <View
      style={{ width: BOX_W * s, height: BOX_H * s }}
      accessible
      accessibilityRole="header"
      accessibilityLabel={copy.brand.name}
    >
      {glyphs.map((ch, i) => (
        <Seat key={i} i={i} ch={ch} phase={phase} s={s} still={!!reduce} />
      ))}
      <Animated.View
        entering={ZoomIn.delay(600).springify()}
        style={[styles.phone, { width: 20 * s, height: 32 * s, borderRadius: 5 * s, padding: 3 * s, paddingBottom: 6 * s }, phoneStyle]}
      >
        <View style={styles.phoneScreen} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  seat: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderStyle: 'solid' },
  phone: {
    position: 'absolute',
    left: 0,
    top: 0,
    backgroundColor: colors.text,
    borderWidth: 2,
    borderColor: colors.cream,
    shadowColor: colors.yellow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 2, height: 2 },
  },
  phoneScreen: { flex: 1, borderRadius: 2, backgroundColor: colors.yellow },
});
