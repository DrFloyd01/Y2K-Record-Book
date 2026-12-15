import { FTLM_THEME } from '../theme/theme.js';

export const FTLM_CONFIG = {
  leagueId: 'ftlm',
  name: 'FOR THE LOVE OF MONEY',
  leagueName: 'For the Love of Money',
  cupName: 'FTLM CHAMPIONSHIP',
  platform: 'yahoo',
  dataPath: 'data/ftlmData.json',
  archivePath: 'data/ftlmArchive.json',
  lineupsPath: 'data/lineups/ftlm_lineups.json',
  theme: FTLM_THEME,
  defaultTab: 'wire',
  activeEraLabel: {
    modern: 'EST. 2005 • ARCHIVE',
    allTime: 'EST. 2005 • ARCHIVE'
  },
  validTabs: ['wire', 'seasons', 'stats', 'matchups', 'h2h', 'champs', 'teams', 'analytics', 'playoffs', 'bracket'],
  hasNavIndicator: false,
  hasTaglines: false,
  features: {
    bounties: false,
    consolationLadder: false,
    eraFilter: false,
    draft: false,
    wireArchive: true,
    legacyPodiums: true
  }
};
