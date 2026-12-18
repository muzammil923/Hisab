import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { MASCOT_ASSETS } from '../mascotAssets';
import { colors } from '../theme';

/**
 * Hisu — Hisab's mascot and USP (chosen 18 Dec 2026).
 * Glossy 3D rounded-square character matching Muzammil's mockup
 * artwork exactly: saturated lime body with soft shading, thick
 * black dot eye + wink, rupee-loop smile, arms and black feet.
 * Rendered from embedded transparent WebP assets
 * (src/mascotAssets.ts) so every placement — onboarding,
 * dashboard, udhaar, success, profile, PIN, empty states —
 * shows the same character as the mockup. One Hisu per screen.
 */
export type HisuExpression =
  | 'happy'
  | 'celebrating'
  | 'worried'
  | 'sleeping'
  | 'thinking'
  | 'coin';

/** Width/height of each pose artwork, so nothing stretches. */
const ASPECT: Record<HisuExpression, number> = {
  happy: 0.97,
  celebrating: 1.16,
  worried: 1.1,
  sleeping: 0.8,
  thinking: 0.82,
  coin: 0.98,
};

export function Mascot({
  size = 44,
  expression = 'happy',
  arms = false,
}: {
  size?: number;
  /** Kept for API compatibility; the 3D artwork is always full-body. */
  round?: boolean;
  expression?: HisuExpression;
  /** Celebration framing: slightly larger, arms-up pose. */
  arms?: boolean;
  /** Kept for API compatibility; artwork carries its own lime. */
  tint?: string;
}) {
  const pose: HisuExpression =
    arms && expression === 'happy' ? 'celebrating' : expression;
  const height = size * (arms ? 1.14 : 1.1);
  const width = height * ASPECT[pose];
  return (
    <Image
      source={{ uri: MASCOT_ASSETS[pose] }}
      style={{ width, height }}
      resizeMode="contain"
      accessibilityLabel={`Hisu, Hisab's mascot, ${pose}`}
    />
  );
}

/** One-line Hisu speech row: mascot + short line. */
export function HisuSays({
  line,
  expression = 'happy',
  size = 40,
  tone = 'light',
}: {
  line: string;
  expression?: HisuExpression;
  size?: number;
  tone?: 'light' | 'ink';
}) {
  return (
    <View style={styles.row}>
      <Mascot size={size} expression={expression} />
      <View
        style={[
          styles.bubble,
          tone === 'ink' ? styles.bubbleInk : styles.bubbleLight,
        ]}
      >
        <Text
          style={[
            styles.line,
            tone === 'ink' ? styles.lineInk : styles.lineLight,
          ]}
        >
          {line}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bubble: {
    flex: 1,
    borderRadius: 16,
    borderBottomLeftRadius: 5,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  bubbleLight: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleInk: { backgroundColor: colors.ink },
  line: { fontSize: 12.5, fontWeight: '700', lineHeight: 17 },
  lineLight: { color: colors.text },
  lineInk: { color: '#FFFFFF' },
});
