import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withDelay,
  withSpring,
  withTiming,
  withSequence,
  cancelAnimation,
  useReducedMotion,
  Easing,
  type SharedValue,
} from 'react-native-reanimated';
import { colors, fonts } from '@/theme/theme';
import { copy } from '@/content/copy';

// ワイワイ！ logotype, #06 "Dice" (2026-12-05; design/mockups/identity-20.html). Each glyph is a die:
// they tumble in one after another on boot, then every few seconds one die re-rolls (hop + spin)
// so the home title stays alive. Same mark as the app icon (a single ワ die) and the splash.
// Built on shared values, not Keyframe `entering` (web leaves Keyframe elements stuck).
// Glyphs come from copy.brand.name so the logo can't drift from the brand string.

const DIE = 44;
const GAP = 7;
const FACES: { bg: string; fg: string }[] = [
  { bg: colors.card, fg: colors.text },
  { bg: colors.yellow, fg: colors.text },
  { bg: colors.blue, fg: colors.cream },
  { bg: colors.card, fg: colors.text },
  { bg: colors.primary, fg: colors.cream },
];
const STAGGER = 110;
const IDLE_MS = 2600; // one die re-rolls this often

function Die({ i, ch, s, enter, roll }: { i: number; ch: string; s: number; enter: SharedValue<number>; roll: SharedValue<number> }) {
  const face = FACES[i % FACES.length];
  const st = useAnimatedStyle(() => {
    const e = enter.value; // 0 → 1 (spring may overshoot)
    const r = roll.value; // 0 → 1 per re-roll
    const hop = Math.sin(Math.PI * Math.min(1, Math.max(0, r))) * -16 * s;
    return {
      opacity: Math.min(1, Math.max(0, e * 3)),
      transform: [
        { translateY: (1 - e) * -70 * s + hop },
        { rotate: `${(1 - e) * -260 + r * 360}deg` },
      ],
    };
  });
  const size = DIE * s;
  return (
    <Animated.View
      style={[
        styles.die,
        {
          width: size,
          height: size,
          borderRadius: 10 * s,
          borderWidth: Math.max(1.5, 2.5 * s),
          backgroundColor: face.bg,
          shadowOffset: { width: 3 * s, height: 3 * s },
        },
        st,
      ]}
    >
      <Animated.Text
        style={{ fontFamily: fonts.display, fontSize: 24 * s, color: face.fg, includeFontPadding: false }}
      >
        {ch}
      </Animated.Text>
    </Animated.View>
  );
}

export function Logo({ size = 1 }: { size?: number }) {
  const reduce = useReducedMotion();
  const glyphs = Array.from(copy.brand.name).slice(0, FACES.length);
  // Fixed hook count: one enter + one roll value per die (the brand name is 5 glyphs).
  const e0 = useSharedValue(0), e1 = useSharedValue(0), e2 = useSharedValue(0), e3 = useSharedValue(0), e4 = useSharedValue(0);
  const r0 = useSharedValue(0), r1 = useSharedValue(0), r2 = useSharedValue(0), r3 = useSharedValue(0), r4 = useSharedValue(0);
  const enters = [e0, e1, e2, e3, e4];
  const rolls = [r0, r1, r2, r3, r4];

  useEffect(() => {
    if (reduce) {
      enters.forEach((v) => (v.value = 1));
      return;
    }
    enters.forEach((v, i) => {
      v.value = 0;
      v.value = withDelay(80 + i * STAGGER, withSpring(1, { damping: 11, stiffness: 170 }));
    });
    // Idle: re-roll one die at a time, left to right, after the entrance settles.
    let k = 0;
    const id = setInterval(() => {
      const v = rolls[k % rolls.length];
      v.value = 0;
      v.value = withSequence(
        withTiming(1, { duration: 520, easing: Easing.bezier(0.3, 0.9, 0.4, 1) }),
        withTiming(0, { duration: 0 }),
      );
      k += 1;
    }, IDLE_MS);
    return () => {
      clearInterval(id);
      [...enters, ...rolls].forEach((v) => cancelAnimation(v));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  return (
    <View
      style={[styles.row, { gap: GAP * size, paddingTop: 18 * size }]}
      accessible
      accessibilityRole="header"
      accessibilityLabel={copy.brand.name}
    >
      {glyphs.map((ch, i) => (
        <Die key={i} i={i} ch={ch} s={size} enter={enters[i]} roll={rolls[i]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  die: {
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: colors.text,
    shadowColor: colors.text,
    shadowOpacity: 1,
    shadowRadius: 0,
  },
});
