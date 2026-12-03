import React, { useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { GameFrame } from '@/components/GameFrame';
import { T, Button, Pill, RuleCard } from '@/components/ui';
import { enterItem, Stamp } from '@/components/motion';
import { spacing, font, colors } from '@/theme/theme';
import { YAMANOTE_THEMES, YAMANOTE_HINTS } from '@/data/yamanoteThemes';
import { useAppState } from '@/state/AppState';
import { PenaltyReveal } from './PenaltyReveal';
import { TopicsModal } from './TopicsModal';
import { copy } from '@/content/copy';

// 山手線ゲーム (anchor): draw a theme, players answer in turn to a rhythm.
// The app is the referee/theme source; play happens verbally. Loser → 罰ゲーム.
export function YamanoteGame() {
  const { customTopics } = useAppState();
  const [theme, setTheme] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const [showTopics, setShowTopics] = useState(false);
  const [showHint, setShowHint] = useState(false);

  // Built-in お題 plus any the group has added (their own + shared community ones live here).
  const pool = useMemo(
    () => Array.from(new Set([...YAMANOTE_THEMES, ...customTopics])),
    [customTopics]
  );

  const hints = theme ? YAMANOTE_HINTS[theme] : undefined;

  const draw = () => {
    setLost(false);
    setShowHint(false);
    setTheme(pool[Math.floor(Math.random() * pool.length)]);
  };

  return (
    <GameFrame title={copy.yamanote.title}>
      <View style={{ alignItems: 'center', gap: spacing.lg }}>
        {theme == null ? (
          <>
            <RuleCard>
              <T dim style={{ textAlign: 'center' }}>
                {copy.yamanote.intro}
              </T>
            </RuleCard>
            <Button title={copy.yamanote.draw} kind="accent" onPress={draw} />
            <Button
              title={copy.yamanote.addTopics}
              kind="ghost"
              onPress={() => setShowTopics(true)}
            />
          </>
        ) : (
          <>
            <T
              dim
              size={11}
              style={{ color: colors.accent, letterSpacing: 2, textTransform: 'uppercase' }}
            >
              {copy.yamanote.topicLabel}
            </T>
            <Stamp key={theme} trigger={theme}>
              <T display size={font.title} style={{ textAlign: 'center' }}>
                {theme}
              </T>
            </Stamp>

            {/* ヒント: reveals a few example answers to un-stick the table. Built-in お題 only. */}
            {hints && hints.length > 0 && (
              showHint ? (
                <View style={styles.hintBox}>
                  {hints.map((ex, i) => (
                    <Animated.View key={ex} entering={enterItem(i)}>
                      <Pill>{ex}</Pill>
                    </Animated.View>
                  ))}
                </View>
              ) : (
                <Button
                  title={copy.yamanote.hint}
                  kind="ghost"
                  icon="bulb"
                  onPress={() => setShowHint(true)}
                />
              )
            )}

            {!lost ? (
              <View style={{ gap: spacing.sm, width: '100%' }}>
                <Button title={copy.yamanote.loserDetected} onPress={() => setLost(true)} />
                <Button title={copy.yamanote.nextTopic} kind="ghost" onPress={draw} />
              </View>
            ) : (
              <View style={{ gap: spacing.sm, width: '100%' }}>
                <PenaltyReveal loserLabel={copy.yamanote.loserLabel} />
                <Button title={copy.yamanote.nextTopic} kind="accent" onPress={draw} />
              </View>
            )}
          </>
        )}
      </View>
      <TopicsModal visible={showTopics} onClose={() => setShowTopics(false)} />
    </GameFrame>
  );
}

const styles = StyleSheet.create({
  hintBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    maxWidth: 300,
  },
});
