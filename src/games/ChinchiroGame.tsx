import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { GameFrame } from '@/components/GameFrame';
import { Icon, IconName } from '@/components/Icon';
import { T, Button, RuleCard } from '@/components/ui';
import { TumbleDie, PressableScale, Pulse, enterItem, Stamp } from '@/components/motion';
import { HandoffCard, Delayed, useLock } from '@/components/reveal';
import { spacing, font, colors, radius } from '@/theme/theme';
import { PenaltyReveal } from './PenaltyReveal';
import { useAppState } from '@/state/AppState';
import { copy, fmt } from '@/content/copy';

// チンチロ: pass-around multiplayer. Each seat rolls 3 dice in turn; roles are scored
// and compared; the lowest roll → 罰ゲーム. Seat-based (no names needed).
// Standard rule (2026-12-03): up to MAX_TRIES throws per turn, and you may only throw again on
// 目なし. Any 役 ends the turn. Unlimited 振り直し let anyone fish for a good hand.

const d = () => 1 + Math.floor(Math.random() * 6);
export const MAX_TRIES = 3;

type Roll = { dice: [number, number, number]; label: string; score: number; kind: 'good' | 'normal' | 'bad' };

// Higher score = stronger. Lowest score loses.
function evaluate(dice: [number, number, number]): Roll {
  const [a, b, c] = [...dice].sort((x, y) => x - y);
  if (a === 1 && b === 1 && c === 1) return { dice, label: copy.chinchiro.rolePinzoro, score: 70, kind: 'good' };
  if (a === b && b === c) return { dice, label: fmt(copy.chinchiro.roleArashi, { n: a }), score: 50 + a, kind: 'good' };
  if (a === 4 && b === 5 && c === 6) return { dice, label: copy.chinchiro.roleShigoro, score: 45, kind: 'good' };
  if (a === 1 && b === 2 && c === 3) return { dice, label: copy.chinchiro.roleHifumi, score: -2, kind: 'bad' };
  if (a === b || b === c) {
    const point = a === b ? c : a; // the odd die is the point
    return { dice, label: fmt(copy.chinchiro.rolePoint, { n: point }), score: point, kind: 'normal' };
  }
  return { dice, label: copy.chinchiro.roleMenashi, score: -1, kind: 'bad' };
}

type Phase = 'setup' | 'handoff' | 'rolling' | 'rolled' | 'reveal';

export function ChinchiroGame() {
  // When the group has registered players, the seat count IS the roster size (and seats are named);
  // otherwise fall back to the manual 人数 stepper.
  const { players: registered } = useAppState();
  const hasRoster = registered.length > 0;
  const [seatCount, setSeatCount] = useState(3);
  const players = hasRoster ? registered.length : seatCount;
  // Display name for a seat: the registered player's name when set, else 「N人目」.
  const seatLabel = (i: number) =>
    hasRoster ? registered[i]?.name ?? '' : fmt(copy.chinchiro.seatN, { n: i + 1 });
  const [phase, setPhase] = useState<Phase>('setup');
  const [seat, setSeat] = useState(0);
  const [rolls, setRolls] = useState<Roll[]>([]);
  const [current, setCurrent] = useState<Roll | null>(null);
  const [rollSeq, setRollSeq] = useState(0); // bumps each roll so the dice re-tumble
  const [tries, setTries] = useState(0); // throws used this turn
  const [spin, setSpin] = useState<[number, number, number]>([1, 1, 1]); // cycling faces while rolling
  const spinRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearSpin = () => {
    if (spinRef.current) {
      clearInterval(spinRef.current);
      spinRef.current = null;
    }
  };
  // Stop the spinner if the screen unmounts mid-roll.
  useEffect(() => clearSpin, []);

  // Every seat tied for the weakest roll loses (two 目なし = both do the 罰ゲーム). Picking only the
  // first one silently punished whoever happened to roll earlier.
  const loserSeats = useMemo(() => {
    if (rolls.length !== players || rolls.length === 0) return [] as number[];
    const low = Math.min(...rolls.map((r) => r.score));
    return rolls.map((r, i) => (r.score === low ? i : -1)).filter((i) => i >= 0);
  }, [rolls, players]);

  const startGame = () => {
    setRolls([]);
    setSeat(0);
    setCurrent(null);
    setTries(0);
    setPhase('handoff');
  };

  // Roll & stop: pressing 振る spins the dice (faces cycle); pressing ストップ freezes them on
  // the real result. Feels like actually throwing the dice instead of an instant reveal.
  const startRoll = () => {
    // Only 目なし may be thrown again, and only while throws remain; any 役 stands.
    if (current && (current.score !== -1 || tries >= MAX_TRIES)) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    clearSpin();
    setCurrent(null);
    setPhase('rolling');
    spinRef.current = setInterval(() => setSpin([d(), d(), d()]), 70);
  };

  const stopRoll = () => {
    clearSpin();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setCurrent(evaluate([d(), d(), d()]));
    setTries((n) => n + 1);
    setRollSeq((n) => n + 1);
    setPhase('rolled');
  };

  const confirmRoll = () => {
    if (!current) return;
    const next = [...rolls, current];
    setRolls(next);
    if (next.length >= players) {
      setPhase('reveal');
    } else {
      setSeat((s) => s + 1);
      setCurrent(null);
      setTries(0);
      setPhase('handoff');
    }
  };

  const tint = (k: Roll['kind']) =>
    k === 'good' ? colors.success : k === 'bad' ? colors.danger : colors.text;

  return (
    <GameFrame title={copy.chinchiro.title}>
      {phase === 'setup' && (
        <View style={styles.center}>
          <RuleCard>
            <T dim style={styles.help}>
              {copy.chinchiro.intro}
            </T>
          </RuleCard>
          {hasRoster ? (
            <>
              <T size={font.small} dim>
                {copy.chinchiro.rosterLabel}
              </T>
              <T bold style={{ textAlign: 'center' }}>
                {fmt(copy.chinchiro.fromRoster, { names: registered.map((p) => p.name).join('・') })}
              </T>
            </>
          ) : (
            <>
              <T size={font.small} dim>
                {copy.chinchiro.playersLabel}
              </T>
              <View style={styles.stepper}>
                <PressableScale style={styles.stepBtn} scaleTo={0.88} onPress={() => setSeatCount((p) => Math.max(2, p - 1))}>
                  <T size={26} bold>
                    −
                  </T>
                </PressableScale>
                <T size={font.title} black style={{ minWidth: 60, textAlign: 'center' }}>
                  {players}
                </T>
                <PressableScale style={styles.stepBtn} scaleTo={0.88} onPress={() => setSeatCount((p) => Math.min(8, p + 1))}>
                  <T size={26} bold>
                    ＋
                  </T>
                </PressableScale>
              </View>
            </>
          )}
          <Button title={copy.chinchiro.start} kind="accent" onPress={startGame} />
        </View>
      )}

      {phase === 'handoff' && (
        <HandoffCard
          hint={copy.chinchiro.handoffHint}
          name={seatLabel(seat)}
          suffix={hasRoster ? copy.chinchiro.san : undefined}
          button={copy.chinchiro.roll}
          onStart={startRoll}
          icon={
            <View style={styles.diceRow}>
              {[5, 3, 6].map((v) => (
                <Icon key={v} name={`die-${v}` as IconName} size={40} color={colors.text} />
              ))}
            </View>
          }
        />
      )}

      {phase === 'rolling' && (
        <View style={styles.center}>
          <T dim size={font.small}>
            {seatLabel(seat)}
          </T>
          <View style={styles.bowl}>
            <Pulse min={0.96} max={1.06} duration={140}>
              <View style={styles.diceRow}>
                {spin.map((v, i) => (
                  <Icon key={i} name={`die-${v}` as IconName} size={60} color={colors.text} />
                ))}
              </View>
            </Pulse>
          </View>
          <T display size={20} dim style={{ textAlign: 'center' }}>
            {copy.chinchiro.rolling}
          </T>
          <StopButton onPress={stopRoll} />
        </View>
      )}

      {phase === 'rolled' && current && (
        <View style={styles.center}>
          <T dim size={font.small}>
            {hasRoster
              ? fmt(copy.chinchiro.seatResultName, { name: seatLabel(seat) })
              : fmt(copy.chinchiro.seatResult, { n: seat + 1 })}
          </T>
          <View style={styles.bowl}>
            <View style={styles.diceRow}>
              {current.dice.map((v, i) => (
                <TumbleDie key={i} nonce={rollSeq} delay={i * 90}>
                  <Icon name={`die-${v}` as IconName} size={60} color={tint(current.kind)} />
                </TumbleDie>
              ))}
            </View>
          </View>
          <Stamp key={rollSeq} trigger={rollSeq} delay={650}>
            <T display size={26} style={{ color: tint(current.kind), textAlign: 'center' }}>
              {current.label}
            </T>
          </Stamp>
          {current.score === -1 && tries < MAX_TRIES ? (
            <>
              <T dim size={font.small} style={styles.help}>
                {fmt(copy.chinchiro.triesLeft, { n: MAX_TRIES - tries })}
              </T>
              <Button title={copy.chinchiro.reroll} kind="accent" onPress={startRoll} />
              <Button
                title={seat + 1 >= players ? copy.chinchiro.seeResult : copy.chinchiro.next}
                kind="ghost"
                onPress={confirmRoll}
              />
            </>
          ) : (
            <Button
              title={seat + 1 >= players ? copy.chinchiro.seeResult : copy.chinchiro.next}
              kind="accent"
              onPress={confirmRoll}
            />
          )}
        </View>
      )}

      {phase === 'reveal' && (
        <View style={styles.center}>
          <T dim size={font.small}>
            {copy.chinchiro.resultLabel}
          </T>
          <View style={styles.results}>
            {rolls.map((r, i) => (
              <Animated.View
                key={i}
                entering={enterItem(i)}
                style={[styles.resultRow, loserSeats.includes(i) && { borderColor: colors.danger, borderWidth: 1 }]}
              >
                <T bold style={styles.resultName} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {seatLabel(i)}
                </T>
                <View style={styles.diceRowSmall}>
                  {r.dice.map((v, j) => (
                    <Icon key={j} name={`die-${v}` as IconName} size={22} color={tint(r.kind)} />
                  ))}
                </View>
                <T bold size={font.small} style={[styles.resultLabel, { color: tint(r.kind) }]}>
                  {/* Stack the reading under the 役 (目なし / （ションベン）) so it never wraps mid-word. */}
                  {r.label.replace('（', '\n（')}
                </T>
              </Animated.View>
            ))}
          </View>
          <Delayed ms={rolls.length * 70 + 700}>
          <PenaltyReveal
            losers={hasRoster ? loserSeats.map(seatLabel) : undefined}
            loserLabel={
              hasRoster || loserSeats.length > 1
                ? fmt(copy.chinchiro.loserLabelName, { name: loserSeats.map(seatLabel).join('・') })
                : fmt(copy.chinchiro.loserLabel, { n: (loserSeats[0] ?? 0) + 1 })
            }
          />
          </Delayed>
          <Button title={copy.chinchiro.again} kind="ghost" onPress={() => setPhase('setup')} />
        </View>
      )}
    </GameFrame>
  );
}

// ストップ！ locks briefly so the 振る tap can't also stop the dice on the same frame.
function StopButton({ onPress }: { onPress: () => void }) {
  const locked = useLock(400);
  return <Button title={copy.chinchiro.stop} kind="accent" disabled={locked} onPress={onPress} />;
}

const styles = StyleSheet.create({
  bowl: {
    alignSelf: 'stretch',
    marginTop: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    backgroundColor: colors.card,
    borderWidth: 2.5,
    borderTopWidth: 0,
    borderColor: colors.text,
    borderBottomLeftRadius: 140,
    borderBottomRightRadius: 140,
    alignItems: 'center',
  },
  center: { flex: 1, alignItems: 'center', gap: spacing.md },
  help: { textAlign: 'center', lineHeight: 22 },
  diceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  diceRowSmall: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  resultName: { flex: 1, minWidth: 84 },
  resultLabel: { flexShrink: 0, textAlign: 'right' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  stepBtn: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  results: { width: '100%', gap: spacing.sm, marginBottom: spacing.sm },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
});
