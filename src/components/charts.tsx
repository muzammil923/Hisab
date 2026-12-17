import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, Pattern, Polyline, Rect } from 'react-native-svg';
import { colors } from '../theme';

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

/** Lime budget ring (68% OF BUDGET) for the dashboard hero card. */
export function BudgetRing({ percent = 68 }: { percent?: number }) {
  const pct = clamp(Math.round(percent), 0, 100);
  const r = 38;
  const circumference = 2 * Math.PI * r;
  return (
    <View style={{ width: 92, height: 92 }}>
      <Svg width={92} height={92} viewBox="0 0 92 92">
        <Circle
          cx={46}
          cy={46}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth={10}
        />
        <Circle
          cx={46}
          cy={46}
          r={r}
          fill="none"
          stroke={colors.lime}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct / 100)}
          rotation={-90}
          origin="46,46"
        />
      </Svg>
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ color: '#FFF', fontSize: 16, fontWeight: '800' }}>
          {pct}%
        </Text>
        <Text
          style={{
            color: 'rgba(255,255,255,0.62)',
            fontSize: 8.5,
            fontWeight: '700',
            letterSpacing: 0.5,
          }}
        >
          OF BUDGET
        </Text>
      </View>
    </View>
  );
}

/** Filled sparkline with end dot, as in the stat tiles. */
export function Sparkline({
  points,
  stroke,
  fill,
  dot,
}: {
  points: number[];
  stroke: string;
  fill: string;
  dot: string;
}) {
  const w = 120;
  const h = 32;
  const safe = (points ?? []).map((p) => (Number.isFinite(p) ? p : 0));
  // Fewer than 2 points: draw a flat line across the tile.
  const pts = safe.length >= 2 ? safe : [safe[0] ?? 0, safe[0] ?? 0];
  const max = Math.max(...pts);
  const min = Math.min(...pts);
  const range = max - min;
  const coords = pts.map((p, i) => {
    const x = (i / (pts.length - 1)) * w;
    // All-equal points sit mid-height instead of collapsing to the floor.
    const y =
      range <= 0 ? h / 2 : h - 4 - ((p - min) / range) * (h - 10);
    return [x, y] as const;
  });
  const line = coords.map(([x, y]) => `${x},${y}`).join(' ');
  const area = `0,${h} ${line} ${w},${h}`;
  const [lastX, lastY] = coords[coords.length - 1];
  return (
    <Svg width="100%" height={32} viewBox={`0 0 ${w} ${h}`}>
      <Polyline points={area} fill={fill} stroke="none" />
      <Polyline
        points={line}
        fill="none"
        stroke={stroke}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={Math.max(3.4, lastX - 2)} cy={lastY} r={3.4} fill={dot} />
    </Svg>
  );
}

const DEFAULT_HEIGHTS = [38, 56, 74, 92, 64, 82, 48];
const DEFAULT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * Weekly Overview bars, tallest bar hatched, second-tallest white,
 * the rest translucent. Pass real `values` (any length, typically 7)
 * and matching `labels`; heights scale to the max value with an 8% floor.
 * With no props it renders the original mockup bars.
 */
export function WeekBars({
  values,
  labels,
}: {
  values?: number[];
  labels?: string[];
} = {}) {
  const hasValues = Array.isArray(values) && values.length > 0;
  const vals =
    Array.isArray(values) && values.length > 0
      ? values.map((v) => Math.max(0, Number.isFinite(v) ? v : 0))
      : DEFAULT_HEIGHTS;
  const days =
    labels && labels.length === vals.length
      ? labels
      : hasValues
        ? vals.map((_, i) => DEFAULT_DAYS[i % 7])
        : DEFAULT_DAYS;

  const max = Math.max(...vals, 0);
  const heights = vals.map((v) =>
    max > 0 ? Math.max(8, (v / max) * 100) : 8,
  );
  // Rank bars: tallest hatched, second white, rest translucent.
  const order = vals
    .map((v, i) => ({ v, i }))
    .sort((a, b) => b.v - a.v)
    .map((o) => o.i);
  const tallest = order[0];
  const second = order[1];

  const w = 320;
  const h = 64;
  const gap = 8;
  const barW = (w - (vals.length - 1) * gap) / vals.length;
  return (
    <View>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        <Defs>
          <Pattern
            id="hatch"
            patternUnits="userSpaceOnUse"
            width={7}
            height={7}
            patternTransform="rotate(45)"
          >
            <Rect width={7} height={7} fill="rgba(255,255,255,0.45)" />
            <Line x1={0} y1={0} x2={0} y2={7} stroke="#FFFFFF" strokeWidth={3} />
          </Pattern>
        </Defs>
        {heights.map((pct, i) => {
          const barH = (pct / 100) * h;
          const fill =
            i === tallest
              ? 'url(#hatch)'
              : i === second
                ? '#FFFFFF'
                : 'rgba(255,255,255,0.5)';
          return (
            <Rect
              key={`${days[i]}-${i}`}
              x={i * (barW + gap)}
              y={h - barH}
              width={barW}
              height={barH}
              rx={Math.min(7, barW / 2)}
              fill={fill}
            />
          );
        })}
      </Svg>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: 7,
        }}
      >
        {days.map((d, i) => (
          <Text
            key={`${d}-${i}`}
            style={{
              fontSize: 10,
              fontWeight: '800',
              color: '#1D3D0D',
              width: `${100 / days.length}%`,
              textAlign: 'center',
            }}
          >
            {d}
          </Text>
        ))}
      </View>
    </View>
  );
}
