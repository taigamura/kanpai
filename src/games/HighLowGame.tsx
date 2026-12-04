import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { GameFrame } from '@/components/GameFrame';
import { T, Button, PlayingCard, RuleCard } from '@/components/ui';
import { DealIn, Stamp, enterPop } from '@/components/motion';
import { Delayed, TurnChip } from '@/components/reveal';
import { useAppState } from '@/state/AppState';
import { spacing, font, colors, radius } from '@/theme/theme';
import { PenaltyReveal } from './PenaltyReveal';
import { copy, fmt } from '@/content/copy';

// 高低 / High&Low: guess whether the next card is higher or lower. Wrong → 罰ゲーム.
// 2026-12-03: a real 52-card deck (no repeats until it runs out), real suits, a tie is a push
// (same rank = セーフ, no winner either way), a streak counter, and the reveal is staged:
// the next card lands face-down, flips, THEN the verdict stamps in.
// 2026-12-04: the phone stays in the middle of the table. With registered players the screen says
// whose turn it is (「◯◯さんの番」), rotates after every guess, and a miss names the loser itself.

const SUITS = ['♠', '♥', '♦', '♣'];
const rankLabel = (n: number) => (n === 1 ? 'A' : n === 11 ? 'J' : n === 12 ? 'Q' : n === 13 ? 'K' : `${n}`);
type Card = { r: number; s: number };
const label = (c: Card) => `${rankLabel(c.r)}${SUITS[c.s]}`;
const isRed = (c: Card) => c.s === 1 || c.s === 2;

function freshDeck(): Card[] {
  const d: Card[] = [];
  for (let r = 1; r <= 13; r++) for (let s = 0; s < 4; s++) d.push({ r, s });
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

type Result = 'win' | 'push' | 'lose';
const FLIP_MS = 450;
const VERDICT_MS = 1050;

export function HighLowGame() {
  const [started, setStarted] = useState(false);
  const deck = useRef<Card[]>(freshDeck());
  const [current, setCurrent] = useState<Card>({ r: 7, s: 0 });
  const [next, setNext] = useState<Card | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [showVerdict, setShowVerdict] = useState(false);
  const [streak, setStreak] = useState(0);
  const [round, setRound] = useState(0);
  const { players } = useAppState();
  const names = players.map((p) => p.name);
  const [turn, setTurn] = useState(0);
  const who = names.length ? names[turn % names.length] : null;
  const nextWho = names.length ? names[(turn + 1) % names.length] : null;

  const take = (): Card => {
    if (deck.current.length === 0) deck.current = freshDeck();
    return deck.current.pop()!;
  };

  const start = () => {
    deck.current = freshDeck();
    setCurrent(take());
    setStreak(0);
    setTurn(0);
    setStarted(true);
  };

  // Staged reveal timers (cleared if the screen goes away mid-reveal).
  useEffect(() => {
    if (!next) return;
    const t1 = setTimeout(() => {
      setFlipped(true);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }, FLIP_MS);
    const t2 = setTimeout(() => setShowVerdict(true), VERDICT_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [next, round]);

  if (!started) {
    return (
      <GameFrame title={copy.highlow.title}>
        <View style={{ alignItems: 'center', gap: spacing.lg }}>
          <RuleCard>
            <T dim style={{ textAlign: 'center' }}>
              {copy.highlow.intro}
            </T>
          </RuleCard>
          <Button title={copy.highlow.start} kind="accent" onPress={start} />
        </View>
      </GameFrame>
    );
  }

  const guess = (dir: 'high' | 'low') => {
    if (next) return; // a reveal is already running
    const n = take();
    const res: Result = n.r === current.r ? 'push' : (dir === 'high') === n.r > current.r ? 'win' : 'lose';
    setNext(n);
    setFlipped(false);
    setShowVerdict(false);
    setResult(res);
    setRound((k) => k + 1);
    setStreak((s) => (res === 'win' ? s + 1 : res === 'lose' ? 0 : s));
  };

  const cont = () => {
    if (next) setCurrent(next);
    setNext(null);
    setFlipped(false);
    setShowVerdict(false);
    setResult(null);
    setTurn((t) => t + 1);
  };

  const verdict =
    result === 'win' ? copy.highlow.safe : result === 'push' ? copy.highlow.push : copy.highlow.miss;
  const verdictColor = result === 'lose' ? colors.danger : result === 'push' ? colors.accent : colors.success;

  return (
    <GameFrame title={copy.highlow.title}>
      <View style={{ alignItems: 'center', gap: spacing.lg }}>
        <View style={styles.metaRow}>
          <T dim size={font.small}>
            {fmt(copy.highlow.left, { n: deck.current.length })}
          </T>
          <Animated.View key={streak} entering={enterPop()} style={styles.streak}>
            <T bold size={font.small} style={{ color: colors.cream }}>
              {fmt(copy.highlow.streak, { n: streak })}
            </T>
          </Animated.View>
        </View>

        {who ? (
          <TurnChip name={who} suffix={copy.common.turnSuffix} />
        ) : (
          <T bold size={font.small} dim>
            {copy.highlow.everyone}
          </T>
        )}

        <View style={styles.table}>
          <View style={styles.slot}>
            <T dim size={11} style={styles.slotLabel}>
              {copy.highlow.currentCard}
            </T>
            <DealIn trigger={current}>
              <PlayingCard label={label(current)} red={isRed(current)} size="md" />
            </DealIn>
          </View>
          <View style={styles.slot}>
            <T dim size={11} style={styles.slotLabel}>
              {copy.highlow.nextCard}
            </T>
            {next ? (
              flipped ? (
                <DealIn trigger={`${round}-face`}>
                  <PlayingCard label={label(next)} red={isRed(next)} size="md" />
                </DealIn>
              ) : (
                <DealIn trigger={`${round}-back`}>
                  <PlayingCard back size="md" />
                </DealIn>
              )
            ) : (
              <View style={styles.empty}>
                <T display size={28} style={{ color: colors.textDim }}>
                  ?
                </T>
              </View>
            )}
          </View>
        </View>

        {!next ? (
          <View style={{ flexDirection: 'row', gap: spacing.md, width: '100%' }}>
            <View style={{ flex: 1 }}>
              <Button title={copy.highlow.high} icon="up" kind="accent" onPress={() => guess('high')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title={copy.highlow.low} icon="down" kind="accent" onPress={() => guess('low')} />
            </View>
          </View>
        ) : (
          showVerdict && (
            <>
              <Stamp>
                <T display size={30} style={{ color: verdictColor, textAlign: 'center' }}>
                  {verdict}
                </T>
              </Stamp>
              <Button
                title={nextWho ? fmt(copy.common.turnNext, { name: nextWho }) : copy.highlow.continue}
                kind={result === 'lose' ? 'ghost' : 'accent'}
                onPress={cont}
              />
              {result === 'lose' && (
                <Delayed ms={350}>
                  <PenaltyReveal
                    losers={who ? [who] : undefined}
                    loserLabel={who ? fmt(copy.highlow.loserLabelName, { name: who }) : copy.highlow.loserLabel}
                  />
                </Delayed>
              )}
            </>
          )
        )}
      </View>
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  streak: {
    backgroundColor: colors.blue,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  table: { flexDirection: 'row', gap: spacing.lg, justifyContent: 'center' },
  slot: { alignItems: 'center', gap: spacing.sm },
  slotLabel: { letterSpacing: 2 },
  empty: {
    width: 120,
    height: 164,
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
