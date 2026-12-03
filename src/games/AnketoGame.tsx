import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useSharedValue, useAnimatedStyle, withDelay, withTiming, Easing } from 'react-native-reanimated';
import { GameFrame } from '@/components/GameFrame';
import { T, Button, RuleCard } from '@/components/ui';
import { PressableScale, enterItem, enterPop, Stamp } from '@/components/motion';
import { HandoffCard, Delayed, useLock } from '@/components/reveal';
import { spacing, font, colors, radius } from '@/theme/theme';
import { ANKETO_QUESTIONS } from '@/data/anketoQuestions';
import { useAppState } from '@/state/AppState';
import { PenaltyReveal } from './PenaltyReveal';
import { copy, fmt } from '@/content/copy';

// 匿名アンケート（押したの誰だ風）: pass the phone around; each player secretly votes for
// one person; the tally is revealed at the end. Top-voted → 罰ゲーム.
//
// Secrecy is enforced by a hand-off cover screen between voters: the ballot only appears
// after the named voter taps to reveal it, and the vote advances to the next cover screen so
// the previous vote is never visible to the next person.
// 2026-12-03: a vote is select + confirm (not a single tap), and both the cover and the ballot
// ignore taps for a moment after appearing, so a double-tap can't cast a vote nobody saw.
// Results count up lowest-first with a drumroll pause before the top vote (A9).

type Phase = 'intro' | 'handoff' | 'ballot' | 'reveal';

const pickQuestion = () =>
  ANKETO_QUESTIONS[Math.floor(Math.random() * ANKETO_QUESTIONS.length)];

export function AnketoGame() {
  const { roster } = useAppState();
  const [question, setQuestion] = useState(pickQuestion);
  const [phase, setPhase] = useState<Phase>('intro');
  const [voterIndex, setVoterIndex] = useState(0);
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [pick, setPick] = useState<string | null>(null);

  const voter = roster[voterIndex];

  const tally = useMemo(() => {
    // Everyone appears in the results, including 0 票 players; sort is stable so ties keep roster order.
    const entries = roster
      .map((name): [string, number] => [name, votes[name] ?? 0])
      .sort((a, b) => b[1] - a[1]);
    const top = entries.length ? entries[0][1] : 0;
    const winners = entries.filter(([, n]) => n === top && top > 0).map(([name]) => name);
    return { entries, winners, top };
  }, [roster, votes]);

  // Reveal lowest-first so the top vote lands last, after a drumroll pause.
  const revealOrder = useMemo(() => [...tally.entries].reverse(), [tally]);
  const firstWin = revealOrder.findIndex(([name]) => tally.winners.includes(name));
  const rowDelay = (i: number) => 400 + i * 380 + (firstWin >= 0 && i >= firstWin ? 900 : 0);
  const revealMs = rowDelay(revealOrder.length - 1) + 1100;

  const start = () => {
    setVotes({});
    setPick(null);
    setVoterIndex(0);
    setPhase('handoff');
  };

  const castVote = (name: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setPick(null);
    setVotes((prev) => ({ ...prev, [name]: (prev[name] ?? 0) + 1 }));
    if (voterIndex + 1 >= roster.length) {
      setPhase('reveal');
    } else {
      setVoterIndex((i) => i + 1);
      setPhase('handoff');
    }
  };

  const nextRound = () => {
    setQuestion(pickQuestion());
    setPhase('intro');
  };

  return (
    <GameFrame title={copy.anketo.title}>
      {phase === 'intro' && (
        <View style={styles.center}>
          <T size={font.heading} black style={styles.q}>
            {question}
          </T>
          <RuleCard>
            <T dim style={styles.help}>
              {copy.anketo.intro}
            </T>
          </RuleCard>
          <T dim size={font.small}>
            {copy.anketo.participantsPrefix}{roster.length ? roster.join('・') : copy.anketo.unset}
          </T>
          <Button title={copy.anketo.startVote} kind="accent" onPress={start} />
          <Button title={copy.anketo.otherQuestion} kind="ghost" onPress={nextRound} />
        </View>
      )}

      {phase === 'handoff' && (
        <HandoffCard
          hint={copy.anketo.handoffHint}
          name={voter}
          suffix={copy.anketo.san}
          button={copy.anketo.handoffConfirm}
          onStart={() => setPhase('ballot')}
        >
          <T dim size={font.small} style={styles.help}>
            {copy.anketo.handoffNoteShort}
          </T>
        </HandoffCard>
      )}

      {phase === 'ballot' && (
        <Ballot
          key={voter}
          label={fmt(copy.anketo.ballotLabel, { name: voter, i: voterIndex + 1, total: roster.length })}
          question={question}
          roster={roster}
          pick={pick}
          onPick={setPick}
          onVote={castVote}
        />
      )}

      {phase === 'reveal' && (
        <View style={styles.center}>
          <T dim size={font.small}>
            {copy.anketo.resultLabel}
          </T>
          <T size={font.heading} black style={styles.q}>
            {question}
          </T>
          <View style={styles.results}>
            {revealOrder.map(([name, n], i) => (
              <TallyRow
                key={name}
                name={name}
                n={n}
                max={Math.max(1, tally.top)}
                win={tally.winners.includes(name)}
                delay={rowDelay(i)}
              />
            ))}
          </View>
          <Delayed ms={revealMs}>
            <Stamp style={styles.crown}>
              <T display size={16}>
                {copy.anketo.topBadge}
              </T>
            </Stamp>
          </Delayed>
          <Delayed ms={revealMs + 700}>
            <PenaltyReveal
              losers={tally.winners}
              loserLabel={fmt(copy.anketo.loserLabel, { names: tally.winners.join('・') })}
            />
          </Delayed>
          <Delayed ms={revealMs + 900}>
            <Button title={copy.anketo.nextQuestion} kind="ghost" onPress={nextRound} />
          </Delayed>
        </View>
      )}
    </GameFrame>
  );
}

function Ballot({
  label,
  question,
  roster,
  pick,
  onPick,
  onVote,
}: {
  label: string;
  question: string;
  roster: string[];
  pick: string | null;
  onPick: (n: string) => void;
  onVote: (n: string) => void;
}) {
  const locked = useLock(500);
  return (
    <View style={styles.ballot}>
      <T dim size={font.small} style={styles.help}>
        {label}
      </T>
      <Animated.View entering={enterPop()}>
        <T size={font.heading} black style={styles.q}>
          {question}
        </T>
      </Animated.View>
      <View style={styles.options}>
        {roster.map((name, i) => {
          const on = pick === name;
          return (
            <Animated.View key={name} entering={enterItem(i)}>
              <PressableScale
                scaleTo={0.97}
                style={[styles.option, on && styles.optionOn]}
                onPress={() => {
                  if (locked) return;
                  void Haptics.selectionAsync();
                  onPick(name);
                }}
              >
                <T bold style={{ color: on ? colors.cream : colors.text, textAlign: 'center' }}>
                  {name}
                </T>
              </PressableScale>
            </Animated.View>
          );
        })}
      </View>
      <Button
        title={pick ? fmt(copy.anketo.voteFor, { name: pick }) : copy.anketo.pickFirst}
        kind="primary"
        disabled={!pick}
        style={{ opacity: pick ? 1 : 0.45 }}
        onPress={() => pick && onVote(pick)}
      />
      <T dim size={font.small} style={styles.foot}>
        {copy.anketo.ballotFoot}
      </T>
    </View>
  );
}

function TallyRow({ name, n, max, win, delay }: { name: string; n: number; max: number; win: boolean; delay: number }) {
  const grow = useSharedValue(0);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    grow.value = withDelay(delay, withTiming(1, { duration: win ? 1000 : 650, easing: Easing.bezier(0.3, 1.2, 0.4, 1) }));
    const id = setTimeout(() => {
      setShown(true);
      void Haptics.impactAsync(win ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light);
    }, delay + (win ? 900 : 500));
    return () => clearTimeout(id);
  }, [grow, delay, win]);
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value * (n / max) }] }));
  return (
    <View style={styles.tRow}>
      <T bold numberOfLines={1} style={styles.tName}>
        {name}
      </T>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: win ? colors.primary : colors.blue }, bar]} />
      </View>
      <View style={styles.tCount}>
        {shown && (
          <Animated.View entering={enterPop()}>
            <T display size={16} style={{ color: win ? colors.primary : colors.text }}>
              {n}
            </T>
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', gap: spacing.md },
  optionOn: { backgroundColor: colors.blue, borderColor: colors.text },
  tRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  tName: { width: 118, fontSize: 14 },
  track: {
    flex: 1,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.text,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  fill: { height: '100%', width: '100%', transformOrigin: 'left' },
  tCount: { width: 28, alignItems: 'flex-end' },
  crown: {
    backgroundColor: colors.yellow,
    borderWidth: 2,
    borderColor: colors.text,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 4,
    shadowColor: colors.text,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 2, height: 2 },
  },
  q: { textAlign: 'center' },
  help: { textAlign: 'center', lineHeight: 22 },
  ballot: { flex: 1, gap: spacing.md },
  options: { gap: spacing.sm },
  option: {
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  foot: { textAlign: 'center', marginTop: spacing.sm },
  results: { width: '100%', gap: spacing.sm, marginVertical: spacing.md },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  resultRowWin: {
    borderColor: colors.accentLine,
  },
});
