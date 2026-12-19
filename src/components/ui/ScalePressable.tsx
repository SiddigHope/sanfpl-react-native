import * as Haptics from 'expo-haptics';
import React, { useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

export interface ScalePressableProps extends Omit<PressableProps, 'style'> {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  scaleTo?: number;
  haptic?: 'none' | 'selection' | 'light' | 'medium';
}

export const ScalePressable: React.FC<ScalePressableProps> = ({
  children,
  style,
  contentStyle,
  scaleTo = 0.97,
  haptic = 'none',
  disabled,
  onPressIn,
  onPressOut,
  onPress,
  ...rest
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const triggerHaptic = () => {
    if (Platform.OS === 'web' || haptic === 'none' || disabled) return;
    if (haptic === 'selection') {
      Haptics.selectionAsync().catch(() => {});
    } else if (haptic === 'light') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } else if (haptic === 'medium') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
  };

  const handlePressIn = (e: GestureResponderEvent) => {
    if (!disabled) {
      Animated.spring(scaleAnim, {
        toValue: scaleTo,
        speed: 50,
        bounciness: 4,
        useNativeDriver: true,
      }).start();
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: GestureResponderEvent) => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      speed: 50,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
    onPressOut?.(e);
  };

  const handlePress = (e: GestureResponderEvent) => {
    triggerHaptic();
    onPress?.(e);
  };

  return (
    <Pressable
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={style}
      {...rest}
    >
      <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, contentStyle]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};
