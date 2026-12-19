import type { Ionicons } from '@expo/vector-icons';
import type React from 'react';

export type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

export type StatsTabRouteParam =
  | 'table'
  | 'dream_team'
  | 'clean_sheets'
  | 'leaders'
  | 'set_pieces';

export type TabParamList = {
  Home: undefined;
  Fixtures: undefined;
  Leagues: undefined;
  Stats: { initialTab?: StatsTabRouteParam } | undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  DraftsAndChips: undefined;
  FixtureTicker: undefined;
  PlayerCompare:
    | {
        initialPlayerId?: number;
      }
    | undefined;
  Predictions: undefined;
  Fixtures: undefined;
  Stats: { initialTab?: StatsTabRouteParam } | undefined;
  Transfers: undefined;
  Leagues: undefined;
  LeagueDetails: {
    leagueId: number;
    leagueName: string;
    leagueType: 'classic' | 'h2h';
  };
  RivalTeam: {
    rivalId: number;
    teamName: string;
    managerName: string;
    gameweek?: number;
  };
  'Price Changes':
    | { initialTab?: 'rises' | 'falls'; sortBy?: 'target' | 'transfers' }
    | undefined;
  Points: undefined;
  TeamRating: undefined;
  MyTeam: undefined;
  PlayerInfo: {
    playerId: number;
    playerName?: string;
  };
  TransferPlayerSelection: {
    currentTeam?: any;
    selectedPlayer?: {
      web_name?: string;
      [key: string]: any;
    };
    inBank?: number;
    makeTransfer?: (...args: any[]) => void;
  };
  Captaincy: undefined;
  MatchDetails: {
    fixtureId: number;
  };
  PlayerFixtureInfo: {
    playerId?: number;
    fixtureId?: number;
    player?: {
      web_name?: string;
      [key: string]: any;
    };
  };
  Settings: undefined;
};
