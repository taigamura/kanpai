import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSequence,
  withSpring,
  withRepeat,
  cancelAnimation,
  Easing,
  type SharedValue,
} from 'react-native-reanimated';
import { colors, spacing, radius, font } from '@/theme/theme';
import { T, Button, TitleText } from './ui';

// Shared "moment" components (2026-12-03 motion pass, design/mockups/motion-mockups.html):
//   • Confetti      — riso-ink confetti burst (A5).
//   • LoserBanner   — the 罰ゲーム reveal: navy cut, white flash, names slam in, pink underline
//                     sweep, 「罰ゲーム！」 tag (A5). Modeled on wikirace's GoalReveal.
//   • HandoffCard   — "pass the phone to X" cover between secret turns (A4), with an input lock
//                     so a double-tap from the previous player can't start the next turn.
//   • useLock       — the same input lock for any screen that follows a tap.

const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);
const INKS = [colors.blue, colors.yellow, colors.primary, colors.cream];

// ── Confetti ───────────────────────────────────────────────────────────────────
function Piece({ p, t }: { p: PieceSpec; t: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const k = Math.max(0, Math.min(1, (t.value - p.delay) / (1 - p.delay)));
    return {
      opacity: k > 0 && k < 0.98 ? 1 : 0,
      transform: [
        { translateX: p.drift * k },
        { translateY: k * p.fall },
        { rotate: `${p.spin * k}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        { position: 'absolute', top: -16, left: `${p.x}%`, width: p.w, height: p.w * 1.4, backgroundColor: p.color },
        style,
      ]}
    />
  );
}
type PieceSpec = { x: number; drift: number; delay: number; spin: number; w: number; color: string; fall: number };

export function Confetti({ delay = 0, count = 44, height = 520 }: { delay?: number; count?: number; height?: number }) {
  const t = useSharedValue(0);
  const pieces = useMemo<PieceSpec[]>(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: Math.random() * 100,
        drift: (Math.random() - 0.5) * 140,
        delay: Math.random() * 0.35,
        spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540),
        w: 6 + Math.random() * 6,
        color: INKS[i % INKS.length],
        fall: height * (0.8 + Math.random() * 0.4),
      })),
    [count, height],
  );
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: 2600, easing: Easing.linear }));
  }, [t, delay]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Piece key={i} p={p} t={t} />
      ))}
    </View>
  );
}

// ── LoserBanner ────────────────────────────────────────────────────────────────
// `names` = computed losers (shown big, one per line). With no names (verbal games where the
// group decides), `label` is shown instead.
export function LoserBanner({ names, label, tag }: { names?: string[]; label: string; tag: string }) {
  const flash = useSharedValue(0);
  const slam = useSharedValue(0);
  const line = useSharedValue(0);
  const tagV = useSharedValue(0);
  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    flash.value = withDelay(200, withSequence(withTiming(0.9, { duration: 70 }), withTiming(0, { duration: 420 })));
    slam.value = withDelay(260, withTiming(1, { duration: 420, easing: EASE }));
    line.value = withDelay(620, withTiming(1, { duration: 420, easing: EASE }));
    tagV.value = withDelay(680, withSpring(1, { damping: 11, stiffness: 220 }));
  }, [flash, slam, line, tagV]);

  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const slamStyle = useAnimatedStyle(() => ({
    opacity: 0.25 + slam.value * 0.75,
    transform: [{ scale: 1.55 - slam.value * 0.55 }],
  }));
  const lineStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: line.value }] }));
  const tagStyle = useAnimatedStyle(() => ({
    opacity: tagV.value,
    transform: [{ translateY: (1 - tagV.value) * 16 }, { rotate: `${(1 - tagV.value) * -6}deg` }],
  }));

  const list = names?.filter(Boolean) ?? [];
  const nameSize = list.length <= 1 ? 44 : list.length <= 2 ? 34 : list.length <= 4 ? 26 : 20;

  return (
    <View style={styles.banner}>
      <Animated.View style={[styles.tag, tagStyle]}>
        <T display size={18} style={{ color: colors.cream }}>
          {tag}
        </T>
      </Animated.View>
      <Animated.View style={[styles.nameBlock, slamStyle]}>
        {list.length ? (
          list.map((n) => (
            <T key={n} display size={nameSize} numberOfLines={1} style={styles.name}>
              {n}
            </T>
          ))
        ) : (
          <TitleText size={26} minSize={15} style={{ color: colors.cream }}>
            {label}
          </TitleText>
        )}
        <Animated.View style={[styles.underline, lineStyle]} />
      </Animated.View>
      {list.length > 0 && (
        <T bold size={font.small} style={{ color: colors.cream, opacity: 0.8, textAlign: 'center' }}>
          {label}
        </T>
      )}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, flashStyle]} />
      <Confetti delay={1100} />
    </View>
  );
}

// ── Input lock ─────────────────────────────────────────────────────────────────
// True for `ms` after mount (or after `key` changes). Screens that appear right after a tap use it
// so the same finger can't fire the next screen's button.
export function useLock(ms = 650, key?: unknown) {
  const [locked, setLocked] = useState(true);
  useEffect(() => {
    setLocked(true);
    const id = setTimeout(() => setLocked(false), ms);
    return () => clearTimeout(id);
  }, [ms, key]);
  return locked;
}

// ── HandoffCard ────────────────────────────────────────────────────────────────
export function HandoffCard({
  hint,
  name,
  suffix,
  button,
  onStart,
  children,
  icon,
  style,
}: {
  // Replaces the spinning phone (open-turn games where the phone stays on the table).
  icon?: React.ReactNode;
  hint: string;
  name: string;
  suffix?: string;
  button: string;
  onStart: () => void;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const slide = useSharedValue(0);
  const spin = useSharedValue(0);
  const breathe = useSharedValue(1);
  const locked = useLock(700, name);
  const fired = useRef(false);
  useEffect(() => {
    fired.current = false;
    slide.value = 0;
    spin.value = 0;
    slide.value = withSpring(1, { damping: 14, stiffness: 160 });
    spin.value = withDelay(250, withTiming(1, { duration: 700, easing: Easing.bezier(0.5, 0, 0.3, 1.4) }));
    breathe.value = withDelay(
      900,
      withRepeat(withTiming(1.05, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
    return () => cancelAnimation(breathe);
  }, [name, slide, spin, breathe]);
  const cardStyle = useAnimatedStyle(() => ({
    opacity: slide.value,
    transform: [{ translateX: (1 - slide.value) * 260 }, { rotate: `${(1 - slide.value) * 10}deg` }],
  }));
  const phoneStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${(spin.value - 1) * 180}deg` }, { scale: 0.6 + spin.value * 0.4 }],
  }));
  const btnStyle = useAnimatedStyle(() => ({ transform: [{ scale: breathe.value }] }));
  return (
    <Animated.View style={[styles.hand, cardStyle, style]}>
      {icon ? (
        <Animated.View style={phoneStyle}>{icon}</Animated.View>
      ) : (
        <Animated.View style={[styles.phone, phoneStyle]}>
          <View style={styles.phoneScreen} />
        </Animated.View>
      )}
      <T bold size={font.small} dim style={{ textAlign: 'center' }}>
        {hint}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', flexWrap: 'wrap' }}>
        <T display size={30} style={{ color: colors.blue, textAlign: 'center' }}>
          {name}
        </T>
        {suffix ? (
          <T bold size={font.body} style={{ marginLeft: 4 }}>
            {suffix}
          </T>
        ) : null}
      </View>
      {children}
      <Animated.View style={[{ alignSelf: 'stretch' }, btnStyle]}>
        <Button
          title={button}
          disabled={locked}
          style={{ opacity: locked ? 0.5 : 1 }}
          onPress={() => {
            if (locked || fired.current) return;
            fired.current = true;
            onStart();
          }}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    alignSelf: 'stretch',
    backgroundColor: colors.text,
    borderRadius: radius.md + 4,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.md + 4,
    overflow: 'hidden',
  },
  tag: {
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.cream,
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  nameBlock: { alignSelf: 'stretch', alignItems: 'center', gap: 2, paddingBottom: 8 },
  name: { color: colors.yellow, textAlign: 'center' },
  underline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.primary,
    transformOrigin: 'left',
  },
  flash: { backgroundColor: colors.cream },
  hand: {
    alignSelf: 'stretch',
    backgroundColor: colors.card,
    borderWidth: 2.5,
    borderColor: colors.text,
    borderRadius: radius.md + 4,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.md,
    shadowColor: colors.yellow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 5, height: 5 },
  },
  phone: {
    width: 40,
    height: 66,
    borderRadius: 9,
    backgroundColor: colors.text,
    padding: 5,
    paddingBottom: 11,
  },
  phoneScreen: { flex: 1, borderRadius: 3, backgroundColor: colors.blue },
  turn: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    maxWidth: '100%',
    backgroundColor: colors.blue,
    borderWidth: 2.5,
    borderColor: colors.text,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    shadowColor: colors.yellow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 3, height: 3 },
  },
});


// ── TurnChip ───────────────────────────────────────────────────────────────────
// 「◯◯さんの番」 for open-turn games where the phone stays in the middle of the table
// (ハイ&ロー, キングカード): nobody passes it, the screen just says whose go it is.
export function TurnChip({ name, suffix }: { name: string; suffix: string }) {
  const pop = useSharedValue(0);
  useEffect(() => {
    pop.value = 0;
    pop.value = withSpring(1, { damping: 10, stiffness: 240 });
  }, [name, pop]);
  const st = useAnimatedStyle(() => ({
    opacity: Math.min(1, pop.value * 1.5),
    transform: [{ scale: 0.7 + pop.value * 0.3 }, { rotate: `${(1 - pop.value) * -5}deg` }],
  }));
  return (
    <Animated.View style={[styles.turn, st]}>
      <T display size={22} style={{ color: colors.cream }} numberOfLines={1}>
        {name}
      </T>
      <T bold size={font.small} style={{ color: colors.cream }}>
        {suffix}
      </T>
    </Animated.View>
  );
}

// ── Delayed ────────────────────────────────────────────────────────────────────
// Mounts children after `ms`, so a verdict (and its entering animation) waits for the build-up
// above it (result rows, flips, count-ups) instead of landing on top of it.
export function Delayed({ ms, children }: { ms: number; children: React.ReactNode }) {
  const [on, setOn] = useState(ms <= 0);
  useEffect(() => {
    if (ms <= 0) return;
    const id = setTimeout(() => setOn(true), ms);
    return () => clearTimeout(id);
  }, [ms]);
  return on ? <>{children}</> : null;
}
