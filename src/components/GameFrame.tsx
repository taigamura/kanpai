import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withDelay, Easing, runOnJS } from 'react-native-reanimated';
import { takeLaunch, type Launch } from '@/navigation/launch';
import { spacing, font } from '@/theme/theme';
import { T } from './ui';
import { Screen } from './Screen';
import { useNav } from '@/navigation/Nav';
import { copy } from '@/content/copy';
import { recordGameSession, resetReveal } from '@/review/review';

// Shared frame for every game screen: glow ground, a back button, a display-face title.
export function GameFrame({ title, children }: { title: string; children: React.ReactNode }) {
  const nav = useNav();
  const openedAt = useRef(Date.now());
  useEffect(() => resetReveal(), []);
  // A3: grow the tapped tile's color from its rect to full screen, then fade it away.
  const [launch] = useState<Launch | null>(takeLaunch);
  const [zoomDone, setZoomDone] = useState(!launch);
  const rootRef = useRef<View>(null);
  const { width: W, height: H } = useWindowDimensions();
  const k = useSharedValue(0);
  const fade = useSharedValue(1);
  const origin = useSharedValue({ x: 0, y: 0 });
  useEffect(() => {
    if (!launch) return;
    // Convert the tile's window rect into this screen's coordinates (web runs inside a frame).
    rootRef.current?.measureInWindow?.((ox, oy) => {
      origin.value = { x: launch.x - (ox || 0), y: launch.y - (oy || 0) };
      k.value = withTiming(1, { duration: 420, easing: Easing.bezier(0.7, 0, 0.2, 1) });
      fade.value = withDelay(
        430,
        withTiming(0, { duration: 260 }, (done) => {
          if (done) runOnJS(setZoomDone)(true);
        }),
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const zoomStyle = useAnimatedStyle(() => {
    if (!launch) return {};
    const t = k.value;
    return {
      left: origin.value.x * (1 - t),
      top: origin.value.y * (1 - t),
      width: launch.w + (W - launch.w) * t,
      height: launch.h + (H - launch.h) * t,
      borderRadius: 16 * (1 - t),
      opacity: fade.value,
    };
  });
  // Keep the game hidden until the zoom has covered the screen, then reveal it under the fade.
  const contentStyle = useAnimatedStyle(() => ({ opacity: launch ? (k.value >= 0.98 ? 1 : 0) : 1 }));
  const leave = () => {
    void recordGameSession(Date.now() - openedAt.current);
    nav.home();
  };
  return (
    <Screen edges={['top', 'bottom']}>
      <View ref={rootRef} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Animated.View style={[styles.fill, contentStyle]}>
      <View style={styles.header}>
        <Pressable onPress={leave} hitSlop={12}>
          <T size={font.body} bold>
            {copy.common.back}
          </T>
        </Pressable>
        <T size={font.heading} display>
          {title}
        </T>
        <View style={{ width: 48 }} />
      </View>
      {/* Scrollable body: result screens (8 seats, scoreboard + loser chips + buttons) can be taller
          than a small iPhone. Top-anchored (2026-12-03): vertically centering made every phase change
          jump the whole layout ~200px when content grew. */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      </Animated.View>
      {launch && !zoomDone && (
        <Animated.View
          pointerEvents="none"
          style={[styles.zoom, { backgroundColor: launch.color }, zoomStyle]}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  scroll: { flex: 1 },
  fill: { flex: 1 },
  body: { flexGrow: 1, padding: spacing.lg, paddingTop: spacing.lg + spacing.md, justifyContent: 'flex-start' },
  zoom: { position: 'absolute', borderWidth: 2, borderColor: 'rgba(24,32,61,0.9)' },
});
