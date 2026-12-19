import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { TabularNums, type ThemeMode } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import EnterTeamIdTextInput from '../components/EnterTeamIdTextInput';
import {
  ScalePressable,
  SectionHeader,
  SegmentedControl,
  type SegmentedOption,
} from '../components/ui';
import {
  requestNotificationPermissions,
  sendTestNotification,
} from '../services/notificationService';
import { useFPLStore } from '../stores/fplStore';
import { useNotificationStore } from '../stores/notificationStore';
import { resolveDefaultFixturesGameweek } from '../utils/fplHelpers';
import type { NotificationPreferences } from '../utils/notificationPlanner';
import { extractManagerIdentity } from '../utils/userTeamSync';

export default function SettingsScreen() {
  const { t, language, setLanguage, isRTL } = useLanguage();
  const { preference, setThemeMode, colors, radii, shadows, typography } =
    useTheme();
  const {
    teamId,
    managerEntry,
    userTeam,
    players,
    events,
    currentGameweek,
    nextGameweek,
    freeTransfers,
    fetchManagerEntry,
    disconnectTeam,
  } = useFPLStore();
  const { prefs, scheduledCount, updatePref } = useNotificationStore();

  const [isSwitchingTeam, setIsSwitchingTeam] = useState(false);

  useEffect(() => {
    if (teamId && !managerEntry) {
      fetchManagerEntry();
    }
  }, [teamId, managerEntry, fetchManagerEntry]);

  const identity = useMemo(
    () => extractManagerIdentity(managerEntry),
    [managerEntry]
  );

  const nextGw = useMemo(
    () =>
      resolveDefaultFixturesGameweek(
        events,
        nextGameweek || currentGameweek || 1
      ),
    [events, nextGameweek, currentGameweek]
  );

  const captainName = useMemo(() => {
    const capPick = (userTeam?.picks || []).find((p: any) => p?.is_captain);
    if (!capPick) return null;
    const raw = players.find(
      (pl) => Number(pl?.id) === Number(capPick.element)
    );
    return raw?.web_name ? String(raw.web_name) : null;
  }, [userTeam?.picks, players]);

  const themeOptions: SegmentedOption<ThemeMode>[] = [
    { value: 'system', label: t('system'), icon: 'phone-portrait-outline' },
    { value: 'light', label: t('light'), icon: 'sunny-outline' },
    { value: 'dark', label: t('dark'), icon: 'moon-outline' },
  ];

  const handleDisconnect = async () => {
    setIsSwitchingTeam(false);
    await disconnectTeam();
  };

  const handleToggleMasterNotif = async (val: boolean) => {
    if (val) {
      await requestNotificationPermissions();
    }
    await updatePref('enabled', val);
  };

  const handleToggleSubPref = async (
    key: Exclude<keyof NotificationPreferences, 'enabled'>,
    val: boolean
  ) => {
    if (val && prefs.enabled) {
      await requestNotificationPermissions();
    }
    await updatePref(key, val);
  };

  const handleSendTest = async () => {
    await sendTestNotification({
      teamId,
      language,
      nextGw,
      captainName,
      freeTransfers,
    });
  };

  const subNotifItems: {
    key: Exclude<keyof NotificationPreferences, 'enabled'>;
    labelKey: Parameters<typeof t>[0];
    requiresTeam?: boolean;
  }[] = [
    { key: 'deadline24h', labelKey: 'notif_deadline_24h' },
    { key: 'deadline2h', labelKey: 'notif_deadline_2h' },
    { key: 'deadline45m', labelKey: 'notif_deadline_45m' },
    { key: 'chipExpiry', labelKey: 'notif_chip_expiry', requiresTeam: true },
    {
      key: 'captainKickoff',
      labelKey: 'notif_captain_kickoff',
      requiresTeam: true,
    },
    { key: 'gwFinalized', labelKey: 'notif_gw_finalized' },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* My FPL Account */}
      <View
        style={[
          styles.card,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader
          title={t('my_fpl_account')}
          subtitle={t('my_fpl_account_sub')}
          icon="person-circle-outline"
        />

        {!teamId || isSwitchingTeam ? (
          <View style={styles.switchInputWrap}>
            <EnterTeamIdTextInput
              compact
              onLinked={() => setIsSwitchingTeam(false)}
            />
            {isSwitchingTeam && teamId ? (
              <ScalePressable
                onPress={() => setIsSwitchingTeam(false)}
                haptic="selection"
                scaleTo={0.98}
              >
                <View
                  style={[
                    styles.cancelSwitchBtn,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.captionMedium,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {t('cancel')}
                  </Text>
                </View>
              </ScalePressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.accountBody}>
            {identity ? (
              <>
                <View
                  style={[
                    styles.infoRow,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text style={[typography.body, { color: colors.textSecondary }]}>
                    {t('manager_label')}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      typography.bodySemibold,
                      { color: colors.text, writingDirection: 'ltr', flexShrink: 1 },
                    ]}
                  >
                    {identity.fullName}
                  </Text>
                </View>

                <View
                  style={[
                    styles.infoRow,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Text style={[typography.body, { color: colors.textSecondary }]}>
                    {t('team_name_label')}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      typography.bodySemibold,
                      { color: colors.primary, writingDirection: 'ltr', flexShrink: 1 },
                    ]}
                  >
                    {identity.teamName}
                  </Text>
                </View>
              </>
            ) : null}

            <View
              style={[
                styles.infoRow,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                {t('team_id_label')}
              </Text>
              <Text style={[typography.bodySemibold, TabularNums, { color: colors.text }]}>
                {teamId}
              </Text>
            </View>

            <View style={styles.accountActionsRow}>
              <ScalePressable
                onPress={() => setIsSwitchingTeam(true)}
                haptic="selection"
                scaleTo={0.97}
                style={styles.actionFlex}
              >
                <View
                  style={[
                    styles.accountActionBtn,
                    {
                      backgroundColor: colors.primarySoft,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Ionicons
                    name="swap-horizontal-outline"
                    size={16}
                    color={colors.primary}
                  />
                  <Text
                    numberOfLines={1}
                    style={[typography.captionMedium, { color: colors.primary }]}
                  >
                    {t('switch_team')}
                  </Text>
                </View>
              </ScalePressable>

              <ScalePressable
                onPress={handleDisconnect}
                haptic="light"
                scaleTo={0.97}
                style={styles.actionFlex}
              >
                <View
                  style={[
                    styles.accountActionBtn,
                    {
                      backgroundColor: colors.dangerSoft,
                      borderRadius: radii.md,
                    },
                  ]}
                >
                  <Ionicons name="log-out-outline" size={16} color={colors.danger} />
                  <Text
                    numberOfLines={1}
                    style={[typography.captionMedium, { color: colors.danger }]}
                  >
                    {t('disconnect_team')}
                  </Text>
                </View>
              </ScalePressable>
            </View>
          </View>
        )}
      </View>

      {/* Notifications */}
      <View
        style={[
          styles.card,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader
          title={t('notifications_section')}
          subtitle={t('notifications_section_sub')}
          icon="notifications-outline"
        />

        <View
          style={[
            styles.switchRow,
            {
              backgroundColor: colors.primarySoft,
              borderColor: colors.border,
              borderRadius: radii.md,
            },
          ]}
        >
          <View style={styles.switchLabelWrap}>
            <Text
              style={[
                typography.bodySemibold,
                { color: colors.text, writingDirection: isRTL ? 'rtl' : 'ltr' },
              ]}
            >
              {t('notif_enable_all')}
            </Text>
            <Text
              style={[
                typography.micro,
                TabularNums,
                { color: colors.primary },
              ]}
            >
              {t('notif_scheduled_count', { count: scheduledCount })}
            </Text>
          </View>
          <Switch
            value={prefs.enabled}
            onValueChange={handleToggleMasterNotif}
            trackColor={{ false: colors.borderStrong, true: colors.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <View style={styles.subNotifList}>
          {subNotifItems.map((item) => {
            const teamMissing = Boolean(item.requiresTeam && !teamId);
            const isDisabled = !prefs.enabled || teamMissing;

            return (
              <View
                key={item.key}
                style={[
                  styles.switchRow,
                  {
                    backgroundColor: colors.surfaceSubtle,
                    borderColor: colors.border,
                    borderRadius: radii.md,
                    opacity: isDisabled ? 0.52 : 1,
                  },
                ]}
              >
                <View style={styles.switchLabelWrap}>
                  <Text
                    style={[
                      typography.captionMedium,
                      {
                        color: colors.text,
                        writingDirection: isRTL ? 'rtl' : 'ltr',
                      },
                    ]}
                  >
                    {t(item.labelKey)}
                  </Text>
                  {teamMissing ? (
                    <Text
                      style={[
                        typography.micro,
                        { color: colors.warning },
                      ]}
                    >
                      {t('notif_requires_team')}
                    </Text>
                  ) : null}
                </View>

                <Switch
                  value={Boolean(prefs[item.key]) && !teamMissing}
                  disabled={isDisabled}
                  onValueChange={(val) => handleToggleSubPref(item.key, val)}
                  trackColor={{
                    false: colors.borderStrong,
                    true: colors.primary,
                  }}
                  thumbColor="#FFFFFF"
                />
              </View>
            );
          })}
        </View>

        <ScalePressable
          onPress={handleSendTest}
          haptic="selection"
          scaleTo={0.98}
        >
          <View
            style={[
              styles.testNotifBtn,
              {
                backgroundColor: colors.primary,
                borderRadius: radii.md,
              },
            ]}
          >
            <Ionicons
              name="paper-plane-outline"
              size={16}
              color={colors.primaryText}
            />
            <Text style={[typography.bodySemibold, { color: colors.primaryText }]}>
              {t('send_test_notification')}
            </Text>
          </View>
        </ScalePressable>
      </View>

      {/* Appearance */}
      <View
        style={[
          styles.card,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader
          title={t('appearance')}
          subtitle={t('appearance_sub')}
          icon="color-palette-outline"
        />
        <SegmentedControl
          options={themeOptions}
          value={preference}
          onChange={setThemeMode}
        />
      </View>

      {/* Language */}
      <View
        style={[
          styles.card,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader
          title={t('language')}
          subtitle={t('language_sub')}
          icon="globe-outline"
        />

        <View style={styles.optionList}>
          <ScalePressable
            onPress={() => setLanguage('en')}
            haptic="selection"
            scaleTo={0.985}
          >
            <View
              style={[
                styles.optionRow,
                {
                  backgroundColor:
                    language === 'en' ? colors.primarySoft : colors.surfaceSubtle,
                  borderColor: language === 'en' ? colors.primary : colors.border,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[typography.bodyMedium, { color: colors.text }]}>
                English
              </Text>
              {language === 'en' ? (
                <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
              ) : (
                <Ionicons name="ellipse-outline" size={20} color={colors.textMuted} />
              )}
            </View>
          </ScalePressable>

          <ScalePressable
            onPress={() => setLanguage('ar')}
            haptic="selection"
            scaleTo={0.985}
          >
            <View
              style={[
                styles.optionRow,
                {
                  backgroundColor:
                    language === 'ar' ? colors.primarySoft : colors.surfaceSubtle,
                  borderColor: language === 'ar' ? colors.primary : colors.border,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Text style={[typography.bodyMedium, { color: colors.text }]}>
                العربية
              </Text>
              {language === 'ar' ? (
                <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
              ) : (
                <Ionicons name="ellipse-outline" size={20} color={colors.textMuted} />
              )}
            </View>
          </ScalePressable>
        </View>
      </View>

      {/* About */}
      <View
        style={[
          styles.card,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <SectionHeader title={t('about')} icon="information-circle-outline" />

        <View
          style={[
            styles.infoRow,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.border,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={[typography.bodyMedium, { color: colors.text }]}>
            {t('app_name')}
          </Text>
          <Text
            style={[
              typography.captionMedium,
              TabularNums,
              { color: colors.textSecondary },
            ]}
          >
            {t('version', { version: '1.0.0' })}
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 36,
    gap: 16,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 14,
  },
  switchInputWrap: {
    gap: 8,
  },
  cancelSwitchBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  accountBody: {
    gap: 8,
  },
  accountActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  actionFlex: {
    flex: 1,
  },
  accountActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  subNotifList: {
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  switchLabelWrap: {
    flex: 1,
    gap: 2,
  },
  testNotifBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  optionList: {
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
});
