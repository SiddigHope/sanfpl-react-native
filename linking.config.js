import * as Linking from 'expo-linking';

const linking = {
  prefixes: [Linking.createURL('/')],
  config: {
    screens: {
      MainTabs: {
        path: '',
        screens: {
          Home: '',
          Fixtures: 'fixtures-tab',
          Leagues: 'leagues-tab',
          Stats: 'stats-tab',
          Settings: 'settings-tab',
        },
      },
      DraftsAndChips: 'drafts-chips',
      FixtureTicker: 'fixture-ticker',
      PlayerCompare: 'compare/:initialPlayerId?',
      Fixtures: 'fixtures',
      Stats: 'stats',
      Points: 'points',
      Transfers: 'transfers',
      Leagues: 'leagues',
      LeagueDetails: 'league/:leagueId',
      RivalTeam: 'rival/:rivalId',
      'Price Changes': 'price-changes',
      Predictions: 'predictions',
      MyTeam: 'my-team',
      TeamRating: 'team-rating',
      PlayerInfo: 'player-info/:playerName?',
      TransferPlayerSelection: 'transfer/:playerName?',
      Captaincy: 'captaincy',
      MatchDetails: 'match/:matchId?',
      PlayerFixtureInfo: 'player-fixture/:playerName?',
      Settings: 'settings',
    },
  },
};

export default linking;
