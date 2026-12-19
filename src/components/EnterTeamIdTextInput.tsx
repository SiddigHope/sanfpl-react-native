import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import { useFPLStore } from '../stores/fplStore';
import { TEAM_ID_STORAGE_KEY } from '../utils/userTeamSync';
import { ScalePressable } from './ui';

const DEMO_TEAM_ID = '1565727';

export interface EnterTeamIdTextInputProps {
  compact?: boolean;
  onLinked?: () => void;
}

export default function EnterTeamIdTextInput({
  compact = false,
  onLinked,
}: EnterTeamIdTextInputProps) {
  const { t, isRTL } = useLanguage();
  const { colors, radii, shadows, typography } = useTheme();
  const { teamId, setTeamId } = useFPLStore();
  const [inputTeamId, setInputTeamId] = useState(teamId || '');
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    setInputTeamId(teamId || '');
  }, [teamId]);

  const handleTeamIdSubmit = async () => {
    const trimmed = inputTeamId.trim();
    if (trimmed) {
      await AsyncStorage.setItem(TEAM_ID_STORAGE_KEY, trimmed);
      setTeamId(trimmed);
      onLinked?.();
    }
  };

  const handleLoadDemo = async () => {
    setInputTeamId(DEMO_TEAM_ID);
    await AsyncStorage.setItem(TEAM_ID_STORAGE_KEY, DEMO_TEAM_ID);
    setTeamId(DEMO_TEAM_ID);
    onLinked?.();
  };

  return (
    <View
      style={
        compact
          ? styles.compactWrapper
          : [styles.wrapper, { backgroundColor: colors.background }]
      }
    >
      <View
        style={[
          compact ? styles.compactCard : styles.card,
          compact ? shadows.sm : shadows.md,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <View
          style={[
            compact ? styles.compactIconWrap : styles.iconWrap,
            {
              backgroundColor: colors.primarySoft,
              borderRadius: radii.pill,
            },
          ]}
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={compact ? 22 : 28}
            color={colors.primary}
          />
        </View>

        <Text
          style={[
            compact ? typography.h3 : typography.h2,
            styles.title,
            { color: colors.text },
          ]}
        >
          {t('link_your_team_title')}
        </Text>

        <Text
          style={[
            typography.caption,
            styles.subtitle,
            { color: colors.textSecondary, writingDirection: isRTL ? 'rtl' : 'ltr' },
          ]}
        >
          {t('link_your_team_sub')}
        </Text>

        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: isFocused ? colors.primary : colors.border,
              borderWidth: isFocused ? 1.5 : 1,
              borderRadius: radii.md,
            },
          ]}
        >
          <Ionicons name="id-card-outline" size={18} color={colors.textMuted} />
          <TextInput
            style={[
              styles.input,
              TabularNums,
              { color: colors.text, writingDirection: isRTL ? 'rtl' : 'ltr' },
            ]}
            value={inputTeamId}
            onChangeText={setInputTeamId}
            keyboardType="numeric"
            placeholder={t('team_id_placeholder')}
            placeholderTextColor={colors.textMuted}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            onSubmitEditing={handleTeamIdSubmit}
            returnKeyType="done"
          />
        </View>

        <ScalePressable
          onPress={handleTeamIdSubmit}
          disabled={!inputTeamId.trim()}
          haptic="light"
          style={styles.buttonWrap}
        >
          <View
            style={[
              compact ? styles.compactSubmitButton : styles.submitButton,
              {
                backgroundColor: inputTeamId.trim()
                  ? colors.primary
                  : colors.surfaceMuted,
                borderRadius: radii.md,
              },
            ]}
          >
            <Text
              style={[
                typography.bodySemibold,
                {
                  color: inputTeamId.trim()
                    ? colors.primaryText
                    : colors.textMuted,
                },
              ]}
            >
              {t('load_team')}
            </Text>
            <Ionicons
              name={isRTL ? 'arrow-back' : 'arrow-forward'}
              size={18}
              color={inputTeamId.trim() ? colors.primaryText : colors.textMuted}
            />
          </View>
        </ScalePressable>

        <ScalePressable
          onPress={handleLoadDemo}
          haptic="selection"
          style={styles.buttonWrap}
        >
          <View
            style={[
              styles.demoButton,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <Ionicons name="sparkles-outline" size={16} color={colors.primary} />
            <Text style={[typography.captionMedium, { color: colors.primary }]}>
              {t('try_demo_team')}
            </Text>
          </View>
        </ScalePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  compactWrapper: {
    width: '100%',
  },
  card: {
    width: '100%',
    maxWidth: 440,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  compactCard: {
    width: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  compactIconWrap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    marginBottom: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    height: 46,
    paddingHorizontal: 14,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    height: '100%',
  },
  buttonWrap: {
    width: '100%',
    marginTop: 2,
  },
  submitButton: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  compactSubmitButton: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  demoButton: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
