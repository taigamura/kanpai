import React from 'react';
import { View, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { colors, fonts } from '@/theme/theme';
import { enterPop } from './motion';
import { copy } from '@/content/copy';

// ワイワイ！ logotype (2026-12-03). Wikirace-style bouncing letters: the first ワ sits in a filled riso
// blue badge, the rest hop up and down on staggered baselines in alternating inks, each with the
// misregistered offset shadow, and the ！ leans out bigger. Each glyph pops in on a stagger.
// The letters come from copy.brand.name so the logo can't drift from the brand string.

type Glyph = { ch: string; color: string; shadow: string; dy: number; rot: number; scale: number };

const STYLE: Omit<Glyph, 'ch'>[] = [
  { color: colors.primary, shadow: colors.yellow, dy: -0.16, rot: -6, scale: 1 },
  { color: colors.blue, shadow: colors.yellow, dy: 0.1, rot: 4, scale: 1 },
  { color: colors.primary, shadow: colors.blue, dy: -0.12, rot: -3, scale: 1 },
  { color: colors.yellow, shadow: colors.text, dy: 0.04, rot: 14, scale: 1.3 },
];

export function Logo({ size = 40, animate = true }: { size?: number; animate?: boolean }) {
  const [first, ...rest] = Array.from(copy.brand.name);
  const glyphs: Glyph[] = rest.map((ch, i) => ({ ch, ...STYLE[Math.min(i, STYLE.length - 1)] }));
  const badge = size * 1.28;
  const off = Math.max(2, size * 0.07);
  const enter = (i: number) => (animate ? enterPop(80 + i * 70) : undefined);

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="header"
      accessibilityLabel={copy.brand.name}
    >
      <Animated.View
        entering={enter(0)}
        style={[
          styles.badge,
          {
            width: badge,
            height: badge,
            borderRadius: badge / 2,
            borderWidth: Math.max(2, size * 0.05),
            shadowOffset: { width: off, height: off },
          },
        ]}
      >
        <Animated.Text style={[styles.glyph, { fontSize: size * 0.82, lineHeight: size * 1.05, color: colors.cream }]}>
          {first}
        </Animated.Text>
      </Animated.View>
      {glyphs.map((g, i) => (
        <Animated.Text
          key={i}
          entering={enter(i + 1)}
          style={[
            styles.glyph,
            {
              fontSize: size * g.scale,
              lineHeight: size * g.scale * 1.15,
              color: g.color,
              textShadowColor: g.shadow,
              textShadowOffset: { width: off, height: off },
              marginLeft: i === 0 ? size * 0.06 : -size * 0.04,
              transform: [{ translateY: g.dy * size }, { rotate: `${g.rot}deg` }],
            },
          ]}
        >
          {g.ch}
        </Animated.Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  badge: {
    backgroundColor: colors.blue,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-8deg' }],
    shadowColor: colors.yellow,
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  glyph: { fontFamily: fonts.display, includeFontPadding: false, textShadowRadius: 0 },
});
