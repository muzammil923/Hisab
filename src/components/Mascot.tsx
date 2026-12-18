import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../theme';

/**
 * Hisab mascot — the lime face app icon (chosen 18 Dec 2026):
 * dot eye, winking dash, smile looping up like the leg of ₹.
 */
export function Mascot({ size = 44, round = true }: { size?: number; round?: boolean }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: round ? size / 2 : size * 0.28,
        backgroundColor: colors.lime,
        overflow: 'hidden',
      }}
      accessibilityLabel="Hisab mascot"
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={37.1} cy={41} r={5.7} fill="#050505" />
        <Rect
          x={51.8}
          y={35.9}
          width={14.8}
          height={6.2}
          fill="#050505"
          transform="rotate(-4.9 59.2 39)"
        />
        <Path
          d="M33.2 56.2 C38.5 65 47 67.2 54.5 63.8 C62.5 60.2 68.2 53.5 65 48.2 C62.5 44.2 58 45.2 56.2 52 C55 57.5 54.5 62.5 52 64.5"
          stroke="#050505"
          strokeWidth={5.7}
          strokeLinecap="butt"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}
