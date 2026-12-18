import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme';

/**
 * Hisu — Hisab's mascot and USP (chosen 18 Dec 2026).
 * The lime wink-face with a rupee-loop smile from the app icon,
 * redrawn as clean SVG so every expression shares the same DNA:
 * lime face, thick black strokes, no binary assets.
 * Brand guide: docs/MASCOT.md. One Hisu per screen, always.
 */
export type HisuExpression =
  | 'happy'
  | 'celebrating'
  | 'worried'
  | 'sleeping'
  | 'thinking'
  | 'coin';

const INK = '#050505';
const STROKE = 5.7;

function Face({ expression }: { expression: HisuExpression }) {
  switch (expression) {
    case 'celebrating':
      return (
        <>
          <Path d="M27 43 Q36.5 33.5 46 43" stroke={INK} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
          <Path d="M55 43 Q64.5 33.5 74 43" stroke={INK} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
          <Path d="M33 55 Q50.5 74 68 55 Q50.5 63.5 33 55 Z" fill={INK} />
          <Path d="M43 63.5 Q50.5 69.5 58 63.5 Q50.5 66.5 43 63.5 Z" fill="#FF8FA3" />
          <Circle cx={20} cy={30} r={2.6} fill={INK} />
          <Circle cx={82} cy={34} r={2.6} fill={INK} />
        </>
      );
    case 'worried':
      return (
        <>
          <Rect x={28} y={29} width={15} height={5.4} fill={INK} transform="rotate(14 35.5 31.7)" />
          <Rect x={57} y={29} width={15} height={5.4} fill={INK} transform="rotate(-14 64.5 31.7)" />
          <Circle cx={36.5} cy={44} r={4.6} fill={INK} />
          <Circle cx={64.5} cy={44} r={4.6} fill={INK} />
          <Path d="M40 64 Q46 60.5 50.5 64 Q55 67.5 61 64" stroke={INK} strokeWidth={4.6} strokeLinecap="round" fill="none" />
          <Path d="M82 24 C86 30 88.5 34 88.5 37.5 A6.5 6.5 0 1 1 75.5 37.5 C75.5 34 78 30 82 24 Z" fill="#6EC6F5" />
        </>
      );
    case 'sleeping':
      return (
        <>
          <Path d="M27 41 Q36.5 48.5 46 41" stroke={INK} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
          <Path d="M55 41 Q64.5 48.5 74 41" stroke={INK} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
          <Path d="M41 59 Q50.5 65.5 60 59" stroke={INK} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
          <Circle cx={27} cy={57} r={4.4} fill="#FFB3C1" opacity={0.85} />
          <SvgText x={74} y={30} fontSize={15} fontWeight="800" fill={INK}>
            z
          </SvgText>
          <SvgText x={83} y={20} fontSize={11} fontWeight="800" fill={INK}>
            z
          </SvgText>
        </>
      );
    case 'thinking':
      return (
        <>
          <Circle cx={37.1} cy={41} r={5.7} fill={INK} />
          <Rect x={51.8} y={35.9} width={14.8} height={6.2} fill={INK} transform="rotate(-4.9 59.2 39)" />
          <Path
            d="M36 58 C41 64.5 48.5 66 54.5 63 C60.5 60 64.5 54.5 62 50.5 C60 47.2 56.5 48.2 55.2 53.5"
            stroke={INK}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Circle cx={80} cy={27} r={7.5} fill="#FFD94D" />
          <Rect x={76.8} y={33.5} width={6.4} height={4.6} rx={1.6} fill={INK} />
          <Path d="M80 14 V10 M70 18 L67.5 15 M90 18 L92.5 15" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
        </>
      );
    case 'coin':
      return (
        <>
          <Circle cx={35} cy={34} r={6.2} fill={INK} />
          <Path
            d="M54 36 Q62 29 70 36"
            stroke={INK}
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M31 48 C36 56 44 58.5 51 55.5 C58.5 52.5 63 46.5 60.5 41.5 C58.5 38 54.5 39 53 45"
            stroke={INK}
            strokeWidth={STROKE}
            strokeLinecap="butt"
            strokeLinejoin="round"
            fill="none"
          />
          <Circle cx={50} cy={76} r={20} fill="#FFC93C" stroke="#E8A90C" strokeWidth={3} />
          <SvgText x={50} y={84} fontSize={23} fontWeight="800" fill={INK} textAnchor="middle">
            ₹
          </SvgText>
        </>
      );
    case 'happy':
    default:
      return (
        <>
          <Circle cx={37.1} cy={41} r={5.7} fill={INK} />
          <Rect x={51.8} y={35.9} width={14.8} height={6.2} fill={INK} transform="rotate(-4.9 59.2 39)" />
          <Path
            d="M33.2 56.2 C38.5 65 47 67.2 54.5 63.8 C62.5 60.2 68.2 53.5 65 48.2 C62.5 44.2 58 45.2 56.2 52 C55 57.5 54.5 62.5 52 64.5"
            stroke={INK}
            strokeWidth={STROKE}
            strokeLinecap="butt"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );
  }
}

export function Mascot({
  size = 44,
  round = false,
  expression = 'happy',
  arms = false,
  tint = colors.lime,
}: {
  size?: number;
  /** Mockup Hisu is a rounded square; round only for tiny avatars. */
  round?: boolean;
  expression?: HisuExpression;
  /** Full character with arms + feet, for celebration moments. */
  arms?: boolean;
  /** Face fill; onboarding mockup uses a more saturated lime. */
  tint?: string;
}) {
  if (arms) {
    const w = size * 1.35;
    return (
      <View
        style={{ width: w, height: size * 1.18 }}
        accessibilityLabel={`Hisu, Hisab's mascot, ${expression}`}
      >
        <Svg width={w} height={size * 1.18} viewBox="-18 -4 136 118">
          <Path d="M14 58 Q-6 44 -10 26 Q-2 20 6 30 Q14 42 20 50 Z" fill={tint} />
          <Path d="M86 58 Q106 44 110 26 Q102 20 94 30 Q86 42 80 50 Z" fill={tint} />
          <Rect x={30} y={98} width={13} height={13} rx={5} fill={INK} />
          <Rect x={58} y={98} width={13} height={13} rx={5} fill={INK} />
          <Rect x={8} y={6} width={84} height={94} rx={26} fill={tint} />
          <Face expression={expression} />
        </Svg>
      </View>
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : size * 0.3,
        backgroundColor: tint,
        overflow: 'hidden',
      }}
      accessibilityLabel={`Hisu, Hisab's mascot, ${expression}`}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Face expression={expression} />
      </Svg>
    </View>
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
