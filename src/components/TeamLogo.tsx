import teams from '@/assets/teams';
import { Image, type ImageStyle } from 'expo-image';
import React, { useEffect } from 'react';
import {
  Platform,
  StyleSheet,
  type DimensionValue,
  type StyleProp,
} from 'react-native';
import ImageColors from 'react-native-image-colors';

const TEAM_BADGES = teams as Record<string, any>;

export interface TeamLogoProps {
  code?: string | number;
  size?: number;
  width?: DimensionValue;
  height?: DimensionValue;
  calculateColor?: boolean;
  alt?: boolean;
  setColor?: (color: string) => void;
  style?: StyleProp<ImageStyle>;
}

const TeamLogo: React.FC<TeamLogoProps> = ({
  code = 'DEFAULT',
  size = 40,
  width,
  height,
  calculateColor = false,
  setColor,
  alt = false,
  style,
}) => {
  const logoUrl = `https://resources.premierleague.com/premierleague25/badges/${code}.png`;
  const logoUrlAlt = `https://resources.premierleague.com/premierleague25/badges-alt/${code}.png`;

  useEffect(() => {
    if (!calculateColor || !setColor || Platform.OS === 'web') {
      return;
    }

    let isMounted = true;

    const getColors = async () => {
      try {
        const result = await ImageColors.getColors(logoUrl, {
          fallback: '#1E293B',
          cache: true,
          key: logoUrl,
        });

        if (!isMounted) return;

        if (result.platform === 'android') {
          setColor(result.dominant);
        } else if (result.platform === 'ios') {
          setColor(result.primary);
        } else {
          setColor(result.dominant);
        }
      } catch (error) {
        console.warn('Color extraction failed', error);
      }
    };

    getColors();

    return () => {
      isMounted = false;
    };
  }, [logoUrl, calculateColor, setColor]);

  const logoSource =
    typeof code === 'string'
      ? TEAM_BADGES[code] || TEAM_BADGES.DEFAULT
      : { uri: alt ? logoUrlAlt : logoUrl };

  const logoWidth = width ?? size;
  const logoHeight = height ?? size;

  return (
    <Image
      source={logoSource}
      style={[styles.logo, { width: logoWidth, height: logoHeight }, style]}
      contentFit="contain"
      transition={150}
    />
  );
};

const styles = StyleSheet.create({
  logo: {
    borderRadius: 6,
  },
});

export default TeamLogo;
