import { Ionicons } from '@expo/vector-icons';
import { Image, type ImageStyle } from 'expo-image';
import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
} from 'react-native';
import { useTheme } from '@/src/context/ThemeContext';

export interface TeamShirtProps {
  image?: string | number;
  size?: number;
  width?: DimensionValue;
  height?: DimensionValue;
  style?: StyleProp<ImageStyle>;
}

const TeamShirt: React.FC<TeamShirtProps> = ({
  image,
  size = 40,
  width,
  height,
  style,
}) => {
  const { colors, radii } = useTheme();
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [image]);

  const resolvedWidth = width ?? size;
  const resolvedHeight = height ?? size;

  if (!image || hasError) {
    const iconSize =
      typeof resolvedWidth === 'number'
        ? Math.max(16, Math.round(resolvedWidth * 0.55))
        : 22;

    return (
      <View
        style={[
          styles.fallback,
          {
            width: resolvedWidth,
            height: resolvedHeight,
            borderRadius: radii.xs,
          },
        ]}
      >
        <Ionicons name="shirt-outline" size={iconSize} color={colors.textMuted} />
      </View>
    );
  }

  return (
    <Image
      source={{
        uri: `https://fantasy.premierleague.com/dist/img/shirts/standard/shirt_${image}-110.png`,
      }}
      style={[
        styles.shirt,
        {
          width: resolvedWidth,
          height: resolvedHeight,
          borderRadius: radii.xs,
        },
        style,
      ]}
      contentFit="contain"
      transition={150}
      onError={() => setHasError(true)}
    />
  );
};

const styles = StyleSheet.create({
  shirt: {
    overflow: 'hidden',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default TeamShirt;
