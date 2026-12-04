import React, { useState } from 'react';
import { View, StyleSheet, TextInput } from 'react-native';
import Animated, { FadeInUp, LinearTransition } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { GameFrame } from '@/components/GameFrame';
import { Icon } from '@/components/Icon';
import { T, Button, PlayingCard, RuleCard } from '@/components/ui';
import { DealIn, Pulse, Stamp, enterPop } from '@/components/motion';
import { PenaltyReveal } from './PenaltyReveal';
import { useLock, TurnChip } from '@/components/reveal';
import { useAppState } from '@/state/AppState';
import { spacing, font, colors, radius } from '@/theme/theme';
import { copy, fmt } from '@/content/copy';

// キングカード: draw from a real 52-card deck (no repeats until reshuffled). Each rank
// triggers a rule. THE KING'S STACK: Kが出るたび、引いた人が「キングの罰」を1つ考えて発表する。
// 4枚目（最後）のKを引いた人が、たまったキングの罰を全部やる。
// The K rule is the one thing to know up front, so the game opens with a one-page rule check.
// 2026-12-03: each K's キングの罰 can be typed in and is kept as a list (the group no longer has
// to remember them), and the 4th K ends in the shared 罰ゲーム reveal with that list as the card.
// 2026-12-04: phone stays in the middle. With registered players the draw rotates by name
// (「◯◯さんが引く」), so the 4th-K drawer is known and counted automatically.

// Rank → rule text lives in the central copy document (content/copy.json).
const RULES = copy.kingscup.rules;
const ruleFor = (rank: number) =>
  RULES[String(rank) as keyof typeof RULES] ?? null;

const RANK_LABEL: Record<number, string> = {
  1: 'A', 11: 'J', 12: 'Q', 13: 'K',
};
const SUITS = ['♠', '♥', '♦', '♣'];

function freshDeck(): number[] {
  // 52 cards encoded as rank*10 + suitIndex, then Fisher–Yates shuffle.
  const deck: number[] = [];
  for (let r = 1; r <= 13; r++) for (let s = 0; s < 4; s++) deck.push(r * 10 + s);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function KingsCupGame() {
  const [started, setStarted] = useState(false);
  const [deck, setDeck] = useState<number[]>(freshDeck);
  const [card, setCard] = useState<number | null>(null);
  const [kings, setKings] = useState(0);
  const [stack, setStack] = useState<string[]>([]); // the キングの罰 announced so far
  const [draft, setDraft] = useState('');
  const [added, setAdded] = useState(false); // this K's 罰 already recorded
  const { players } = useAppState();
  const names = players.map((p) => p.name);
  const [drawn, setDrawn] = useState(0); // cards drawn this round → whose turn
  const drawer = names.length && drawn > 0 ? names[(drawn - 1) % names.length] : null; // owns the shown card
  const upNext = names.length ? names[drawn % names.length] : null;

  const rank = card ? Math.floor(card / 10) : 0;
  const suit = card != null ? SUITS[card % 10] : '';
  const rule = rank ? ruleFor(rank) : null;
  const isKing = rank === 13;
  const isFourthKing = isKing && kings === 4;
  // Three Kings are out → exactly one is still in the deck. Whoever draws it does every キングの罰.
  const oneKingLeft = kings === 3;

  // The round ends the moment the 4th K is drawn (that player does the whole stack).
  const restart = () => {
    setDeck(freshDeck());
    setKings(0);
    setCard(null);
    setStack([]);
    setDraft('');
    setDrawn(0);
  };

  const addPenalty = () => {
    const t = draft.trim();
    if (!t) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setStack((p) => [...p, t]);
    setDraft('');
    setAdded(true);
  };

  const draw = () => {
    if (deck.length === 0) {
      restart();
      return;
    }
    const next = [...deck];
    const c = next.pop()!;
    const r = Math.floor(c / 10);
    if (r === 13) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setKings((k) => k + 1);
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setAdded(false);
    setDraft('');
    setDeck(next);
    setCard(c);
    setDrawn((n) => n + 1);
  };

  // One-page rule check: the K rule is the only non-obvious one.
  if (!started) {
    return (
      <GameFrame title={copy.kingscup.title}>
        <View style={styles.setup}>
          <Icon name="crown" size={60} color={colors.accent} />
          <RuleCard label={copy.kingscup.setupLabel} style={styles.rulesBox}>
            <T style={styles.setupLead}>
              {copy.kingscup.setupLead}
            </T>
            <T dim style={styles.rule}>
              {copy.kingscup.setupRule1}
            </T>
            <T dim style={styles.rule}>
              {copy.kingscup.setupRule2}
            </T>
          </RuleCard>
          <Button title={copy.kingscup.setupStart} kind="accent" onPress={() => setStarted(true)} />
        </View>
      </GameFrame>
    );
  }

  return (
    <GameFrame title={copy.kingscup.title}>
      <View style={styles.play}>
        {oneKingLeft && !isFourthKing && (
          <Pulse min={0.97} max={1.05} duration={520}>
            <View style={styles.warning}>
              <Icon name="crown" size={18} color={colors.cream} />
              <T bold size={font.small} style={{ color: colors.cream }}>
                {copy.kingscup.lastKingWarning}
              </T>
            </View>
          </Pulse>
        )}

        {drawer && (
          <TurnChip name={drawer} suffix={copy.common.turnSuffix} />
        )}

        <DealIn trigger={card}>
          {card ? (
            <PlayingCard label={`${RANK_LABEL[rank] ?? rank}${suit}`} red={suit === '♥' || suit === '♦'} size="lg" />
          ) : (
            <PlayingCard back size="lg" />
          )}
        </DealIn>

        {isFourthKing ? (
          <View style={{ alignSelf: 'stretch' }}>
            <Stamp delay={500} style={{ alignItems: 'center' }}>
              <T size={font.title} display style={{ color: colors.danger, textAlign: 'center' }}>
                {copy.kingscup.fourthKingTitle}
              </T>
            </Stamp>
            <PenaltyReveal
              losers={drawer ? [drawer] : undefined}
              loserLabel={drawer ? fmt(copy.kingscup.fourthKingName, { name: drawer }) : copy.kingscup.fourthKingBody}
              fixed={stack}
              fixedLabel={fmt(copy.kingscup.stackLabel, { n: stack.length })}
            />
          </View>
        ) : (
          <Animated.View key={`rule-${card ?? 'empty'}`} entering={FadeInUp.delay(380).duration(340)} style={styles.ruleBlock}>
            {rule ? (
              <>
                <Stamp delay={420} style={styles.ruleChip}>
                  <T size={font.heading} display style={{ color: colors.cream, textAlign: 'center' }}>
                    {rule.name}
                  </T>
                </Stamp>
                <T dim style={{ textAlign: 'center', lineHeight: 24 }}>
                  {isKing ? copy.kingscup.kingBody : rule.rule}
                </T>
              </>
            ) : (
              <T dim style={{ textAlign: 'center' }}>
                {copy.kingscup.drawPrompt}
              </T>
            )}
            {isKing && !added && (
              <View style={styles.addRow}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  placeholder={copy.kingscup.penaltyPlaceholder}
                  placeholderTextColor={colors.textDim}
                  style={styles.input}
                  maxLength={40}
                  returnKeyType="done"
                  onSubmitEditing={addPenalty}
                />
                <Button title={copy.kingscup.addPenalty} kind="primary" onPress={addPenalty} />
              </View>
            )}
          </Animated.View>
        )}

        {stack.length > 0 && !isFourthKing && (
          <Animated.View layout={LinearTransition} style={styles.stack}>
            <T bold size={font.small} style={{ color: colors.primary }}>
              {fmt(copy.kingscup.stackLabel, { n: stack.length })}
            </T>
            {stack.map((p, i) => (
              <Animated.View key={i} entering={enterPop()}>
                <T size={font.small} style={{ textAlign: 'center' }}>
                  {i + 1}. {p}
                </T>
              </Animated.View>
            ))}
          </Animated.View>
        )}

        <View style={styles.meta}>
          <T dim size={font.small}>
            {fmt(copy.kingscup.remaining, { n: deck.length })}
          </T>
          <T dim size={font.small}>
            {fmt(copy.kingscup.kingCount, { n: kings })}
          </T>
        </View>

        {isFourthKing ? (
          <Button title={copy.kingscup.restart} kind="accent" onPress={restart} />
        ) : (
          <DrawButton
            key={`draw-${card ?? 'none'}`}
            title={
              deck.length === 0
                ? copy.kingscup.reshuffle
                : upNext
                  ? fmt(copy.kingscup.drawBy, { name: upNext })
                  : card
                    ? copy.kingscup.nextCard
                    : copy.kingscup.drawCard
            }
            onPress={draw}
          />
        )}
      </View>
    </GameFrame>
  );
}

// Locks for a moment after each draw so a double-tap can't skip a card nobody read.
function DrawButton({ title, onPress }: { title: string; onPress: () => void }) {
  const locked = useLock(700);
  return <Button title={title} kind="accent" disabled={locked} style={{ opacity: locked ? 0.6 : 1 }} onPress={onPress} />;
}

const styles = StyleSheet.create({
  play: { flex: 1, alignItems: 'center', gap: spacing.md },
  ruleChip: {
    backgroundColor: colors.blue,
    borderWidth: 2,
    borderColor: colors.text,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    shadowColor: colors.yellow,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 3, height: 3 },
  },
  addRow: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
  input: {
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.text,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: font.body,
    color: colors.text,
  },
  stack: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.bgElevated,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.danger,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  ruleBlock: { alignItems: 'center', gap: spacing.sm },
  meta: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.xs },
  setup: { flex: 1, alignItems: 'center', gap: spacing.md },
  setupLead: { textAlign: 'center', lineHeight: 24 },
  rulesBox: { gap: spacing.sm, width: '100%', marginVertical: spacing.sm },
  rule: { lineHeight: 22 },
});
