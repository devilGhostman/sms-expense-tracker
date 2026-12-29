import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { MethodSpend } from '../../data/model/types';
import { formatCurrency } from '../formatters';
import { AppColors, spendColor } from '../theme/tokens';

type Props = {
  items: MethodSpend[];
  colors: AppColors;
  size?: number;
};

export function MethodRing({ items, colors, size = 148 }: Props) {
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = items.reduce((acc, i) => acc + i.total, 0) || 1;

  let offset = 0;
  const segments = items.map(item => {
    const portion = item.total / total;
    const length = portion * circumference;
    const segment = {
      ...item,
      dash: `${length} ${circumference - length}`,
      offset: -offset,
      color: spendColor(item.label, item.method),
    };
    offset += length;
    return segment;
  });

  return (
    <View style={styles.wrap}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={colors.ringTrack}
            strokeWidth={stroke}
            fill="none"
          />
          <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
            {segments.map(seg => (
              <Circle
                key={seg.label}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={seg.dash}
                strokeDashoffset={seg.offset}
                strokeLinecap="butt"
                fill="none"
              />
            ))}
          </G>
        </Svg>
        <View style={[styles.center, { width: size, height: size }]}>
          <Text style={[styles.centerLabel, { color: colors.inkMuted }]}>
            Spend
          </Text>
          <Text style={[styles.centerValue, { color: colors.ink }]} numberOfLines={1}>
            {formatCurrency(total === 1 && items.length === 0 ? 0 : total)}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  centerLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  centerValue: {
    marginTop: 2,
    fontSize: 15,
    fontWeight: '700',
  },
});
