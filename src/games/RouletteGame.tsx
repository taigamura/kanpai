import React, { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, Vibration, Modal } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  cancelAnimation,
  Easing,
  withDelay,
  runOnJS,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { GameFrame } from '@/components/GameFrame';
import { Icon } from '@/components/Icon';
import { T, Button, RuleCard } from '@/components/ui';
import { Stamp } from '@/components/motion';
import { Delayed } from '@/components/reveal';
import { spacing, font, colors } from '@/theme/theme';
import { startTimer, switchTimerFast, stopTimer, playExplosion } from '@/audio/sound';
import { PenaltyReveal } from './PenaltyReveal';
import { copy } from '@/content/copy';

// ロシアンルーレット / 爆弾パス: hold the phone, pass it around. While it ticks the bomb
// inflates and a countdown-timer bed plays (swapping to 倍速 after a few seconds); it "explodes"
// on a random person after a random interval — a big on-screen blast, sound, and vibration.
// Whoever holds it → 罰ゲーム.
// The blast time is random/unknown, so instead of ramping over it we just swap the timer bed to
// its 倍速 (double-speed) version after a fixed amount of ticking.
// 2026-12-03 (A8): the bomb's swell and rattle are timed to the ACTUAL fuse (it used to grow over
// a fixed 15s, so a 5s blast barely moved), and the detonation is a true full-screen moment
// (Modal: flash, spinning riso sunburst, 「ドカーン！」, camera kick) before the 罰ゲーム reveal.
const FAST_AFTER_MS = 5000;

export function RouletteGame() {
  const [state, setState] = useState<'idle' | 'ticking' | 'boom'>('idle');
  const [blast, setBlast] = useState(false); // full-screen detonation overlay
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fast = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Bomb visuals: `grow` inflates it over the whole tick, `pulse` gives a fast heartbeat on top,
  // `shake` rattles it, `flash` is a full-screen blast flash on detonation.
  const grow = useSharedValue(1); // 0→1 over the real fuse
  const pulse = useSharedValue(1);
  const shake = useSharedValue(0); // -1..1 oscillator; amplitude grows with `grow`
  const flash = useSharedValue(0);
  const burst = useSharedValue(0);
  const spin = useSharedValue(0);

  const bombStyle = useAnimatedStyle(() => {
    const k = grow.value;
    return {
      transform: [
        { translateX: shake.value * k * 7 },
        { scale: (1 + k * 1.15) * pulse.value },
        { rotate: `${shake.value * (2 + k * 12)}deg` },
      ],
    };
  });
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const burstStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, burst.value * 3),
    transform: [{ scale: 0.3 + burst.value * 0.9 }, { rotate: `${spin.value}deg` }],
  }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, burst.value * 2),
    transform: [{ scale: 2.2 - burst.value * 1.2 }, { rotate: '-8deg' }],
  }));

  const clearTimers = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (fast.current) {
      clearTimeout(fast.current);
      fast.current = null;
    }
  };

  const stopMotion = () => {
    cancelAnimation(grow);
    cancelAnimation(pulse);
    cancelAnimation(shake);
  };

  const start = () => {
    clearTimers();
    stopMotion();
    setState('ticking');

    // inflate + heartbeat + rattle
    const ms = 4000 + Math.random() * 11000; // 4–15s
    grow.value = 0;
    pulse.value = 1;
    shake.value = 0;
    grow.value = withTiming(1, { duration: ms, easing: Easing.in(Easing.quad) });
    pulse.value = withRepeat(
      withTiming(1.08, { duration: 220, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
    shake.value = withRepeat(
      withSequence(
        withTiming(-1, { duration: 50 }),
        withTiming(1, { duration: 100 }),
        withTiming(0, { duration: 50 })
      ),
      -1
    );

    // countdown timer bed; swap to 倍速 after FAST_AFTER_MS (the blast time itself is random)
    startTimer();
    fast.current = setTimeout(switchTimerFast, FAST_AFTER_MS);

    timer.current = setTimeout(() => {
      clearTimers();
      stopMotion();
      stopTimer();
      playExplosion();
      // strong vibration + haptic burst on detonation
      Vibration.vibrate([0, 90, 60, 260]);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      // full-screen blast: flash, sunburst + word, then hand over to the 罰ゲーム reveal
      setBlast(true);
      flash.value = withSequence(withTiming(1, { duration: 60 }), withTiming(0, { duration: 500, easing: Easing.out(Easing.quad) }));
      burst.value = 0;
      spin.value = 0;
      spin.value = withTiming(40, { duration: 1600, easing: Easing.linear });
      burst.value = withSequence(
        withTiming(1, { duration: 260, easing: Easing.out(Easing.back(1.8)) }),
        withDelay(
          1050,
          withTiming(1.4, { duration: 260 }, (done) => {
            if (done) runOnJS(endBlast)();
          }),
        ),
      );
      setState('boom');
    }, ms);
  };

  const endBlast = () => setBlast(false);

  const cancel = () => {
    clearTimers();
    stopMotion();
    stopTimer();
    setState('idle');
  };

  // Tear down timers, audio, and animations if the player leaves mid-round.
  useEffect(() => {
    return () => {
      clearTimers();
      stopMotion();
      stopTimer();
    };
  }, []);

  return (
    <GameFrame title={copy.roulette.title}>
      {/* Full-screen detonation (a Modal so it covers the header too, not just the scroll body). */}
      <Modal visible={blast} transparent animationType="none" statusBarTranslucent>
        <View style={styles.blastRoot} pointerEvents="none">
          <Animated.View style={[styles.burst, burstStyle]}>
            {RAYS.map((r) => (
              <View
                key={r}
                style={[styles.ray, { backgroundColor: r % 2 ? colors.primary : colors.yellow, transform: [{ rotate: `${r * 15}deg` }] }]}
              />
            ))}
          </Animated.View>
          <Animated.View style={wordStyle}>
            <T display size={56} style={styles.boomWord}>
              {copy.roulette.boom}
            </T>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.flash, flashStyle]} />
        </View>
      </Modal>

      <View style={{ alignItems: 'center', gap: spacing.lg }}>
        {state === 'idle' && (
          <>
            <RuleCard>
              <T dim style={{ textAlign: 'center' }}>
                {copy.roulette.intro}
              </T>
            </RuleCard>
            <Icon name="bomb" size={68} color={colors.text} />
            <Button title={copy.roulette.start} kind="accent" onPress={start} />
          </>
        )}
        {state === 'ticking' && (
          <>
            <View style={styles.bombStage}>
              <Animated.View style={bombStyle}>
                <Icon name="bomb" size={92} color={colors.text} />
              </Animated.View>
            </View>
            <T black size={font.heading} style={{ textAlign: 'center' }}>
              {copy.roulette.ticking}
            </T>
            <Button title={copy.roulette.cancel} kind="ghost" onPress={cancel} />
          </>
        )}
        {state === 'boom' && (
          <>
            {!blast && (
              <>
                <Stamp>
                  <T display size={font.title} style={{ color: colors.danger, textAlign: 'center' }}>
                    {copy.roulette.boom}
                  </T>
                </Stamp>
                <Delayed ms={200}>
                  <PenaltyReveal loserLabel={copy.roulette.loserLabel} />
                </Delayed>
                <Button title={copy.roulette.again} kind="ghost" onPress={start} />
              </>
            )}
          </>
        )}
      </View>
    </GameFrame>
  );
}

const RAYS = Array.from({ length: 24 }, (_, i) => i);

const styles = StyleSheet.create({
  flash: { backgroundColor: colors.cream },
  blastRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(24,32,61,0.35)' },
  burst: { position: 'absolute', width: 900, height: 900, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 70, height: 900, borderRadius: 4 },
  boomWord: {
    color: colors.cream,
    textShadowColor: colors.text,
    textShadowOffset: { width: 4, height: 4 },
    textShadowRadius: 0,
  },
  // Reserve room so the inflating bomb (up to ~2.4×) doesn't shove the layout around.
  bombStage: { height: 240, alignItems: 'center', justifyContent: 'center' },
});
