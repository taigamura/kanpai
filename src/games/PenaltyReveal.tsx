import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated from 'react-native-reanimated';
import { PressableScale, enterItem, Drop } from '@/components/motion';
import { LoserBanner } from '@/components/reveal';
import { T, Button } from '@/components/ui';
import { spacing, colors, font, radius } from '@/theme/theme';
import { useAppState } from '@/state/AppState';
import { copy, fmt } from '@/content/copy';
import { markReveal } from '@/review/review';

// The shared 罰ゲーム moment for all 8 games (A5 in design/mockups/motion-mockups.html):
//   1. LoserBanner: navy cut, flash, the loser name(s) slam in, underline sweep, confetti.
//   2. 罰ゲームを引く → the drawn 罰ゲーム flips down as a big card (not a small pill).
//   3. Registered players as chips, for the 負け count.
//
// `losers` = names the GAME computed (chinchiro, アンケート, 英語禁止, 意思疎通, キングカード).
// Those that are registered players are pre-selected and counted once on mount, so the group
// never has to tap someone the app already knows lost. Tapping still toggles (fixes a mis-count).
// Verbal games (山手線, ルーレット, ハイ&ロー) pass no `losers`; the group taps who lost.

export function PenaltyReveal({
  loserLabel,
  losers,
  fixed,
  fixedLabel,
}: {
  loserLabel: string;
  losers?: string[];
  // A penalty the game already decided (キングカード's stack): shown as the card, no draw.
  fixed?: string[];
  fixedLabel?: string;
}) {
  const { penalties, players, adjustLoss } = useAppState();
  const [penalty, setPenalty] = useState<string | null>(null);
  const registered = new Set(players.map((p) => p.name));
  const auto = (losers ?? []).filter((n) => registered.has(n));
  // Names counted during THIS reveal, so toggling adjusts the persisted count by ±1 only.
  const [selected, setSelected] = useState<string[]>(auto);
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    markReveal();
    auto.forEach((n) => adjustLoss(n, 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasPenalties = penalties.length > 0;
  const hasPlayers = players.length > 0;

  const draw = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    let next = penalties[Math.floor(Math.random() * penalties.length)];
    if (penalties.length > 1) while (next === penalty) next = penalties[Math.floor(Math.random() * penalties.length)];
    setPenalty(next);
  };

  const toggleLoser = (name: string) => {
    const isOn = selected.includes(name);
    void Haptics.impactAsync(isOn ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    adjustLoss(name, isOn ? -1 : 1);
    setSelected((prev) => (isOn ? prev.filter((n) => n !== name) : [...prev, name]));
  };

  return (
    <View style={styles.wrap}>
      <LoserBanner names={losers} label={loserLabel} tag={copy.penalty.tag} />

      {fixed ? (
        <Drop delay={1300} style={styles.penCard}>
          <T bold size={font.small} style={{ color: colors.primary }}>
            {fixedLabel ?? copy.penalty.cardLabel}
          </T>
          {fixed.length ? (
            fixed.map((f, i) => (
              <T key={i} display size={18} style={{ textAlign: 'center', lineHeight: 28 }}>
                {f}
              </T>
            ))
          ) : (
            <T dim style={{ textAlign: 'center' }}>{copy.penalty.fixedEmpty}</T>
          )}
        </Drop>
      ) : hasPenalties ? (
        penalty ? (
          <Drop key={penalty} trigger={penalty} style={styles.penCard}>
            <T bold size={font.small} style={{ color: colors.primary }}>
              {copy.penalty.cardLabel}
            </T>
            <T display size={22} style={{ textAlign: 'center', lineHeight: 32 }}>
              {penalty}
            </T>
            {penalties.length > 1 && (
              <PressableScale onPress={draw} hitSlop={8} style={{ marginTop: spacing.xs }}>
                <T bold size={font.small} style={{ color: colors.accent }}>
                  {copy.penalty.redraw}
                </T>
              </PressableScale>
            )}
          </Drop>
        ) : (
          <Button title={copy.penalty.draw} kind="primary" onPress={draw} style={{ alignSelf: 'stretch' }} />
        )
      ) : (
        <T dim size={font.small} style={{ textAlign: 'center' }}>
          {copy.penalty.empty}
        </T>
      )}

      {hasPlayers && (
        <View style={styles.pickWrap}>
          <T dim size={font.small} style={{ textAlign: 'center' }}>
            {selected.length ? fmt(copy.penalty.autoPrompt, { n: selected.length }) : copy.penalty.whoPrompt}
          </T>
          <View style={styles.chips}>
            {players.map((p, i) => {
              const on = selected.includes(p.name);
              return (
                <Animated.View key={p.name} entering={enterItem(i)}>
                  <PressableScale onPress={() => toggleLoser(p.name)} style={[styles.chip, on && styles.chipOn]}>
                    <T bold style={{ color: on ? colors.cream : colors.text }}>
                      {p.name}
                    </T>
                    <T size={font.small} bold style={{ color: on ? colors.cream : colors.accent }}>
                      {p.losses}
                      {copy.penalty.lossSuffix}
                    </T>
                  </PressableScale>
                </Animated.View>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  penCard: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderWidth: 2.5,
    borderColor: colors.text,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    shadowColor: colors.primary,
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 5, height: 5 },
  },
  pickWrap: { width: '100%', alignItems: 'center', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  chipOn: { backgroundColor: colors.danger, borderColor: colors.text },
});
