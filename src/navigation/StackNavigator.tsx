import { Ionicons } from '@expo/vector-icons';
import { createStackNavigator } from '@react-navigation/stack';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { FontFamilies } from '@/constants/theme';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { registerRootNavigation } from './navigationRef';
import { CaptaincyRankingScreen } from '../screens/CaptaincyRankingScreen';
import DraftsAndChipsScreen from '../screens/DraftsAndChipsScreen';
import FixtureTickerScreen from '../screens/FixtureTickerScreen';
import { FixturesScreen } from '../screens/FixturesScreen';
import LeagueDetailsScreen from '../screens/LeagueDetailsScreen';
import LeaguesScreen from '../screens/LeaguesScreen';
import { MatchDetails } from '../screens/MatchDetails';
import MyTeamScreen from '../screens/MyTeamScreen';
import PlayerCompareScreen from '../screens/PlayerCompareScreen';
import { PlayerFixtureInfo } from '../screens/PlayerFixtureInfo';
import { PlayerInfoScreen } from '../screens/PlayerInfoScreen';
import PointsScreen from '../screens/PointsScreen';
import { PredictedPointsScreen } from '../screens/PredictedPointsScreen';
import PriceChangesScreen from '../screens/PriceChangesScreen';
import RivalTeamScreen from '../screens/RivalTeamScreen';
import SettingsScreen from '../screens/SettingsScreen';
import StatsScreen from '../screens/StatsScreen';
import { TeamRatingScreen } from '../screens/TeamRatingScreen';
import TransferPlayerSelection from '../screens/TransferPlayerSelection';
import TransfersScreen from '../screens/TransfersScreen';
import { TabNavigator } from './TabNavigator';
import type { RootStackParamList } from './types';

const Stack = createStackNavigator<RootStackParamList>();

export const StackNavigator = () => {
  const { colors, radii } = useTheme();
  const { t, isRTL } = useLanguage();

  return (
    <Stack.Navigator
      screenListeners={({ navigation }) => {
        registerRootNavigation(navigation);
        return {};
      }}
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.headerBackground,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.hairline,
          elevation: 0,
          shadowOpacity: 0,
        },
        headerTintColor: colors.headerText,
        headerTitleStyle: {
          fontFamily: FontFamilies.headingBold,
          fontSize: 17,
          letterSpacing: -0.2,
          color: colors.headerText,
        },
        headerTitleAlign: 'center',
        headerBackButtonDisplayMode: 'minimal',
        cardStyle: {
          backgroundColor: colors.background,
        },
        gestureEnabled: true,
        headerLeft: (props) => {
          if (!props.canGoBack) {
            return null;
          }

          return (
            <Pressable
              onPress={props.onPress}
              accessibilityRole="button"
              accessibilityLabel={t('go_back')}
              hitSlop={8}
              style={({ pressed }) => [
                styles.backButton,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  borderRadius: radii.pill,
                  opacity: pressed ? 0.72 : 1,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              <Ionicons
                name={isRTL ? 'chevron-forward' : 'chevron-back'}
                size={22}
                color={colors.headerText}
              />
            </Pressable>
          );
        },
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={TabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="DraftsAndChips"
        component={DraftsAndChipsScreen}
        options={{ title: t('drafts_chips') }}
      />
      <Stack.Screen
        name="FixtureTicker"
        component={FixtureTickerScreen}
        options={{ title: t('fixture_ticker') }}
      />
      <Stack.Screen
        name="PlayerCompare"
        component={PlayerCompareScreen}
        options={{ title: t('compare_players') }}
      />
      <Stack.Screen
        name="Fixtures"
        component={FixturesScreen}
        options={{ title: t('fixtures') }}
      />
      <Stack.Screen
        name="Transfers"
        component={TransfersScreen}
        options={{ title: t('transfers_recommendation') }}
      />
      <Stack.Screen
        name="Leagues"
        component={LeaguesScreen}
        options={{ title: t('leagues') }}
      />
      <Stack.Screen
        name="LeagueDetails"
        component={LeagueDetailsScreen}
        options={({ route }) => ({
          title: route.params?.leagueName || t('league_details'),
        })}
      />
      <Stack.Screen
        name="RivalTeam"
        component={RivalTeamScreen}
        options={({ route }) => ({
          title: route.params?.teamName || t('rival_inspector'),
        })}
      />
      <Stack.Screen
        name="Stats"
        component={StatsScreen}
        options={{ title: t('stats_hub_title') }}
      />
      <Stack.Screen
        name="Price Changes"
        component={PriceChangesScreen}
        options={{ title: t('price_changes') }}
      />
      <Stack.Screen
        name="Points"
        component={PointsScreen}
        options={{ title: t('points_tab') }}
      />
      <Stack.Screen
        name="Predictions"
        component={PredictedPointsScreen}
        options={{ title: t('predictions') }}
      />
      <Stack.Screen
        name="TeamRating"
        component={TeamRatingScreen}
        options={{ title: t('team_rating') }}
      />
      <Stack.Screen
        name="MyTeam"
        component={MyTeamScreen}
        options={{ title: t('my_team') }}
      />
      <Stack.Screen
        name="PlayerInfo"
        component={PlayerInfoScreen}
        options={({ route }) => ({
          title: route.params?.playerName || t('player_info'),
        })}
      />
      <Stack.Screen
        name="TransferPlayerSelection"
        component={TransferPlayerSelection}
        options={({ route }) => ({
          title: route.params?.selectedPlayer?.web_name || t('transfer_player'),
        })}
      />
      <Stack.Screen
        name="Captaincy"
        component={CaptaincyRankingScreen}
        options={{ title: t('captaincy') }}
      />
      <Stack.Screen
        name="MatchDetails"
        component={MatchDetails}
        options={{ title: t('match_details') }}
      />
      <Stack.Screen
        name="PlayerFixtureInfo"
        component={PlayerFixtureInfo}
        options={({ route }) => ({
          title: route.params?.player?.web_name || t('fixture_stats'),
        })}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: t('settings') }}
      />
    </Stack.Navigator>
  );
};

const styles = StyleSheet.create({
  backButton: {
    width: 36,
    height: 36,
    marginStart: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
