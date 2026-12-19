import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { TabularNums, getFdrColors } from '@/constants/theme';
import { useTheme } from '@/src/context/ThemeContext';

export interface FdrPillProps {
  difficulty: number;
  label?: string;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}

export const FdrPill: React.FC<FdrPillProps> = ({
  difficulty,
  label,
  size = 'md',
  style,
}) => {
  const { colors, radii } = useTheme();
  const fdr = getFdrColors(difficulty, colors);

  return (
    <View
      style={[
        styles.pill,
        size === 'sm' ? styles.pillSm : styles.pillMd,
        {
          backgroundColor: fdr.background,
          borderColor: fdr.border,
          borderRadius: radii.xs,
        },
        style,
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.text,
          size === 'sm' ? styles.textSm : styles.textMd,
          TabularNums,
          { color: fdr.text },
        ]}
      >
        {label ?? String(difficulty)}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillSm: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 24,
  },
  pillMd: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 30,
  },
  text: {
    fontWeight: '700',
  },
  textSm: {
    fontSize: 10,
    lineHeight: 13,
  },
  textMd: {
    fontSize: 12,
    lineHeight: 15,
  },
});
