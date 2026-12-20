import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('E2E DOM Integration Test', () => {
  let leagueData;

  beforeEach(() => {
    const raw = fs.readFileSync(path.resolve(__dirname, '../public/data/leagueData.json'), 'utf-8');
    leagueData = JSON.parse(raw);
    window.LEAGUE_DATA = leagueData;
  });

  it('should successfully load league data with valid teams, seasons, and matchups', () => {
    expect(window.LEAGUE_DATA.seasons).toContain(2026);
    expect(window.LEAGUE_DATA.teams.length).toBeGreaterThan(5);
    expect(window.LEAGUE_DATA.allTimeStandings.length).toBeGreaterThan(5);
    expect(window.LEAGUE_DATA.allMatchups.length).toBeGreaterThan(50);
    expect(window.LEAGUE_DATA.championships.length).toBeGreaterThan(3);
    expect(window.LEAGUE_DATA.seasonData['2025'].standings.length).toBeGreaterThan(5);
  });

  it('should render 2026 Week 1 weekly matchups with rich stakes popovers and jump links', async () => {
    const { buildWeeklyMatchupsGridHtml, computeMatchupStakes } = await import('../src/components/matchupsView.js');
    const schedule2026 = window.LEAGUE_DATA.seasonData['2026'].schedule2026;
    const week1Matchups = schedule2026.filter(m => m.weekNumber === 1);
    const customComm = window.LEAGUE_DATA.weeklyCommentary?.['2026']?.['1'];

    const html = buildWeeklyMatchupsGridHtml({
      matchups: week1Matchups,
      rankMap: {
        'Dylan': { rank: 1, rec: '0-0' },
        'Mike': { rank: 7, rec: '0-0' },
        'Jasper': { rank: 3, rec: '0-0' },
        'Tess': { rank: 4, rec: '0-0' }
      },
      season: 2026,
      week: 1,
      mode: 'preview',
      commentary: customComm,
      allMatchups: window.LEAGUE_DATA.allMatchups
    });

    // Verify 3x2 grid classes
    expect(html).toContain('grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4');
    // Verify H2H deeplink
    expect(html).toContain('window.jumpToH2H');
    // Verify streak and playoff badges & popover content
    expect(html).toContain('⚡ STREAK:');
    expect(html).toContain('🏆 PLAYOFFS:');
    expect(html).toContain('tooltip-trigger');
    expect(html).toContain('window.jumpToMatchup');

    // Test computeMatchupStakes for Jasper vs Tess in 2026 Wk 1
    const jtStakes = computeMatchupStakes({
      o1: 'Jasper',
      o2: 'Tess',
      season: 2026,
      week: 1,
      customM: customComm.matchups.find(m => m.homeOwner === 'Jasper' && m.awayOwner === 'Tess'),
      allMatchups: window.LEAGUE_DATA.allMatchups
    });
    expect(jtStakes.streakLeader).toBe('Jasper');
    expect(jtStakes.streakCount).toBeGreaterThanOrEqual(1);
    expect(jtStakes.playoffGames.length).toBeGreaterThanOrEqual(1);
  });

  it('should verify Pride Guys 2026 data integrity with statRecords and valid stat cards', async () => {
    const { getStatCardTop5 } = await import('../src/analytics/statRecords.js');
    const rawPride = fs.readFileSync(path.resolve(__dirname, '../public/data/prideGuysData.json'), 'utf-8');
    const prideData = JSON.parse(rawPride);

    expect(prideData.seasonData['2026'].statRecords).toBeDefined();
    const records = prideData.seasonData['2026'].statRecords;
    expect(records.highestScore.owner).toBeTruthy();
    expect(records.highestScore.score).toBeGreaterThanOrEqual(144.46);
    expect(records.lowestScore.owner).toBeTruthy();
    expect(records.lowestScore.score).toBeGreaterThan(0);
    expect(records.highestScore.score).toBeGreaterThanOrEqual(records.lowestScore.score);
    expect(records.closestMargin.margin).toBeGreaterThan(0);
    expect(records.biggestBlowout.margin).toBeGreaterThan(0);
    expect(records.biggestBlowout.margin).toBeGreaterThanOrEqual(records.closestMargin.margin);

    const keys = ['juggernaut', 'featherweight', 'cakewalk', 'nailbiter', 'gutpunch', 'criminal', 'victoryLap', 'dumpsterFire'];
    keys.forEach(k => {
      const topCards = getStatCardTop5(prideData, k, 2026);
      expect(topCards.length).toBeGreaterThan(0);
      expect(topCards[0].owner).toBeTruthy();
      expect(topCards[0].valStr).toBeTruthy();
    });
  });

  it('should support switching between Modern Era (2022+) and All-Time', async () => {
    const { filterLeagueDataByMinYear } = await import('../src/core/eraFilter.js');

    // Initial All-Time state
    expect(window.LEAGUE_DATA.seasons).toContain(2018);
    expect(window.LEAGUE_DATA.seasons).toContain(2026);
    const allTimeDylan = window.LEAGUE_DATA.allTimeStandings.find(s => s.ownerName === 'Dylan');
    expect(allTimeDylan.wins).toBe(57);

    // Filter to Modern Era (2022+)
    const modernData = filterLeagueDataByMinYear(window.LEAGUE_DATA, 2022);
    expect(modernData.seasons).not.toContain(2018);
    expect(modernData.seasons).toContain(2022);
    expect(modernData.seasons).toContain(2026);
    const modernDylan = modernData.allTimeStandings.find(s => s.ownerName === 'Dylan');
    expect(modernDylan.wins).toBe(31);
    expect(modernDylan.seasonsCount).toBe(4);
  });

  it('should verify Top 10 Records showcase in modern era for both leagues', async () => {
    const { filterLeagueDataByMinYear } = await import('../src/core/eraFilter.js');
    const { getStatCardLeaderboard } = await import('../src/analytics/statRecords.js');
    const { buildRecordsShowcaseHtml } = await import('../src/components/recordsView.js');

    // Pride Guys Modern Era Featherweight Test
    const rawPride = fs.readFileSync(path.resolve(__dirname, '../public/data/prideGuysData.json'), 'utf-8');
    const prideData = JSON.parse(rawPride);
    const modernPride = filterLeagueDataByMinYear(prideData, 2022);
    const featherTop10 = getStatCardLeaderboard(modernPride, 'featherweight', 'allTime', 10);

    expect(featherTop10.length).toBe(10);
    for (let i = 0; i < featherTop10.length; i++) {
      expect(featherTop10[i].year).toBeGreaterThanOrEqual(2022);
      expect(featherTop10[i].owner).toBeTruthy();
      if (i > 0) {
        expect(featherTop10[i].score).toBeGreaterThanOrEqual(featherTop10[i - 1].score);
      }
    }

    // Y2K Modern Era Juggernaut Test
    const modernY2K = filterLeagueDataByMinYear(window.LEAGUE_DATA, 2022);
    const juggTop10 = getStatCardLeaderboard(modernY2K, 'juggernaut', 'allTime', 10);
    expect(juggTop10.length).toBe(10);
    for (let i = 0; i < juggTop10.length; i++) {
      expect(juggTop10[i].year).toBeGreaterThanOrEqual(2022);
      expect(juggTop10[i].owner).toBeTruthy();
      if (i > 0) {
        expect(juggTop10[i].score).toBeLessThanOrEqual(juggTop10[i - 1].score);
      }
    }

    // Verify HTML showcase renders podium and table
    const showcaseHtml = buildRecordsShowcaseHtml({
      leagueData: modernPride,
      season: 'allTime',
      selectedCategory: 'featherweight',
      isModernEra: true
    });
    expect(showcaseHtml).toContain('🥇 1ST PLACE');
    expect(showcaseHtml).toContain('🥈 2ND PLACE');
    expect(showcaseHtml).toContain('🥉 3RD PLACE');
    expect(showcaseHtml).toContain('#4');
    expect(showcaseHtml).toContain(featherTop10[3].owner);
    expect(showcaseHtml).toContain(`${featherTop10[3].score.toFixed(2)} pts`);
  });

  it('should verify Champs tab Dynasty Leaderboard and Playoff Record Cards popovers in Modern Era and All-Time', async () => {
    const { filterLeagueDataByMinYear } = await import('../src/core/eraFilter.js');
    const { buildDynastyLeaderboardRows } = await import('../src/components/standingsView.js');
    const { buildStatCardTop5Popover } = await import('../src/components/popovers.js');
    const { CRT_THEME, PRIDE_THEME } = await import('../src/theme/theme.js');

    // 1. Y2K Dynasty Leaderboard: Modern Era vs All-Time
    const modernY2k = filterLeagueDataByMinYear(window.LEAGUE_DATA, 2022);
    const modernLeaderboard = modernY2k.allTimeStandings.slice().sort((a, b) => {
      const cA = a.championships || {}, cB = b.championships || {};
      if ((cB['1st'] || 0) !== (cA['1st'] || 0)) return (cB['1st'] || 0) - (cA['1st'] || 0);
      return b.winPct - a.winPct;
    });
    const modernRows = buildDynastyLeaderboardRows({
      leaderboard: modernLeaderboard,
      championships: modernY2k.championships,
      theme: CRT_THEME
    });
    // Dylan is #1 in modern era with 2 titles
    expect(modernLeaderboard[0].ownerName).toBe('Dylan');
    expect(modernRows).toContain('Dylan');

    const allTimeLeaderboard = window.LEAGUE_DATA.allTimeStandings.slice().sort((a, b) => {
      const cA = a.championships || {}, cB = b.championships || {};
      if ((cB['1st'] || 0) !== (cA['1st'] || 0)) return (cB['1st'] || 0) - (cA['1st'] || 0);
      return b.winPct - a.winPct;
    });
    // Phillip is #1 in all-time
    expect(allTimeLeaderboard[0].ownerName).toBe('Phillip');

    // 2. Playoff Stat Cards Popovers in both leagues and eras
    const categories = ['juggernaut', 'featherweight', 'cakewalk', 'nailbiter', 'gutpunch', 'criminal', 'victoryLap', 'dumpsterFire'];
    const rawPride = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/data/prideGuysData.json'), 'utf-8'));
    const modernPride = filterLeagueDataByMinYear(rawPride, 2022);

    categories.forEach(key => {
      // Y2K Modern
      const y2kModPop = buildStatCardTop5Popover({
        cardTitle: key,
        metricKey: key,
        season: 'playoffs',
        rowPopDir: ' tooltip-content-bottom',
        leagueData: modernY2k,
        theme: CRT_THEME
      });
      expect(y2kModPop).toContain('tooltip-content');
      expect(y2kModPop).not.toContain('No data records found');

      // Pride Modern
      const prideModPop = buildStatCardTop5Popover({
        cardTitle: key,
        metricKey: key,
        season: 'playoffs',
        rowPopDir: ' tooltip-content-bottom',
        leagueData: modernPride,
        theme: PRIDE_THEME
      });
      expect(prideModPop).toContain('tooltip-content');
      expect(prideModPop).not.toContain('No data records found');
    });
  });

  it('should initialize createLeagueApp and navigate matchups tab with dynamic commentary-driven mode', async () => {
    const { createLeagueApp } = await import('../src/core/leagueApp.js');
    const { Y2K_CONFIG } = await import('../src/config/y2k.js');

    // Populate mock DOM container
    document.body.innerHTML = `
      <div id="tab-seasons" class="tab-content"></div>
      <div id="tab-matchups" class="tab-content hidden">
        <select id="matchup-season-select"></select>
        <select id="matchup-manager-select"></select>
        <div id="matchup-week-pills-container"></div>
        <div id="matchup-title-heading"></div>
        <div id="matchup-mode-badge"></div>
        <div id="matchups-cards-container"></div>
        <button id="matchup-mode-preview"></button>
        <button id="matchup-mode-recap"></button>
      </div>
    `;

    window.scrollTo = () => {};
    window.fetch = async (url) => ({
      ok: true,
      json: async () => (String(url).includes('lineups') ? [] : leagueData)
    });

    createLeagueApp(Y2K_CONFIG);
    window.switchTab('matchups');

    const heading = document.getElementById('matchup-title-heading');
    expect(heading.textContent).toMatch(/2026 Y2K LEAGUE: WEEK \d+ (?:PLAYOFF )?(PREVIEW|RECAP)/);

    window.switchMatchupWeek(2);
    expect(heading.textContent).toContain('2026 Y2K LEAGUE: WEEK 2 RECAP');

    window.switchMatchupWeek(1);
    expect(heading.textContent).toContain('2026 Y2K LEAGUE: WEEK 1 RECAP');

    window.switchMatchupWeek(3);
    expect(heading.textContent).toContain('2026 Y2K LEAGUE: WEEK 3 RECAP');

    window.switchMatchupMode('preview');
    expect(heading.textContent).toContain('2026 Y2K LEAGUE: WEEK 3 PREVIEW');

    window.switchMatchupWeek(4);
    expect(heading.textContent).toMatch(/2026 Y2K LEAGUE: WEEK 4 (PREVIEW|RECAP)/);

    window.switchMatchupMode('preview');
    expect(heading.textContent).toContain('2026 Y2K LEAGUE: WEEK 4 PREVIEW');

    window.switchMatchupWeek(5);
    expect(heading.textContent).toMatch(/2026 Y2K LEAGUE: WEEK 5 (PREVIEW|RECAP)/);
  });

  it('should open Matchups tab toggled to recap mode with auto-expanded box score on jumpToMatchup for historical, playoff, and 2026 games (Y2K & Pride Guys)', async () => {
    const { createLeagueApp } = await import('../src/core/leagueApp.js');
    const { Y2K_CONFIG } = await import('../src/config/y2k.js');
    const { PRIDE_CONFIG } = await import('../src/config/pride.js');

    const y2kLineups = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/data/lineups/y2k_lineups.json'), 'utf-8'));
    const prideData = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/data/prideGuysData.json'), 'utf-8'));
    const prideLineups = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../public/data/lineups/pride_guys_lineups.json'), 'utf-8'));

    const buildDom = () => {
      document.body.innerHTML = `
        <div id="tab-seasons" class="tab-content"></div>
        <div id="tab-matchups" class="tab-content hidden">
          <select id="matchup-season-select"></select>
          <select id="matchup-manager-select"></select>
          <div id="matchup-week-pills-container"></div>
          <div id="matchup-title-heading"></div>
          <div id="matchup-mode-badge"></div>
          <div id="matchups-cards-container"></div>
          <button id="matchup-mode-preview" class="matchup-mode-btn"></button>
          <button id="matchup-mode-recap" class="matchup-mode-btn"></button>
        </div>
      `;
    };

    window.scrollTo = () => {};

    // 1. Y2K: jump from preview state to historical regular-season game (2025 Week 14), playoff game (2025 Week 17), and 2026 Week 1
    buildDom();
    window.LEAGUE_DATA = leagueData;
    window.fetch = async (url) => {
      if (String(url).includes('lineups')) {
        return { ok: true, json: async () => y2kLineups };
      }
      return { ok: true, json: async () => leagueData };
    };
    createLeagueApp(Y2K_CONFIG);

    const heading = document.getElementById('matchup-title-heading');
    const badge = document.getElementById('matchup-mode-badge');
    const previewBtn = document.getElementById('matchup-mode-preview');
    const recapBtn = document.getElementById('matchup-mode-recap');
    const cardsContainer = document.getElementById('matchups-cards-container');

    // Historical regular season game (2025 has no seasonData.schedule — must still open in RECAP)
    const y2k2025W14 = leagueData.allMatchups.find(m => m.seasonYear === 2025 && m.weekNumber === 14);
    await window.jumpToMatchup(2025, 14, y2k2025W14.homeOwner, y2k2025W14.awayOwner);
    expect(heading.textContent).toContain('2025 Y2K LEAGUE: WEEK 14 RECAP');
    expect(badge.textContent).toContain('POST-GAME RECAP');
    expect(recapBtn.className).toContain('bg-emerald-900');
    expect(previewBtn.className).not.toContain('bg-emerald-900');
    expect(cardsContainer.innerHTML).toContain('Box Score &amp; Best Ball');

    // Historical playoff / title game (2025 Week 17)
    const y2k2025W17 = leagueData.allMatchups.find(m => m.seasonYear === 2025 && m.weekNumber === 17);
    await window.jumpToMatchup(2025, 17, y2k2025W17.homeOwner, y2k2025W17.awayOwner);
    expect(heading.textContent).toContain('2025 Y2K LEAGUE: WEEK 17 PLAYOFF RECAP');
    expect(recapBtn.className).toContain('bg-emerald-900');

    // Clicking another week pill in historical 2025 stays in RECAP
    window.switchMatchupWeek(10);
    expect(heading.textContent).toContain('2025 Y2K LEAGUE: WEEK 10 RECAP');

    // Jumping to a 2026 Week 1 box score opens in RECAP and auto-expands the Box Score drawer
    const y2k2026W1 = leagueData.seasonData['2026'].schedule2026.find(m => m.weekNumber === 1);
    await window.jumpToMatchup(2026, 1, y2k2026W1.homeOwner, y2k2026W1.awayOwner);
    expect(heading.textContent).toContain('2026 Y2K LEAGUE: WEEK 1 RECAP');
    expect(recapBtn.className).toContain('bg-emerald-900');
    await new Promise(r => setTimeout(r, 200));
    const openedY2kDrawers = [...document.querySelectorAll('[id^="matchup-lineup-content-"]')].filter(el => !el.classList.contains('hidden'));
    expect(openedY2kDrawers.length).toBeGreaterThanOrEqual(1);

    // 2. Pride Guys: season-keyed pride_guys_lineups.json must flatten cleanly, toggle RECAP, and auto-expand Box Score drawer
    buildDom();
    window.LEAGUE_DATA = prideData;
    window.fetch = async (url) => {
      if (String(url).includes('lineups')) {
        return { ok: true, json: async () => prideLineups };
      }
      return { ok: true, json: async () => prideData };
    };
    createLeagueApp(PRIDE_CONFIG);

    const prideHeading = document.getElementById('matchup-title-heading');
    const prideRecapBtn = document.getElementById('matchup-mode-recap');
    const pridePreviewBtn = document.getElementById('matchup-mode-preview');
    const pride2025W17 = prideData.allMatchups.find(m => m.seasonYear === 2025 && m.weekNumber === 17);
    await window.jumpToMatchup(2025, 17, pride2025W17.homeOwner, pride2025W17.awayOwner);
    expect(prideHeading.textContent).toContain('2025 PRIDE GUYS: WEEK 17 PLAYOFF RECAP');
    expect(prideRecapBtn.className).toContain('bg-pink-500');
    expect(pridePreviewBtn.className).not.toContain('bg-pink-500');
    await new Promise(r => setTimeout(r, 200));
    const openedPrideDrawers = [...document.querySelectorAll('[id^="matchup-lineup-content-"]')].filter(el => !el.classList.contains('hidden'));
    expect(openedPrideDrawers.length).toBeGreaterThanOrEqual(1);
  });
});


