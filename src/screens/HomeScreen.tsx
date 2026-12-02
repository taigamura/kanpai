import React, { useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Modal } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { colors, spacing, font, radius } from '@/theme/theme';
import { T, Button } from '@/components/ui';
import { PressableScale, PopIn, enterItem } from '@/components/motion';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { Logo } from '@/components/Logo';
import { GAMES, GameDef, GameId } from '@/data/games';
import { useNav } from '@/navigation/Nav';
import { useAppState } from '@/state/AppState';
import { maybeShowInterstitial } from '@/ads/ads';
import { GameRequestModal } from '@/games/GameRequestModal';
import { copy, fmt } from '@/content/copy';

type Ink = 'blue' | 'yellow' | 'white' | 'pink';
type Cell = { id: GameId; units: number; ink: Ink };

// Row unit for the bento grid. A tile of n units is n rows tall plus the gaps it spans.
const UNIT = 54;
const GAP = spacing.md;
const tileHeight = (units: number) => units * UNIT + (units - 1) * GAP;

// Original games lead (4.3(b) reframe order). Columns are 9 units each; the right one has one
// more gap, so each column's last tile stretches (flexGrow) to keep the bottom edges flush.
const HERO: Cell = { id: 'numberline', units: 3, ink: 'blue' };
const COLUMNS: Cell[][] = [
  [
    { id: 'katakana', units: 4, ink: 'yellow' },
    { id: 'kingscup', units: 3, ink: 'blue' },
    { id: 'chinchiro', units: 2, ink: 'pink' },
  ],
  [
    { id: 'anketo', units: 2, ink: 'white' },
    { id: 'yamanote', units: 2, ink: 'pink' },
    { id: 'roulette', units: 3, ink: 'yellow' },
    { id: 'highlow', units: 2, ink: 'white' },
  ],
];

const INKS: Record<Ink, { bg: string; fg: string; shadow: string }> = {
  blue: { bg: colors.blue, fg: colors.cream, shadow: colors.yellow },
  yellow: { bg: colors.yellow, fg: colors.text, shadow: colors.blue },
  white: { bg: colors.card, fg: colors.text, shadow: colors.yellow },
  pink: { bg: colors.primary, fg: colors.cream, shadow: colors.yellow },
};

function GameTile({
  g,
  units,
  ink,
  big,
  grow,
  onOpen,
  onRules,
}: {
  g: GameDef;
  units: number;
  ink: Ink;
  big?: boolean;
  grow?: boolean;
  onOpen: (g: GameDef) => void;
  onRules: (g: GameDef) => void;
}) {
  const c = INKS[ink];
  const showSub = big || units >= 3;
  // Half-width tiles fit ~8 display glyphs at 17pt; shrink longer titles (ロシアンルーレット) to one line.
  const titleSize = big ? 26 : g.title.length > 8 ? 15 : 17;
  return (
    <PressableScale
      style={[
        styles.bTile,
        grow ? { minHeight: tileHeight(units), flexGrow: 1 } : { height: tileHeight(units) },
        { backgroundColor: c.bg, shadowColor: c.shadow },
      ]}
      scaleTo={0.96}
      onPress={() => onOpen(g)}
    >
      <Icon name={g.icon} size={big ? 36 : 28} color={c.fg} />
      <PressableScale
        style={styles.bRules}
        scaleTo={0.8}
        onPress={() => onRules(g)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={fmt(copy.home.rulesA11y, { title: g.title })}
      >
        <Icon name="info" size={22} color={c.fg} />
      </PressableScale>
      <View style={styles.bText}>
        <T display size={titleSize} numberOfLines={1} style={{ color: c.fg }}>
          {g.title}
        </T>
        {showSub && (
          <T bold size={font.small} numberOfLines={2} style={[styles.bSub, { color: c.fg }]}>
            {g.subtitle}
          </T>
        )}
      </View>
    </PressableScale>
  );
}

const byId = Object.fromEntries(GAMES.map((g) => [g.id, g])) as Record<GameId, GameDef>;
const hero = byId[HERO.id];

export function HomeScreen() {
  const nav = useNav();
  const { adsRemoved, players, setRoster } = useAppState();
  const [rulesFor, setRulesFor] = useState<GameDef | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);

  // Summary line for the 参加者 entry: leader (most losses) once anyone has lost, else headcount.
  const leader = players.reduce<(typeof players)[number] | null>(
    (best, p) => (p.losses > 0 && (!best || p.losses > best.losses) ? p : best),
    null,
  );
  const playersSub = !players.length
    ? copy.players.homeEmptySub
    : leader
      ? fmt(copy.players.homeLeaderSub, { name: leader.name, n: leader.losses })
      : fmt(copy.players.homeCountSub, { n: players.length });

  const openGame = (g: GameDef) => {
    // Interstitials only between games (on open), frequency-capped, and never for owners.
    void maybeShowInterstitial(adsRemoved);
    if (g.needsRoster) {
      // Registered players ARE the roster: seed it and skip the per-session roster screen
      // once there are enough of them. Otherwise fall back to the quick-add roster flow.
      if (players.length >= g.minPlayers) {
        setRoster(players.map((p) => p.name));
        nav.go({ name: 'game', id: g.id });
      } else {
        nav.go({ name: 'roster', next: g.id });
      }
    } else {
      nav.go({ name: 'game', id: g.id });
    }
  };

  return (
    <Screen edges={['top']}>
      <Animated.View entering={FadeIn.duration(500)} style={styles.header}>
        <View>
          <Logo size={38} />
          <T dim size={font.small} style={styles.headerSub}>
            {copy.brand.tagline}
          </T>
        </View>
        <PressableScale onPress={() => nav.go({ name: 'settings' })} scaleTo={0.85} hitSlop={12}>
          <Icon name="settings" size={24} color={colors.text} />
        </PressableScale>
      </Animated.View>

      <ScrollView contentContainerStyle={styles.grid}>
        {/* 参加者・負けカウント — a utility entry, deliberately NOT styled like a game tile:
            solid caramel card + people icon + chevron, so it reads as a manager, not a game. */}
        <Animated.View entering={enterItem(0)}>
          <PressableScale style={styles.playersTile} onPress={() => nav.go({ name: 'players' })}>
            <View style={styles.playersIcon}>
              <Icon name="players" size={26} color={colors.cream} />
            </View>
            <View style={{ flex: 1 }}>
              <T size={font.body} black style={{ color: colors.cream }}>
                {copy.players.homeTitle}
              </T>
              <T size={font.small} style={styles.playersSub}>
                {playersSub}
              </T>
            </View>
            <Icon name="back" size={22} color={colors.cream} style={styles.playersChevron} />
          </PressableScale>
        </Animated.View>

        {/* Riso bento grid (2026-12-03, mockup #01 in design/mockups/home-grid-20.html):
            one full-width hero tile, then two flex columns of uneven heights. */}
        {hero && (
          <Animated.View entering={enterItem(1)}>
            <GameTile g={hero} units={HERO.units} ink={HERO.ink} big onOpen={openGame} onRules={setRulesFor} />
          </Animated.View>
        )}
        <View style={styles.bento}>
          {COLUMNS.map((col, c) => (
            <View key={c} style={styles.bentoCol}>
              {col.map((cell, r) => {
                const g = byId[cell.id];
                if (!g) return null;
                return (
                  <Animated.View
                    key={g.id}
                    entering={enterItem(2 + r * 2 + c)}
                    style={r === col.length - 1 ? styles.grow : undefined}
                  >
                    <GameTile
                      g={g}
                      units={cell.units}
                      ink={cell.ink}
                      grow={r === col.length - 1}
                      onOpen={openGame}
                      onRules={setRulesFor}
                    />
                  </Animated.View>
                );
              })}
            </View>
          ))}
        </View>

        {/* Suggestion box: let players ask for more games. */}
        <Animated.View entering={enterItem(GAMES.length + 1)}>
          <PressableScale style={styles.requestTile} scaleTo={0.97} onPress={() => setRequestOpen(true)}>
            <Icon name="add" size={26} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <T bold style={{ color: colors.accent }}>
                {copy.home.requestTitle}
              </T>
              <T dim size={font.small} style={{ marginTop: 2 }}>
                {copy.home.requestSub}
              </T>
            </View>
          </PressableScale>
        </Animated.View>
      </ScrollView>

      <GameRequestModal visible={requestOpen} onClose={() => setRequestOpen(false)} />

      <Modal
        visible={rulesFor != null}
        transparent
        animationType="fade"
        onRequestClose={() => setRulesFor(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setRulesFor(null)}>
          {/* Inner press is swallowed so tapping the card doesn't close the modal */}
          <Animated.View entering={PopIn} style={styles.modalWrap}>
            <Pressable style={styles.modalCard} onPress={() => {}}>
              <View style={styles.modalHead}>
              {rulesFor && <Icon name={rulesFor.icon} size={30} color={colors.text} />}
              <T size={font.heading} display style={styles.modalTitle}>
                {rulesFor?.title}
              </T>
            </View>
            <T dim size={font.small} style={styles.modalLabel}>
              {copy.home.rulesLabel}
            </T>
            <View style={styles.rulesList}>
              {rulesFor?.rules.map((line, i) => (
                <View key={i} style={styles.ruleRow}>
                  <T style={styles.ruleDot}>・</T>
                  <T style={styles.ruleText}>{line}</T>
                </View>
              ))}
            </View>
              <Button
                title={copy.home.close}
                kind="ghost"
                onPress={() => setRulesFor(null)}
                style={styles.modalClose}
              />
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: spacing.lg,
  },
  headerSub: { marginTop: spacing.sm },
  grid: { padding: spacing.md, gap: spacing.md },
  bento: { flexDirection: 'row', gap: GAP },
  bentoCol: { flex: 1, gap: GAP },
  grow: { flexGrow: 1 },
  bTile: {
    borderWidth: 2,
    borderColor: colors.text,
    borderRadius: radius.md,
    padding: spacing.md + 2,
    justifyContent: 'space-between',
    overflow: 'visible',
    // misregistered riso offset: hard shadow, no blur (color set per ink)
    shadowOpacity: 1,
    shadowRadius: 0,
    shadowOffset: { width: 4, height: 4 },
  },
  bRules: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bText: { gap: 3 },
  bSub: { opacity: 0.85, lineHeight: 16 },
  playersTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.accent,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingLeft: spacing.md,
    paddingRight: spacing.lg,
  },
  playersIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  playersSub: { color: colors.cream, opacity: 0.85, marginTop: 2 },
  playersChevron: { transform: [{ scaleX: -1 }] }, // flip chevron-back to point forward
  requestTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.accentLine,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalWrap: { width: '100%', maxWidth: 420 },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  modalHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  modalTitle: { flex: 1 },
  modalLabel: { marginTop: spacing.sm, letterSpacing: 1 },
  rulesList: { gap: spacing.sm, marginTop: spacing.xs },
  ruleRow: { flexDirection: 'row', gap: 2 },
  ruleDot: { color: colors.accent },
  ruleText: { flex: 1, lineHeight: 22 },
  modalClose: { marginTop: spacing.md },
});
