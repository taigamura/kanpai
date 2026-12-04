import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Modal } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, useSharedValue, useAnimatedStyle, withDelay, withSpring } from 'react-native-reanimated';
import { setLaunch, type Launch } from '@/navigation/launch';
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
const SHADOW = 4;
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

// A1/A2: each tile drops in, then its riso offset shadow slides out ("prints" itself); pressing
// pushes the tile onto its shadow and it springs back a touch past rest. On open, the tile's
// window rect + ink go to setLaunch so GameFrame can grow the game out of it (A3).
function GameTile({
  g,
  units,
  ink,
  big,
  grow,
  order,
  onOpen,
  onRules,
}: {
  g: GameDef;
  units: number;
  ink: Ink;
  big?: boolean;
  grow?: boolean;
  order: number;
  onOpen: (g: GameDef, from: Launch | null) => void;
  onRules: (g: GameDef) => void;
}) {
  const c = INKS[ink];
  const showSub = big || units >= 3;
  // Half-width tiles fit ~8 display glyphs at 17pt; shrink longer titles (ロシアンルーレット) to one line.
  const titleSize = big ? 26 : g.title.length > 8 ? 15 : 17;
  const ref = useRef<View>(null);
  const drop = useSharedValue(0);
  const press = useSharedValue(0);
  useEffect(() => {
    drop.value = withDelay(450 + order * 70, withSpring(1, { damping: 11, stiffness: 170 }));
  }, [drop, order]);
  const anim = useAnimatedStyle(() => {
    const settle = Math.min(1, Math.max(0, drop.value));
    const sh = SHADOW * settle * (1 - press.value * 0.8);
    return {
      opacity: Math.min(1, drop.value * 2),
      shadowOffset: { width: sh, height: sh },
      transform: [
        { translateY: (1 - drop.value) * -28 + press.value * (SHADOW - 1) },
        { translateX: press.value * (SHADOW - 1) },
        { scale: 0.92 + 0.08 * drop.value - press.value * 0.03 },
      ],
    };
  });
  const open = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const node = ref.current;
    if (!node?.measureInWindow) return onOpen(g, null);
    node.measureInWindow((x, y, w, h) => onOpen(g, w ? { x, y, w, h, color: c.bg } : null));
  };
  // The ⓘ rules button is a SIBLING laid over the tile, not a child: a button inside the tile's
  // Pressable is invalid nested <button> markup on web.
  return (
    <View style={grow ? { flexGrow: 1 } : undefined}>
    <Pressable
      onPress={open}
      onPressIn={() => (press.value = withSpring(1, { damping: 18, stiffness: 520 }))}
      onPressOut={() => (press.value = withSpring(0, { damping: 9, stiffness: 260 }))}
      style={grow ? { flexGrow: 1 } : undefined}
      accessibilityRole="button"
      accessibilityLabel={g.title}
    >
      <Animated.View
        ref={ref}
        style={[
          styles.bTile,
          grow ? { minHeight: tileHeight(units), flexGrow: 1 } : { height: tileHeight(units) },
          { backgroundColor: c.bg, shadowColor: c.shadow },
          anim,
        ]}
      >
        <Icon name={g.icon} size={big ? 36 : 28} color={c.fg} />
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
      </Animated.View>
    </Pressable>
    <Animated.View style={[styles.bRules, anim]} pointerEvents="box-none">
      <PressableScale
        style={styles.bRulesHit}
        scaleTo={0.8}
        onPress={() => onRules(g)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={fmt(copy.home.rulesA11y, { title: g.title })}
      >
        <Icon name="info" size={22} color={c.fg} />
      </PressableScale>
    </Animated.View>
    </View>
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

  const openGame = (g: GameDef, from: Launch | null = null) => {
    // Interstitials only between games (on open), frequency-capped, and never for owners.
    void maybeShowInterstitial(adsRemoved);
    if (g.needsRoster) {
      // Registered players ARE the roster: seed it and skip the per-session roster screen
      // once there are enough of them. Otherwise fall back to the quick-add roster flow.
      if (players.length >= g.minPlayers) {
        setRoster(players.map((p) => p.name));
        setLaunch(from);
        nav.go({ name: 'game', id: g.id });
      } else {
        nav.go({ name: 'roster', next: g.id });
      }
    } else {
      setLaunch(from);
      nav.go({ name: 'game', id: g.id });
    }
  };

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.grid}>
        {/* Centered title (wikirace-style): L2 pass-the-phone logo + tagline. */}
        <View style={styles.header}>
          <View style={styles.gearWrap}>
            <PressableScale onPress={() => nav.go({ name: 'settings' })} scaleTo={0.85} hitSlop={12}>
              <Icon name="settings" size={24} color={colors.text} />
            </PressableScale>
          </View>
          <Logo size={0.9} />
          <Animated.View entering={FadeIn.delay(700).duration(400)}>
            <T dim size={font.small} style={styles.headerSub}>
              {copy.brand.tagline}
            </T>
          </Animated.View>
        </View>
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
          <GameTile g={hero} units={HERO.units} ink={HERO.ink} big order={0} onOpen={openGame} onRules={setRulesFor} />
        )}
        <View style={styles.bento}>
          {COLUMNS.map((col, c) => (
            <View key={c} style={styles.bentoCol}>
              {col.map((cell, r) => {
                const g = byId[cell.id];
                if (!g) return null;
                return (
                  <View key={g.id} style={r === col.length - 1 ? styles.grow : undefined}>
                    <GameTile
                      g={g}
                      units={cell.units}
                      ink={cell.ink}
                      grow={r === col.length - 1}
                      order={1 + r * 2 + c}
                      onOpen={openGame}
                      onRules={setRulesFor}
                    />
                  </View>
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
  header: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.sm },
  headerSub: { marginTop: spacing.xs, letterSpacing: 1.5, color: colors.text },
  gearWrap: { position: 'absolute', top: 0, right: 0, zIndex: 2, padding: spacing.sm },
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
  bRules: { position: 'absolute', top: 6, right: 6, shadowOpacity: 0 },
  bRulesHit: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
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
