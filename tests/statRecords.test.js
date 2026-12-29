import {
  isOneYearManager,
  formatPlayoffStageTag,
  formatPlayoffWeek,
  getStatCardTop5,
  getStatCardLeaderboard,
  RECORD_CATEGORY_METADATA,
  getGlobalAllTimeStatRecords
} from '../src/analytics/statRecords.js';

describe('Stat Records Analytics Module', () => {
  it('should identify one-year managers accurately', () => {
    expect(isOneYearManager('Nick')).toBe(true);
    expect(isOneYearManager('Torin')).toBe(true);
    expect(isOneYearManager('Dylan')).toBe(false);
    expect(isOneYearManager('Phillip')).toBe(false);
    expect(isOneYearManager('')).toBe(false);
  });

  it('should format playoff stage abbreviation tags correctly', () => {
    expect(formatPlayoffStageTag('Championship', 2024)).toBe("1st'24");
    expect(formatPlayoffStageTag('Nebuchadnezzar', 2022)).toBe("1st'22");
    expect(formatPlayoffStageTag('Semi-Finals', 2023)).toBe("SF'23");
    expect(formatPlayoffStageTag('Wild Card', 2024)).toBe("WC'24");
    expect(formatPlayoffStageTag('3rd Place', 2024)).toBe("3rd'24");
    expect(formatPlayoffStageTag('Consolation Round Robin', 2025)).toBe("RR'25");
  });

  it('should format aggregate playoff weeks for pre-2022 Pride Guys and single weeks for Y2K', () => {
    // Pride Guys pre-2022 2-week aggregate rounds
    expect(formatPlayoffWeek(2020, 13, 'Semi-Finals', true)).toBe('WEEKS 13+14');
    expect(formatPlayoffWeek(2020, 15, 'Championship Final', true)).toBe('WEEKS 15+16');
    expect(formatPlayoffWeek(2019, 14, 'Semi-Finals', true)).toBe('WEEKS 14+15');
    expect(formatPlayoffWeek(2019, 16, 'Championship Final', true)).toBe('WEEKS 16+17');
    expect(formatPlayoffWeek(2024, 16, 'Championship Final', true)).toBe('WEEK 16');

    // Y2K pre-2022 single-week rounds
    expect(formatPlayoffWeek(2018, 15, 'Semi-Finals', false)).toBe('WEEK 15');
    expect(formatPlayoffWeek(2018, 16, 'Nebuchadnezzar Cup', false)).toBe('WEEK 16');
    expect(formatPlayoffWeek(2020, 15, 'Semi-Finals')).toBe('WEEK 15');
    expect(formatPlayoffWeek(2020, 16, 'Nebuchadnezzar Cup')).toBe('WEEK 16');
    expect(formatPlayoffWeek(2021, 15, 'Wild Card')).toBe('WEEK 15');
    expect(formatPlayoffWeek(2021, 16, 'Semi-Finals')).toBe('WEEK 16');
    expect(formatPlayoffWeek(2021, 17, 'Nebuchadnezzar Cup')).toBe('WEEK 17');
    expect(formatPlayoffWeek(2024, 16, 'Championship Final')).toBe('WEEK 16');
  });

  it('should calculate top 5 single-game high scores (juggernaut)', () => {
    const mockLeagueData = {
      allMatchups: [
        { seasonYear: 2024, weekNumber: 1, homeOwner: 'Dylan', awayOwner: 'Phillip', homeScore: 165.4, awayScore: 120.2, homeTeam: 'Globo Gym', awayTeam: 'Show Me Dem TDS', isPlayoff: false },
        { seasonYear: 2024, weekNumber: 2, homeOwner: 'Ryan', awayOwner: 'Alex', homeScore: 175.8, awayScore: 140.0, homeTeam: 'Donkey Squad', awayTeam: 'Darnold', isPlayoff: false },
        { seasonYear: 2024, weekNumber: 3, homeOwner: 'Dustin', awayOwner: 'Cooper', homeScore: 90.0, awayScore: 85.0, homeTeam: 'Dingleberries', awayTeam: 'Trenches', isPlayoff: false }
      ]
    };

    const top5 = getStatCardTop5(mockLeagueData, 'juggernaut', 2024);
    expect(top5.length).toBe(5);
    expect(top5[0].owner).toBe('Ryan');
    expect(top5[0].valStr).toBe('175.80 pts');
    expect(top5[1].owner).toBe('Dylan');
  });

  it('should calculate top 5 blowout margins (cakewalk)', () => {
    const mockLeagueData = {
      allMatchups: [
        { seasonYear: 2024, weekNumber: 1, homeOwner: 'Dylan', awayOwner: 'Phillip', homeScore: 160.0, awayScore: 100.0, homeTeam: 'Team A', awayTeam: 'Team B', isPlayoff: false },
        { seasonYear: 2024, weekNumber: 2, homeOwner: 'Ryan', awayOwner: 'Alex', homeScore: 150.0, awayScore: 145.0, homeTeam: 'Team C', awayTeam: 'Team D', isPlayoff: false }
      ]
    };

    const top5 = getStatCardTop5(mockLeagueData, 'cakewalk', 2024);
    expect(top5.length).toBe(2);
    expect(top5[0].owner).toBe('Dylan');
    expect(top5[0].valStr).toBe('+60.00 pts');
  });

  it('should support limit parameter in getStatCardLeaderboard up to 10', () => {
    const mockMatchups = [];
    for (let w = 1; w <= 12; w++) {
      mockMatchups.push({
        seasonYear: 2025,
        weekNumber: w,
        homeOwner: `OwnerA_${w}`,
        awayOwner: `OwnerB_${w}`,
        homeScore: 100 + w * 2,
        awayScore: 90 + w,
        homeTeam: `TeamA_${w}`,
        awayTeam: `TeamB_${w}`,
        isPlayoff: false
      });
    }
    const mockData = { allMatchups: mockMatchups };

    const top10 = getStatCardLeaderboard(mockData, 'juggernaut', 2025, 10);
    expect(top10.length).toBe(10);
    expect(top10[0].score).toBe(124);
    expect(top10[9].score).toBe(106);

    const top3 = getStatCardLeaderboard(mockData, 'juggernaut', 2025, 3);
    expect(top3.length).toBe(3);
  });

  it('should expose valid RECORD_CATEGORY_METADATA with descriptions and icons', () => {
    const keys = ['juggernaut', 'featherweight', 'cakewalk', 'nailbiter', 'gutpunch', 'criminal', 'victoryLap', 'dumpsterFire'];
    keys.forEach(k => {
      const meta = RECORD_CATEGORY_METADATA[k];
      expect(meta).toBeDefined();
      expect(meta.title).toBeTruthy();
      expect(meta.description).toBeTruthy();
      expect(meta.icon).toBeTruthy();
      expect(meta.badge).toBeTruthy();
    });
  });

  it('should normalize metric aliases and format record scope labels', async () => {
    const { normalizeRecordMetricKey, formatRecordScopeLabel } = await import('../src/analytics/statRecords.js');
    expect(normalizeRecordMetricKey('apex')).toBe('juggernaut');
    expect(normalizeRecordMetricKey('potato')).toBe('featherweight');
    expect(normalizeRecordMetricKey('massacre')).toBe('cakewalk');
    expect(normalizeRecordMetricKey('victory')).toBe('victoryLap');
    expect(normalizeRecordMetricKey('dumpster')).toBe('dumpsterFire');
    expect(normalizeRecordMetricKey('nailbiter')).toBe('nailbiter');

    expect(formatRecordScopeLabel('allTime', false)).toBe('ALL-TIME REGULAR SEASON');
    expect(formatRecordScopeLabel('allTime', true)).toBe('MODERN ERA REGULAR (2022+)');
    expect(formatRecordScopeLabel('playoffs', false)).toBe('ALL-TIME PLAYOFFS');
    expect(formatRecordScopeLabel('playoffs', true)).toBe('MODERN PLAYOFFS (2022+)');
    expect(formatRecordScopeLabel('combined', false)).toBe('ALL-TIME (REG + PLAYOFFS)');
    expect(formatRecordScopeLabel('allGames', true)).toBe('MODERN ALL GAMES (2022+)');
    expect(formatRecordScopeLabel(2026, false)).toBe('2026 REGULAR SEASON');
  });

  it('should support playoffs, combined, limit=100/null, and enriched metadata fields', () => {
    const mockData = {
      allMatchups: [
        { seasonYear: 2022, weekNumber: 1, homeOwner: 'Dustin', awayOwner: 'Boaz', homeScore: 140.0, awayScore: 139.42, homeTeam: 'Dusty', awayTeam: 'Bo Team', isPlayoff: false },
        { seasonYear: 2023, weekNumber: 15, homeOwner: 'Jasper', awayOwner: 'Casey', homeScore: 116.6, awayScore: 114.39, homeTeam: 'Blue Balls', awayTeam: 'Awesome', isPlayoff: true, stage: 'Wild Card' },
        { seasonYear: 2024, weekNumber: 16, homeOwner: 'Dustin', awayOwner: 'Phillip', homeScore: 150.0, awayScore: 140.0, homeTeam: 'Dusty', awayTeam: 'TDS', isPlayoff: true, stage: 'Semi-Finals' },
        { seasonYear: 2025, weekNumber: 2, homeOwner: 'Dylan', awayOwner: 'Boaz', homeScore: 120.5, awayScore: 120.32, homeTeam: 'Globo', awayTeam: 'Bo Team', isPlayoff: false },
        { seasonYear: 2025, weekNumber: 15, homeOwner: 'Trace', awayOwner: 'Tess', homeScore: 130.0, awayScore: 129.0, homeTeam: 'Bak', awayTeam: 'Tess', isPlayoff: true, isConsolation: true, stage: 'Consolation Round Robin' },
        { seasonYear: 2026, weekNumber: 16, homeOwner: 'Dustin', awayOwner: 'Boaz', homeScore: 0, awayScore: 0, homeTeam: 'Dusty', awayTeam: 'Bo Team', isPlayoff: true, stage: 'Semi-Finals' }
      ]
    };

    const po = getStatCardLeaderboard(mockData, 'nailbiter', 'playoffs', 100);
    expect(po.length).toBe(2);
    expect(po[0].rank).toBe(1);
    expect(po[0].owner).toBe('Jasper');
    expect(po[0].margin).toBe(2.21);
    expect(po[0].metricValue).toBe(2.21);
    expect(po[0].stage).toBe('Wild Card');
    expect(po[0].isPlayoff).toBe(true);
    expect(po[0].teamScore).toBe(116.6);
    expect(po[0].oppScore).toBe(114.39);
    expect(po[1].rank).toBe(2);
    expect(po[1].stage).toBe('Semi-Finals');

    const combined = getStatCardLeaderboard(mockData, 'nailbiter', 'combined', null);
    expect(combined.length).toBe(4);
    expect(combined[0].rank).toBe(1);
    expect(combined[0].owner).toBe('Dylan');
    expect(combined[0].margin).toBe(0.18);
    expect(combined[0].isPlayoff).toBe(false);
    expect(combined[0].stage).toBe('Regular Season');
    expect(combined[1].rank).toBe(2);
    expect(combined[1].owner).toBe('Dustin');
    expect(combined[1].margin).toBe(0.58);
    expect(combined[2].rank).toBe(3);
    expect(combined[2].owner).toBe('Jasper');
    expect(combined[2].isPlayoff).toBe(true);
    expect(combined[3].rank).toBe(4);
    expect(combined[3].owner).toBe('Dustin');
  });

  it('should compute real game streaks on allTime/combined and preserve playoff season streaks on playoffs scope', () => {
    const mockData = {
      allTimeStatRecords: {
        victoryLapList: [{ owner: 'Phillip', streak: 8, valStr: '8 Seasons', sub: '2018-2025 (8 Straight Apps)' }],
        dumpsterFireList: [{ owner: 'Casey', streak: 4, valStr: '4 Seasons', sub: '2019-2022 (4 Straight Misses)' }]
      },
      allMatchups: [
        { seasonYear: 2024, weekNumber: 1, homeOwner: 'Dylan', awayOwner: 'Boaz', homeScore: 150, awayScore: 100, homeTeam: 'Globo', awayTeam: 'Bo', isPlayoff: false },
        { seasonYear: 2024, weekNumber: 2, homeOwner: 'Dylan', awayOwner: 'Dustin', homeScore: 140, awayScore: 110, homeTeam: 'Globo', awayTeam: 'Dusty', isPlayoff: false },
        { seasonYear: 2024, weekNumber: 3, homeOwner: 'Dylan', awayOwner: 'Trace', homeScore: 160, awayScore: 120, homeTeam: 'Globo', awayTeam: 'Bak', isPlayoff: false },
        { seasonYear: 2024, weekNumber: 15, homeOwner: 'Dylan', awayOwner: 'Phillip', homeScore: 170, awayScore: 130, homeTeam: 'Globo', awayTeam: 'TDS', isPlayoff: true, stage: 'Semi-Finals' }
      ]
    };

    const poStreaks = getStatCardLeaderboard(mockData, 'victoryLap', 'playoffs', 10);
    expect(poStreaks[0].valStr).toBe('8 Seasons');
    expect(poStreaks[0].stage).toBe('Playoff Streak');
    expect(poStreaks[0].year).toBe(2025);
    expect(poStreaks[0].rank).toBe(1);

    const allTimeStreaks = getStatCardLeaderboard(mockData, 'victoryLap', 'allTime', 100);
    expect(allTimeStreaks[0].owner).toBe('Dylan');
    expect(allTimeStreaks[0].streak).toBe(3);
    expect(allTimeStreaks[0].valStr).toBe('3 WINS');
    expect(allTimeStreaks[0].rank).toBe(1);

    const combinedStreaks = getStatCardLeaderboard(mockData, 'victoryLap', 'combined', 100);
    expect(combinedStreaks[0].owner).toBe('Dylan');
    expect(combinedStreaks[0].streak).toBe(4);
    expect(combinedStreaks[0].valStr).toBe('4 WINS');
    expect(combinedStreaks[0].stage).toBe('Semi-Finals');
    expect(combinedStreaks[0].isPlayoff).toBe(true);
  });

  it('should filter, sort, and preserve true unfiltered #rank in queryRecordLeaderboard', async () => {
    const { queryRecordLeaderboard } = await import('../src/analytics/statRecords.js');
    const mockData = {
      allMatchups: [
        { seasonYear: 2022, weekNumber: 1, homeOwner: 'Boaz', awayOwner: 'Dylan', homeScore: 140.0, awayScore: 139.5, homeTeam: 'Bo', awayTeam: 'Globo', isPlayoff: false },
        { seasonYear: 2023, weekNumber: 15, homeOwner: 'Jasper', awayOwner: 'Casey', homeScore: 116.6, awayScore: 114.39, homeTeam: 'Blue Balls', awayTeam: 'Awesome', isPlayoff: true, stage: 'Wild Card' },
        { seasonYear: 2024, weekNumber: 16, homeOwner: 'Dustin', awayOwner: 'Phillip', homeScore: 150.0, awayScore: 140.0, homeTeam: 'Dusty', awayTeam: 'TDS', isPlayoff: true, stage: 'Semi-Finals' },
        { seasonYear: 2025, weekNumber: 4, homeOwner: 'Dustin', awayOwner: 'Ryan', homeScore: 120.0, awayScore: 119.0, homeTeam: 'Dusty', awayTeam: 'Rats', isPlayoff: false }
      ]
    };

    const byManager = queryRecordLeaderboard({
      leagueData: mockData,
      metricKey: 'nailbiter',
      season: 'combined',
      manager: 'Dustin',
      limit: 100
    });
    expect(byManager.isFiltered).toBe(true);
    expect(byManager.totalUnfiltered).toBe(4);
    expect(byManager.totalMatched).toBe(2);
    expect(byManager.items.map(i => i.rank)).toEqual([2, 4]);
    expect(byManager.availableManagers).toEqual(['Boaz', 'Dustin', 'Jasper']);
    expect(byManager.availableYears).toEqual([2025, 2024, 2023, 2022]);
    expect(byManager.availableStages).toEqual(['Regular Season', 'Wild Card', 'Semi-Finals']);

    const byStage = queryRecordLeaderboard({
      leagueData: mockData,
      metricKey: 'nailbiter',
      season: 'combined',
      stageFilter: '__playoffs__',
      limit: 100
    });
    expect(byStage.items.map(i => i.rank)).toEqual([3, 4]);

    const byReg = queryRecordLeaderboard({
      leagueData: mockData,
      metricKey: 'nailbiter',
      season: 'combined',
      stageFilter: '__regular__',
      limit: 100
    });
    expect(byReg.items.map(i => i.rank)).toEqual([1, 2]);

    const bySearch = queryRecordLeaderboard({
      leagueData: mockData,
      metricKey: 'nailbiter',
      season: 'combined',
      search: 'awesome',
      limit: 100
    });
    expect(bySearch.items.length).toBe(1);
    expect(bySearch.items[0].rank).toBe(3);

    const sortedYearDesc = queryRecordLeaderboard({
      leagueData: mockData,
      metricKey: 'nailbiter',
      season: 'combined',
      sortBy: 'year',
      sortDir: 'desc',
      limit: 100
    });
    expect(sortedYearDesc.isDefaultSort).toBe(false);
    expect(sortedYearDesc.items.map(i => i.year)).toEqual([2025, 2024, 2023, 2022]);
    expect(sortedYearDesc.items.map(i => i.rank)).toEqual([2, 4, 3, 1]);

    const sortedOwnerAsc = queryRecordLeaderboard({
      leagueData: mockData,
      metricKey: 'nailbiter',
      season: 'combined',
      sortBy: 'owner',
      sortDir: 'asc',
      limit: 100
    });
    expect(sortedOwnerAsc.items[0].owner).toBe('Boaz');
    expect(sortedOwnerAsc.items[3].owner).toBe('Jasper');

    const sortedMarginDesc = queryRecordLeaderboard({
      leagueData: mockData,
      metricKey: 'nailbiter',
      season: 'combined',
      sortBy: 'margin',
      sortDir: 'desc',
      limit: 100
    });
    expect(sortedMarginDesc.items[0].margin).toBe(10);
    expect(sortedMarginDesc.items[3].margin).toBe(0.5);
  });
});
