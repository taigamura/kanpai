import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { colors, fonts } from '@/theme/theme';
import { ChatterGround } from './Screen';
import { Logo } from './Logo';
import { copy } from '@/content/copy';

// Boot screen: the REAL home ground (ChatterGround) with the ワイワイ！ logotype (Logo.tsx) popping in letter by
// letter, then the tagline fading up. Because the ground is the same one home renders, boot resolves
// into home in place with no background cut.
//
// `showLogo` is false only during the very first frames before the app fonts finish loading, so
// the logotype never renders in a fallback system face that doesn't match the app.
export function LoadingScreen({ showLogo = true }: { showLogo?: boolean }) {
  const sub = useSharedValue(0);
  useEffect(() => {
    if (!showLogo) return;
    sub.value = withDelay(350, withTiming(1, { duration: 500 }));
  }, [showLogo, sub]);

  const subStyle = useAnimatedStyle(() => ({
    opacity: sub.value,
    transform: [{ translateY: (1 - sub.value) * 8 }],
  }));

  return (
    <View style={styles.root}>
      <ChatterGround />
      {showLogo && (
        <View style={styles.center} pointerEvents="none">
          <Logo size={1.2} />
          <Animated.Text style={[styles.sub, subStyle]}>{copy.brand.tagline}</Animated.Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  sub: { fontFamily: fonts.body, fontSize: 11, letterSpacing: 2, color: colors.textDim },
});
