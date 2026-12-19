import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { FontFamilies } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import type { IoniconsName } from '@/src/navigation/types';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: IoniconsName;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: SegmentedControlProps<T>) {
  const { colors, radii, shadows } = useTheme();
  const { isRTL } = useLanguage();
  const [containerWidth, setContainerWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const hasInitialized = useRef(false);

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const padding = 3;
  const borderAllowance = 2;
  const innerWidth = Math.max(0, containerWidth - padding * 2 - borderAllowance);
  const segmentWidth = options.length > 0 ? innerWidth / options.length : 0;
  const prevSegmentWidth = useRef(0);

  const targetOffset =
    Platform.OS === 'web'
      ? isRTL
        ? (options.length - 1 - activeIndex) * segmentWidth
        : activeIndex * segmentWidth
      : isRTL
        ? -activeIndex * segmentWidth
        : activeIndex * segmentWidth;

  useEffect(() => {
    if (segmentWidth <= 0) return;

    const widthChanged = Math.abs(prevSegmentWidth.current - segmentWidth) > 0.5;
    prevSegmentWidth.current = segmentWidth;

    if (!hasInitialized.current || widthChanged) {
      hasInitialized.current = true;
      translateX.setValue(targetOffset);
      return;
    }

    Animated.spring(translateX, {
      toValue: targetOffset,
      speed: 24,
      bounciness: 3,
      useNativeDriver: true,
    }).start();
  }, [targetOffset, segmentWidth, translateX]);

  const handleLayout = (event: LayoutChangeEvent) => {
    setContainerWidth(event.nativeEvent.layout.width);
  };

  const handleSelect = (optionValue: T) => {
    if (optionValue === value) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    onChange(optionValue);
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.container,
        {
          backgroundColor: colors.surfaceSubtle,
          borderColor: colors.border,
          borderRadius: radii.md,
          padding,
        },
        style,
      ]}
    >
      {segmentWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.indicator,
            shadows.sm,
            Platform.OS === 'web' ? { left: padding } : { start: padding },
            {
              width: segmentWidth,
              top: padding,
              bottom: padding,
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              borderRadius: radii.sm + 1,
              transform: [{ translateX }],
            },
          ]}
        />
      )}

      {options.map((option) => {
        const isActive = option.value === value;
        const textColor = isActive ? colors.text : colors.textSecondary;
        const isCompact = options.length >= 4;

        return (
          <Pressable
            key={option.value}
            onPress={() => handleSelect(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            style={[styles.segment, isCompact && styles.segmentCompact]}
          >
            {option.icon ? (
              <Ionicons
                name={option.icon}
                size={isCompact ? 13 : 15}
                color={textColor}
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                isCompact && styles.labelCompact,
                {
                  color: textColor,
                  fontFamily: isActive
                    ? FontFamilies.bodySemiBold
                    : FontFamilies.bodyMedium,
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    zIndex: 1,
  },
  segmentCompact: {
    gap: 3,
    paddingHorizontal: 4,
  },
  label: {
    fontSize: 13,
  },
  labelCompact: {
    fontSize: 11.5,
  },
});
