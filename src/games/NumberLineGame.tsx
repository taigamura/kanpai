import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withDelay,
  withTiming,
  withSequence,
  Easing,
  LinearTransition,
} from 'react-native-reanimated';
import { GameFrame } from '@/components/GameFrame';
import { T, Button, RuleCard } from '@/components/ui';
import { enterBoom, enterItem, Stamp, PressableScale } from '@/components/motion';
import { HandoffCard, Delayed, Confetti, useLock } from '@/components/reveal';
import { spacing, font, colors, radius } from '@/theme/theme';
import { NUMBERLINE_THEMES } from '@/data/numberLineThemes';
import { computeNumberLineOutcome } from './numberLineScore';
import { useAppState } from '@/state/AppState';
import { PenaltyReveal } from './PenaltyReveal';
import { copy, fmt } from '@/content/copy';

// 意思疎通ゲーム: each player is secretly dealt a number 1–100. A theme sets a scale;
// each player names something matching their number's magnitude. The group then orders everyone
// small→large. On reveal, the player whose guessed position is furthest from their true position
// does 罰ゲーム. A perfectly ordered round = 全員成功 (no penalty). Single-phone, pass-around.

type Phase = 'config' | 'deal' | 'reveal' | 'theme' | 'order' | 'result';

const pickTheme = () => NUMBERLINE_THEMES[Math.floor(Math.random() * NUMBERLINE_THEMES.length)];

// Deal `count` distinct numbers in 1..100.
function dealNumbers(count: number): number[] {
  const pool = Array.from({ length: 100 }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

const FLIP0 = 500;
const FLIP_STEP = 450;

// 隠して次の人へ waits a beat so the 見る tap can't also skip past your own number.
function HideButton({ onPress }: { onPress: () => void }) {
  const locked = useLock(600);
  return <Button title={copy.numberline.dealHide} kind="accent" icon="eye-off" disabled={locked} onPress={onPress} />;
}

function ResultRow({
  i,
  name,
  number,
  err,
  actualPos,
  lose,
  flipAt,
  shakeAt,
}: {
  i: number;
  name: string;
  number: number;
  err: number;
  actualPos: number;
  lose: boolean;
  flipAt: number;
  shakeAt: number;
}) {
  const flip = useSharedValue(0);
  const shake = useSharedValue(0);
  const [hot, setHot] = useState(false);
  useEffect(() => {
    flip.value = withDelay(flipAt, withTiming(1, { duration: 380, easing: Easing.out(Easing.back(1.6)) }));
    const t1 = setTimeout(() => void Haptics.selectionAsync(), flipAt + 200);
    let t2: ReturnType<typeof setTimeout> | undefined;
    if (lose) {
      t2 = setTimeout(() => {
        setHot(true);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }, shakeAt);
      shake.value = withDelay(
        shakeAt,
        withSequence(
          withTiming(-7, { duration: 60 }),
          withTiming(7, { duration: 60 }),
          withTiming(-5, { duration: 60 }),
          withTiming(4, { duration: 60 }),
          withTiming(0, { duration: 60 }),
        ),
      );
    }
    return () => {
      clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, [flip, shake, flipAt, shakeAt, lose]);
  const numStyle = useAnimatedStyle(() => ({
    opacity: flip.value > 0.05 ? 1 : 0,
    transform: [{ perspective: 400 }, { rotateX: `${(1 - flip.value) * 90}deg` }],
  }));
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const fg = hot ? colors.cream : colors.text;
  return (
    <Animated.View entering={enterItem(i)}>
    <Animated.View style={[styles.resultRow, hot && styles.resultRowLose, rowStyle]}>
      <T dim size={font.small} style={hot ? { color: colors.cream } : undefined}>
        {i + 1}
      </T>
      <T bold style={{ flex: 1, color: fg }} numberOfLines={1}>
        {name}
      </T>
      <Animated.View style={numStyle}>
        <T display size={font.heading} style={{ color: hot ? colors.cream : colors.accent }}>
          {number}
        </T>
      </Animated.View>
      <Animated.View style={[styles.errBox, numStyle]}>
        <T bold size={11} style={{ color: hot ? colors.cream : err ? colors.danger : colors.success, textAlign: 'right' }}>
          {err ? fmt(copy.numberline.errBadge, { n: err, pos: actualPos + 1 }) : copy.numberline.okBadge}
        </T>
      </Animated.View>
    </Animated.View>
    </Animated.View>
  );
}

export function NumberLineGame() {
  const { roster } = useAppState();

  const [phase, setPhase] = useState<Phase>('config');
  const [numbers, setNumbers] = useState<Record<string, number>>({});
  const [theme, setTheme] = useState(pickTheme);
  const [dealIdx, setDealIdx] = useState(0);
  const [ordered, setOrdered] = useState<string[]>([]); // group's small→large guess

  const dealee = roster[dealIdx] ?? roster[0];

  const startRound = () => {
    const nums = dealNumbers(roster.length);
    setNumbers(Object.fromEntries(roster.map((n, i) => [n, nums[i]])));
    setTheme(pickTheme());
    setDealIdx(0);
    setOrdered([]);
    setPhase('deal');
  };

  const afterReveal = () => {
    if (dealIdx + 1 < roster.length) {
      setDealIdx((i) => i + 1);
      setPhase('deal');
    } else {
      setPhase('theme');
    }
  };

  const place = (name: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setOrdered((prev) => [...prev, name]);
  };
  const undo = () => setOrdered((prev) => prev.slice(0, -1));

  const remaining = roster.filter((n) => !ordered.includes(n));

  // Actual ascending order + the most-misplaced player (loser). Perfect = every position matches.
  const outcome = useMemo(
    () => computeNumberLineOutcome(roster, numbers, ordered),
    [roster, numbers, ordered],
  );
  const flipsDone = FLIP0 + outcome.rows.length * FLIP_STEP + 300;

  return (
    <GameFrame title={copy.numberline.title}>
      {phase === 'config' && (
        <View style={styles.center}>
          <RuleCard>
            <T dim style={styles.help}>
              {copy.numberline.intro}
            </T>
          </RuleCard>
          <T dim size={font.small} style={{ textAlign: 'center' }}>
            {copy.anketo.participantsPrefix}
            {roster.join('・')}
          </T>
          <Button title={copy.numberline.start} kind="accent" onPress={startRound} />
        </View>
      )}

      {phase === 'deal' && (
        <HandoffCard
          hint={copy.numberline.handoffHint}
          name={dealee}
          suffix={copy.numberline.san}
          button={copy.numberline.dealReveal}
          onStart={() => setPhase('reveal')}
        >
          <T dim size={font.small} style={styles.help}>
            {copy.numberline.dealSecret}
          </T>
        </HandoffCard>
      )}

      {phase === 'reveal' && (
        <View style={styles.center}>
          <T dim size={font.small}>
            {fmt(copy.numberline.yourNumberName, { name: dealee })}
          </T>
          <Stamp delay={150}>
            <T display size={72} style={{ color: colors.accent }}>
              {numbers[dealee]}
            </T>
          </Stamp>
          <HideButton onPress={afterReveal} />
        </View>
      )}

      {phase === 'theme' && (
        <View style={styles.center}>
          <T dim size={font.small}>
            {copy.numberline.themeLabel}
          </T>
          <T display size={font.title} style={styles.q}>
            {theme.theme}
          </T>
          <RuleCard label={copy.numberline.scaleTab}>
            <View style={{ gap: spacing.xs }}>
              <T style={{ textAlign: 'center' }}>{fmt(copy.numberline.scaleLow, { low: theme.low })}</T>
              <T style={{ textAlign: 'center' }}>{fmt(copy.numberline.scaleHigh, { high: theme.high })}</T>
            </View>
          </RuleCard>
          <Button title={copy.numberline.toOrder} kind="accent" onPress={() => setPhase('order')} />
        </View>
      )}

      {phase === 'order' && (
        <View style={styles.orderWrap}>
          <T dim size={font.small} style={{ textAlign: 'center' }}>
            {theme.theme}｜{fmt(copy.numberline.scaleLow, { low: theme.low })} … {fmt(copy.numberline.scaleHigh, { high: theme.high })}
          </T>
          <T style={{ textAlign: 'center' }}>{copy.numberline.orderIntro}</T>

          {/* Built order so far (small → large) */}
          <View style={styles.orderList}>
            {ordered.map((name, i) => (
              <Animated.View key={name} entering={enterItem(0)} layout={LinearTransition} style={styles.orderRow}>
                <T dim size={font.small}>
                  {i + 1}
                </T>
                <T bold>{name}</T>
              </Animated.View>
            ))}
          </View>

          {remaining.length > 0 ? (
            <>
              <T dim size={font.small} style={{ textAlign: 'center' }}>
                {fmt(copy.numberline.orderTapPrompt, { i: ordered.length + 1, total: roster.length })}
              </T>
              <View style={styles.options}>
                {remaining.map((name) => (
                  <Animated.View key={name} layout={LinearTransition}>
                    <PressableScale scaleTo={0.97} style={styles.option} onPress={() => place(name)}>
                      <T bold>{name}</T>
                    </PressableScale>
                  </Animated.View>
                ))}
              </View>
            </>
          ) : (
            <Button title={copy.numberline.orderReveal} kind="accent" onPress={() => setPhase('result')} />
          )}

          {ordered.length > 0 && (
            <Button title={copy.numberline.orderUndo} kind="ghost" onPress={undo} />
          )}
        </View>
      )}

      {phase === 'result' && (
        <View style={styles.center}>
          <T dim size={font.small}>
            {copy.numberline.resultTitle}
          </T>
          <T dim size={font.small} style={{ textAlign: 'center' }}>
            {theme.theme}
          </T>
          {/* A10: rows in the group's guessed order; each number flips up one by one, then the
              most-misplaced row(s) shake and the true order is shown, then the verdict. */}
          <View style={styles.board}>
            {outcome.rows.map((r, i) => (
              <ResultRow
                key={r.name}
                i={i}
                name={r.name}
                number={r.number}
                err={r.err}
                actualPos={r.actualPos}
                lose={outcome.losers.includes(r.name)}
                flipAt={FLIP0 + i * FLIP_STEP}
                shakeAt={flipsDone}
              />
            ))}
          </View>

          <Delayed ms={flipsDone + 500}>
            <Animated.View entering={enterItem(0)} style={styles.truth}>
              <T dim size={font.small} style={{ textAlign: 'center' }}>
                {copy.numberline.actualPos}
              </T>
              <T bold style={{ textAlign: 'center', lineHeight: 24 }}>
                {outcome.actual.map((n) => `${n}(${numbers[n]})`).join(' < ')}
              </T>
            </Animated.View>
          </Delayed>

          <Delayed ms={flipsDone + 1100}>
            {outcome.perfect ? (
              <Animated.View entering={enterBoom()} style={{ alignItems: 'center', gap: spacing.md }}>
                <T display size={font.heading} style={{ color: colors.success, textAlign: 'center' }}>
                  {copy.numberline.perfect}
                </T>
                <Confetti />
              </Animated.View>
            ) : (
              <PenaltyReveal
                losers={outcome.losers}
                loserLabel={fmt(copy.numberline.loserLabel, { name: outcome.losers.join('・') })}
              />
            )}
          </Delayed>

          <Delayed ms={flipsDone + 1400}>
            <Button title={copy.numberline.again} kind="accent" onPress={startRound} />
            <Button title={copy.numberline.backToStart} kind="ghost" onPress={() => setPhase('config')} />
          </Delayed>
        </View>
      )}
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', gap: spacing.md },
  errBox: { width: 56, alignItems: 'flex-end' },
  truth: {
    alignSelf: 'stretch',
    gap: 4,
    backgroundColor: colors.bgElevated,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  q: { textAlign: 'center' },
  help: { textAlign: 'center', lineHeight: 22 },
  orderWrap: { flex: 1, gap: spacing.md },
  orderList: { gap: spacing.xs, width: '100%' },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  options: { gap: spacing.sm, width: '100%' },
  option: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  board: { width: '100%', gap: spacing.sm, marginVertical: spacing.sm },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  resultRowLose: { backgroundColor: colors.danger, borderColor: colors.danger },
});
