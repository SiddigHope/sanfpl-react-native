import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { TabularNums, getPositionColors } from '@/constants/theme';
import { useTheme } from '@/src/context/ThemeContext';
import type { IoniconsName } from '@/src/navigation/types';

function resolvePositionCode(position: string | number): string {
  if (typeof position === 'number') {
    return ['GK', 'DEF', 'MID', 'FWD'][position - 1] ?? '';
  }
  const upper = String(position).trim().toUpperCase();
  if (upper === 'GKP') return 'GK';
  return upper;
}

export interface PositionBadgeProps {
  position: string | number;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const PositionBadge: React.FC<PositionBadgeProps> = ({
  position,
  compact = false,
  style,
}) => {
  const { colors, radii } = useTheme();
  const code = resolvePositionCode(position);
  if (!code) return null;

  const posColors = getPositionColors(code, colors);

  return (
    <View
      style={[
        styles.positionBadge,
        compact ? styles.positionCompact : styles.positionDefault,
        {
          backgroundColor: posColors.background,
          borderRadius: radii.xs,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.positionText,
          compact && styles.positionTextCompact,
          { color: posColors.text },
        ]}
      >
        {code}
      </Text>
    </View>
  );
};

export interface CaptainBadgeProps {
  type: 'C' | 'V';
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export const CaptainBadge: React.FC<CaptainBadgeProps> = ({
  type,
  size = 18,
  style,
}) => {
  const { colors } = useTheme();
  const isCaptain = type === 'C';

  return (
    <View
      style={[
        styles.captainBadge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: isCaptain ? colors.captain : colors.viceCaptain,
          borderColor: colors.surface,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.captainText,
          {
            fontSize: Math.max(9, Math.round(size * 0.56)),
            color: isCaptain ? colors.captainText : colors.viceCaptainText,
          },
        ]}
      >
        {type}
      </Text>
    </View>
  );
};

export interface AvailabilityFlagProps {
  status?: string;
  chance?: number | null;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const AvailabilityFlag: React.FC<AvailabilityFlagProps> = ({
  status,
  chance,
  compact = false,
  style,
}) => {
  const { colors, radii } = useTheme();
  const normalized = status?.toLowerCase();

  if (!normalized || normalized === 'a') {
    return null;
  }

  let iconName: IoniconsName = 'alert-circle';
  let tint = colors.warning;
  let softBg = colors.warningSoft;

  if (normalized === 'i') {
    iconName = 'medkit';
    tint = colors.danger;
    softBg = colors.dangerSoft;
  } else if (normalized === 's') {
    iconName = 'ban';
    tint = colors.danger;
    softBg = colors.dangerSoft;
  } else if (normalized === 'u' || normalized === 'n') {
    iconName = 'close-circle';
    tint = colors.textMuted;
    softBg = colors.surfaceSubtle;
  }

  if (compact) {
    return (
      <View
        style={[
          styles.flagCompact,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
          style,
        ]}
      >
        <Ionicons name={iconName} size={11} color={tint} />
      </View>
    );
  }

  const label =
    typeof chance === 'number' && chance < 100
      ? `${chance}%`
      : normalized === 'i'
        ? 'INJ'
        : normalized === 's'
          ? 'SUS'
          : normalized === 'd'
            ? 'DBT'
            : 'OUT';

  return (
    <View
      style={[
        styles.flagFull,
        {
          backgroundColor: softBg,
          borderRadius: radii.xs,
        },
        style,
      ]}
    >
      <Ionicons name={iconName} size={12} color={tint} />
      <Text style={[styles.flagText, TabularNums, { color: tint }]}>{label}</Text>
    </View>
  );
};

export interface PriceDeltaBadgeProps {
  direction: 'rise' | 'fall' | 'neutral';
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export const PriceDeltaBadge: React.FC<PriceDeltaBadgeProps> = ({
  direction,
  label,
  style,
}) => {
  const { colors, radii } = useTheme();

  const iconName: IoniconsName =
    direction === 'rise'
      ? 'trending-up'
      : direction === 'fall'
        ? 'trending-down'
        : 'remove';

  const color =
    direction === 'rise'
      ? colors.priceRise
      : direction === 'fall'
        ? colors.priceFall
        : colors.textMuted;

  const backgroundColor =
    direction === 'rise'
      ? colors.priceRiseSoft
      : direction === 'fall'
        ? colors.priceFallSoft
        : colors.surfaceSubtle;

  return (
    <View
      style={[
        styles.priceDeltaBadge,
        {
          backgroundColor,
          borderRadius: radii.pill,
        },
        style,
      ]}
    >
      <Ionicons name={iconName} size={14} color={color} />
      {label ? (
        <Text style={[styles.priceDeltaText, TabularNums, { color }]}>{label}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  positionBadge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionDefault: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  positionCompact: {
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  positionText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  positionTextCompact: {
    fontSize: 9,
  },
  captainBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  captainText: {
    fontWeight: '800',
  },
  flagCompact: {
    width: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flagFull: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  flagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  priceDeltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  priceDeltaText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
