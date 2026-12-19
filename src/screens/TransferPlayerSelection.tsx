import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { TabularNums } from '@/constants/theme';
import { useLanguage } from '@/src/context/LanguageContext';
import { useTheme } from '@/src/context/ThemeContext';
import { PlayerTransferCard } from '../components/PlayerTransferCard';
import { BottomSheetModal, ScalePressable } from '../components/ui';
import { useFPLStore } from '../stores/fplStore';

export default function TransferPlayerSelection({ navigation, route }: any) {
  const { currentTeam, selectedPlayer, inBank, makeTransfer } = route.params || {};
  const { colors, radii, shadows, typography } = useTheme();
  const { t, isRTL } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [transferPlayer, setTransferPlayer] = useState<any>(null);

  const { players, teams } = useFPLStore();

  const handleTransfer = (player: any) => {
    if (!player) return;
    makeTransfer?.(player);
    setShowModal(false);
    navigation.goBack();
  };

  const selectPlayer = (player: any) => {
    setTransferPlayer(player);
    setShowModal(true);
  };

  const availablePlayers = useMemo(() => {
    const existingIds = new Set(
      [...(currentTeam?.starting ?? []), ...(currentTeam?.bench ?? [])].map((tp: any) => tp.id)
    );
    const query = searchQuery.trim().toLowerCase();

    return players.filter((p: any) => {
      const isInTeam = existingIds.has(p.id);
      const matchesPosition = selectedPlayer?.element_type
        ? p.element_type === selectedPlayer.element_type
        : true;
      const matchesSearch = !query || p.web_name.toLowerCase().includes(query);
      return !isInTeam && matchesPosition && matchesSearch;
    });
  }, [players, currentTeam, selectedPlayer, searchQuery]);

  const getTeamShortName = (item: any) => {
    if (item.team_short_name) return item.team_short_name;
    return teams.find((tm) => tm.id === item.team)?.short_name ?? '';
  };

  const availableBudget = (((inBank ?? 0) + (selectedPlayer?.now_cost ?? 0)) / 10).toFixed(1);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.topSection}>
        {selectedPlayer && (
          <View
            style={[
              styles.contextBanner,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radii.md,
              },
            ]}
          >
            <View style={styles.contextLeft}>
              <Text style={[typography.micro, { color: colors.textMuted }]}>
                {t('replacing')}
              </Text>
              <Text style={[typography.bodySemibold, { color: colors.text }]}>
                {selectedPlayer.web_name}
              </Text>
            </View>

            <View
              style={[
                styles.budgetPill,
                {
                  backgroundColor: colors.primarySoft,
                  borderRadius: radii.pill,
                },
              ]}
            >
              <Ionicons name="wallet-outline" size={14} color={colors.primary} />
              <Text style={[typography.captionMedium, TabularNums, { color: colors.primary }]}>
                £{availableBudget}m
              </Text>
            </View>
          </View>
        )}

        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radii.md,
            },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            style={[
              styles.searchInput,
              { color: colors.text, writingDirection: isRTL ? 'rtl' : 'ltr' },
            ]}
            placeholder={t('search_players')}
            placeholderTextColor={colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      <FlatList
        data={availablePlayers}
        keyExtractor={(item) => item.id.toString()}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <PlayerTransferCard
            name={item.web_name}
            player={item}
            form={item.form}
            points={item.total_points}
            team={getTeamShortName(item)}
            position={item.element_type}
            price={item.now_cost}
            showPhoto
            selected={transferPlayer?.id === item.id}
            onPress={() => selectPlayer(item)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons name="search-outline" size={28} color={colors.textMuted} />
            <Text style={[typography.bodyMedium, { color: colors.textSecondary }]}>
              {t('no_matching_players')}
            </Text>
          </View>
        }
      />

      <BottomSheetModal
        visible={showModal}
        onClose={() => setShowModal(false)}
        title={transferPlayer?.web_name || t('transfer_player')}
        subtitle={
          transferPlayer
            ? `${getTeamShortName(transferPlayer)} · £${((transferPlayer.now_cost || 0) / 10).toFixed(1)}m · ${transferPlayer.total_points} ${t('pts_short')}`
            : undefined
        }
      >
        <View style={styles.sheetActions}>
          <ScalePressable
            onPress={() => {
              setShowModal(false);
              if (transferPlayer?.id) {
                navigation.navigate('PlayerInfo', {
                  playerId: transferPlayer.id,
                  playerName: transferPlayer.web_name,
                });
              }
            }}
            haptic="selection"
            scaleTo={0.985}
          >
            <View
              style={[
                styles.sheetButton,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Ionicons name="person-outline" size={18} color={colors.text} />
              <Text style={[typography.bodyMedium, { color: colors.text }]}>
                {t('view_player_info')}
              </Text>
            </View>
          </ScalePressable>

          <ScalePressable
            onPress={() => handleTransfer(transferPlayer)}
            haptic="medium"
            scaleTo={0.98}
          >
            <View
              style={[
                styles.sheetButton,
                {
                  backgroundColor: colors.primary,
                  borderColor: colors.primary,
                  borderRadius: radii.md,
                },
              ]}
            >
              <Ionicons name="swap-horizontal-outline" size={18} color={colors.primaryText} />
              <Text style={[typography.bodySemibold, { color: colors.primaryText }]}>
                {t('confirm_transfer')}
              </Text>
            </View>
          </ScalePressable>
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  contextLeft: {
    gap: 2,
  },
  budgetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  listContent: {
    paddingBottom: 28,
  },
  emptyWrap: {
    padding: 40,
    alignItems: 'center',
    gap: 8,
  },
  sheetActions: {
    gap: 10,
  },
  sheetButton: {
    height: 48,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
