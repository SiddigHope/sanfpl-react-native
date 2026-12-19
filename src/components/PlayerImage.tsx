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

export interface PlayerImageProps {
  image?: string | number;
  size?: number;
  width?: DimensionValue;
  height?: DimensionValue;
  borderRadius?: number;
  marginRight?: number;
  style?: StyleProp<ImageStyle>;
}

const PlayerImage: React.FC<PlayerImageProps> = ({
  image,
  size = 40,
  width,
  height,
  borderRadius,
  marginRight,
  style,
}) => {
  const { colors, radii } = useTheme();
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [image]);

  const resolvedWidth = width ?? size;
  const resolvedHeight = height ?? size;
  const resolvedRadius = borderRadius ?? radii.sm;

  if (!image || hasError) {
    const iconSize =
      typeof resolvedWidth === 'number'
        ? Math.max(16, Math.round(resolvedWidth * 0.48))
        : 20;

    return (
      <View
        style={[
          styles.fallback,
          {
            width: resolvedWidth,
            height: resolvedHeight,
            borderRadius: resolvedRadius,
            marginRight,
            backgroundColor: colors.surfaceSubtle,
            borderColor: colors.border,
          },
        ]}
      >
        <Ionicons name="person" size={iconSize} color={colors.textMuted} />
      </View>
    );
  }

  return (
    <Image
      source={{
        uri: `https://resources.premierleague.com/premierleague25/photos/players/110x140/${image}.png`,
      }}
      style={[
        {
          width: resolvedWidth,
          height: resolvedHeight,
          borderRadius: resolvedRadius,
          marginRight,
        },
        style,
      ]}
      contentFit="contain"
      transition={180}
      onError={() => setHasError(true)}
    />
  );
};

const styles = StyleSheet.create({
  fallback: {
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

export default PlayerImage;
