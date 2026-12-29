/**
 * League Records, Stat Cards, and Playoff Analytics
 */

export function isOneYearManager(ownerName) {
  if (!ownerName) return false;
  const clean = ownerName.trim();
  return clean === 'Nick' || clean === 'Torin';
}

export function formatPlayoffStageTag(stage, year) {
  const yy = String(year).slice(2);
  if (!stage) return `Playoff'${yy}`;
  const lower = stage.toLowerCase();
  if (lower.includes('cup') || lower.includes('championship') || lower.includes('1st') || lower.includes('nebuchadnezzar')) return `1st'${yy}`;
  if (lower.includes('semi')) return `SF'${yy}`;
  if (lower.includes('wild')) return `WC'${yy}`;
  if (lower.includes('3rd')) return `3rd'${yy}`;
  if (lower.includes('5th')) return `5th'${yy}`;
  if (lower.includes('consolation') || lower.includes('round robin') || lower.includes('rr')) return `RR'${yy}`;
  return `${stage}'${yy}`;
}

/**
 * Helper: Format Playoff Week / Aggregate Round Labels
 * Pre-2022 ESPN Pride Guys used 2-week playoff rounds (e.g. Weeks 14+15 and 16+17),
 * whereas Y2K and modern seasons use standard 1-week playoff rounds.
 */
export function formatPlayoffWeek(season, week, stage, isPride = false) {
  const yr = parseInt(season, 10);
  const wk = parseInt(week, 10);
  if (!yr || isNaN(yr)) return `WEEK ${week || ''}`.trim();
  
  if (isPride && yr < 2022) {
    if (yr === 2020) {
      // Pride Guys 2020 finals were in Week 14
      if (wk === 14 && stage && (stage.includes('Final') || stage.includes('3rd') || stage.includes('5th'))) return 'WEEK 14';
      if (wk === 13 || wk === 14 || (stage && (stage.includes('Semi') || stage.includes('Wild')))) return 'WEEKS 13+14';
      if (wk === 15 || wk === 16 || (stage && (stage.includes('Final') || stage.includes('3rd') || stage.includes('5th')))) return 'WEEKS 15+16';
    } else {
      // Pride Guys 2017-2021 finals were in Week 15 (in Y2K, week 15 was Semis)
      if (wk === 15 && stage && (stage.includes('Final') || stage.includes('3rd') || stage.includes('5th'))) return 'WEEK 15';
      if (wk === 14 || wk === 15 || (stage && (stage.includes('Semi') || stage.includes('Wild')))) return 'WEEKS 14+15';
      if (wk === 16 || wk === 17 || (stage && (stage.includes('Final') || stage.includes('3rd') || stage.includes('5th')))) return 'WEEKS 16+17';
    }
  }

  return `WEEK ${wk || week || ''}`.trim();
}

export function getPlayoffMatchupResult(leagueData, yr, stage) {
  if (!leagueData || !leagueData.seasonData) return null;
  const sData = leagueData.seasonData[yr];
  if (!sData || !sData.playoffMatchups) return null;
  return sData.playoffMatchups.find(m => m.stage && m.stage.toLowerCase() === stage.toLowerCase()) || null;
}

export const RECORD_CATEGORY_METADATA = {
  juggernaut: {
    key: 'juggernaut',
    title: 'JUGGERNAUT',
    playoffTitle: 'APEX PREDATOR',
    icon: '⚡',
    badge: 'Single-Game High Score',
    description: 'The highest single-game scoring explosions by a team in league history.',
    unit: 'pts',
    valuePrefix: '',
    higherIsBetter: true
  },
  featherweight: {
    key: 'featherweight',
    title: 'FEATHERWEIGHT',
    playoffTitle: 'POTATO PERFORMANCE',
    icon: '🪶',
    badge: 'Single-Game Low Score',
    description: 'The lowest single-game scoring outputs by a team in league history.',
    unit: 'pts',
    valuePrefix: '',
    higherIsBetter: false
  },
  cakewalk: {
    key: 'cakewalk',
    title: 'CAKEWALK',
    playoffTitle: 'MASSACRE',
    icon: '🍰',
    badge: 'Largest Blowout Margin',
    description: 'The most lopsided margins of victory in league history.',
    unit: 'pts',
    valuePrefix: '+',
    higherIsBetter: true
  },
  nailbiter: {
    key: 'nailbiter',
    title: 'NAILBITER',
    playoffTitle: 'CARDIAC FINISH',
    icon: '🫀',
    badge: 'Closest Margin of Victory',
    description: 'The narrowest nailbiters decided by the slimmest margins in league history.',
    unit: 'pts',
    valuePrefix: '+',
    higherIsBetter: false
  },
  gutpunch: {
    key: 'gutpunch',
    title: 'GUT PUNCH',
    playoffTitle: 'HEARTBREAK DEFEAT',
    icon: '🥊',
    badge: 'Highest Losing Score',
    description: 'The most agonizing defeats where a team put up elite points but still took the L.',
    unit: 'pts',
    valuePrefix: '',
    higherIsBetter: true
  },
  criminal: {
    key: 'criminal',
    title: 'CRIMINAL',
    playoffTitle: 'GRAND THEFT WIN',
    icon: '🦹',
    badge: 'Lowest Winning Score',
    description: 'The luckiest victories snatched with the lowest scoring outputs in league history.',
    unit: 'pts',
    valuePrefix: '',
    higherIsBetter: false
  },
  victoryLap: {
    key: 'victoryLap',
    title: 'VICTORY LAP',
    playoffTitle: 'DYNASTY RUN',
    icon: '🏎️',
    badge: 'Longest Winning Streak',
    description: 'The longest consecutive game regular-season winning streaks.',
    unit: 'WINS',
    valuePrefix: '',
    higherIsBetter: true
  },
  dumpsterFire: {
    key: 'dumpsterFire',
    title: 'DUMPSTER FIRE',
    playoffTitle: 'FREE FALL',
    icon: '🗑️',
    badge: 'Longest Losing Streak',
    description: 'The coldest consecutive game regular-season losing skids.',
    unit: 'LOSSES',
    valuePrefix: '',
    higherIsBetter: true
  }
};

export function normalizeRecordMetricKey(metricKey) {
  const key = String(metricKey || '').trim();
  if (key === 'apex') return 'juggernaut';
  if (key === 'potato') return 'featherweight';
  if (key === 'massacre') return 'cakewalk';
  if (key === 'victory') return 'victoryLap';
  if (key === 'dumpster') return 'dumpsterFire';
  return key;
}

export function formatRecordScopeLabel(season, isModernEra = false) {
  if (season === 'playoffs') {
    return isModernEra ? 'MODERN PLAYOFFS (2022+)' : 'ALL-TIME PLAYOFFS';
  }
  if (season === 'combined' || season === 'allGames') {
    return isModernEra ? 'MODERN ALL GAMES (2022+)' : 'ALL-TIME (REG + PLAYOFFS)';
  }
  if (season === 'allTime') {
    return isModernEra ? 'MODERN ERA REGULAR (2022+)' : 'ALL-TIME REGULAR SEASON';
  }
  return `${season} REGULAR SEASON`;
}

function parseTrailingYear(text) {
  const matches = String(text || '').match(/\b(19|20)\d{2}\b/g);
  return matches && matches.length > 0 ? parseInt(matches[matches.length - 1], 10) : null;
}

function applyLeaderboardLimit(items, limit) {
  if (limit === null || limit === 'all' || (typeof limit === 'number' && limit <= 0)) {
    return items;
  }
  const n = Number(limit);
  if (!Number.isFinite(n) || n <= 0) return items;
  return items.slice(0, n);
}

const STAGE_SORT_ORDER = [
  'Regular Season',
  'Wild Card',
  'Semi-Finals',
  '3rd Place Game',
  '5th Place Game',
  'Nebuchadnezzar Cup',
  'Championship Final',
  'Playoffs',
  'Playoff Streak'
];

export function getStatCardTop5(leagueData, metricKey, season, limit = 5) {
  return getStatCardLeaderboard(leagueData, metricKey, season, limit);
}

export function getStatCardLeaderboard(leagueData, metricKey, season, limit = 10) {
  if (!leagueData) return [];

  const key = normalizeRecordMetricKey(metricKey);
  const atRecords = (leagueData.seasonData && leagueData.seasonData.allTime && leagueData.seasonData.allTime.statRecords) || leagueData.allTimeStatRecords || {};
  const isCombined = season === 'combined' || season === 'allGames';
  const isMultiSeason = season === 'allTime' || season === 'playoffs' || isCombined;

  // In Playoffs scope, Victory Lap / Dumpster Fire represent consecutive playoff appearance / drought season streaks.
  if (season === 'playoffs') {
    if (key === 'victoryLap' && Array.isArray(atRecords.victoryLapList) && atRecords.victoryLapList.length > 0) {
      const mapped = atRecords.victoryLapList.map((item, idx) => ({
        rank: idx + 1,
        metricValue: item.streak,
        owner: item.owner,
        team: item.team || item.owner,
        streak: item.streak,
        valStr: item.valStr || `${item.streak} Seasons`,
        sub: item.sub || `${item.streak} Consecutive Apps`,
        stage: 'Playoff Streak',
        isPlayoff: true,
        year: item.year || parseTrailingYear(item.sub)
      }));
      return applyLeaderboardLimit(mapped, limit);
    }
    if (key === 'dumpsterFire' && Array.isArray(atRecords.dumpsterFireList) && atRecords.dumpsterFireList.length > 0) {
      const mapped = atRecords.dumpsterFireList.map((item, idx) => ({
        rank: idx + 1,
        metricValue: item.streak,
        owner: item.owner,
        team: item.team || item.owner,
        streak: item.streak,
        valStr: item.valStr || `${item.streak} Seasons`,
        sub: item.sub || `${item.streak} Consecutive Misses`,
        stage: 'Playoff Streak',
        isPlayoff: true,
        year: item.year || parseTrailingYear(item.sub)
      }));
      return applyLeaderboardLimit(mapped, limit);
    }
  }

  let matchups = (leagueData.allMatchups || []).filter(m => !m.isConsolation && m.stage !== 'Consolation Round Robin' && m.rawTier !== 'LOSERS_CONSOLATION_LADDER');
  if (season === 'playoffs') {
    matchups = matchups.filter(m => m.isPlayoff && m.homeScore > 0 && m.awayScore > 0);
    matchups = matchups.filter(m => !isOneYearManager(m.homeOwner) && !isOneYearManager(m.awayOwner));
  } else if (isCombined) {
    matchups = matchups.filter(m => m.homeScore > 0 && m.awayScore > 0);
    matchups = matchups.filter(m => !isOneYearManager(m.homeOwner) && !isOneYearManager(m.awayOwner));
  } else if (season === 'allTime') {
    matchups = matchups.filter(m => !m.isPlayoff && m.homeScore > 0 && m.awayScore > 0);
    matchups = matchups.filter(m => !isOneYearManager(m.homeOwner) && !isOneYearManager(m.awayOwner));
  } else {
    matchups = matchups.filter(m => !m.isPlayoff && m.homeScore > 0 && m.awayScore > 0 && m.seasonYear === parseInt(season, 10));
  }

  if (key === 'victoryLap' || key === 'dumpsterFire') {
    const isWinStreak = key === 'victoryLap';
    if (matchups.length === 0) {
      const fallbackList = isWinStreak ? atRecords.victoryLapList : atRecords.dumpsterFireList;
      if (Array.isArray(fallbackList) && fallbackList.length > 0) {
        const mapped = fallbackList.map((item, idx) => ({
          rank: idx + 1,
          metricValue: item.streak,
          owner: item.owner,
          team: item.team || item.owner,
          streak: item.streak,
          valStr: item.valStr || `${item.streak} Seasons`,
          sub: item.sub || (isWinStreak ? `${item.streak} Consecutive Apps` : `${item.streak} Consecutive Misses`),
          stage: isWinStreak ? 'Regular Season' : 'Regular Season',
          isPlayoff: false,
          year: item.year || parseTrailingYear(item.sub)
        }));
        return applyLeaderboardLimit(mapped, limit);
      }
      return [];
    }

    matchups.sort((a, b) => a.seasonYear !== b.seasonYear ? a.seasonYear - b.seasonYear : a.weekNumber - b.weekNumber);
    const ownerGames = {};
    matchups.forEach(m => {
      const h = m.homeOwner, a = m.awayOwner;
      if (!ownerGames[h]) ownerGames[h] = [];
      if (!ownerGames[a]) ownerGames[a] = [];
      const isPO = Boolean(m.isPlayoff);
      const stage = isPO ? (m.stage || 'Playoffs') : 'Regular Season';
      ownerGames[h].push({
        year: m.seasonYear,
        week: m.weekNumber,
        hit: isWinStreak ? (m.homeScore > m.awayScore) : (m.homeScore < m.awayScore),
        team: m.homeTeam,
        homeOwner: h,
        awayOwner: a,
        oppOwner: a,
        isPlayoff: isPO,
        stage
      });
      ownerGames[a].push({
        year: m.seasonYear,
        week: m.weekNumber,
        hit: isWinStreak ? (m.awayScore > m.homeScore) : (m.awayScore < m.homeScore),
        team: m.awayTeam,
        homeOwner: h,
        awayOwner: a,
        oppOwner: h,
        isPlayoff: isPO,
        stage
      });
    });

    const allStreaks = [];
    const unitLabel = isWinStreak ? 'WINS' : 'LOSSES';
    Object.keys(ownerGames).forEach(owner => {
      const games = ownerGames[owner];
      let curCount = 0, startG = null, endG = null, lastTeam = '';
      games.forEach((g, i) => {
        if (g.hit) {
          if (curCount === 0) startG = g;
          curCount++;
          endG = g;
          lastTeam = g.team;
          if (i === games.length - 1 || !games[i + 1].hit) {
            const yrSpan = startG.year === endG.year
              ? `${startG.year} W${startG.week}-W${endG.week}`
              : `${startG.year} W${startG.week} - ${endG.year} W${endG.week}`;
            allStreaks.push({
              owner,
              team: lastTeam,
              streak: curCount,
              metricValue: curCount,
              valStr: `${curCount} ${unitLabel}`,
              sub: yrSpan,
              startYear: startG.year,
              endYear: endG.year,
              year: endG.year,
              week: endG.week,
              homeOwner: endG.homeOwner,
              awayOwner: endG.awayOwner,
              oppOwner: endG.oppOwner,
              isPlayoff: Boolean(endG.isPlayoff),
              stage: endG.stage
            });
            curCount = 0;
          }
        } else {
          curCount = 0;
        }
      });
    });

    allStreaks.sort((a, b) => {
      if (b.streak !== a.streak) return b.streak - a.streak;
      if (b.endYear !== a.endYear) return b.endYear - a.endYear;
      if ((b.week || 0) !== (a.week || 0)) return (b.week || 0) - (a.week || 0);
      return String(a.owner || '').localeCompare(String(b.owner || ''));
    });

    const ranked = allStreaks.map((item, idx) => ({ ...item, rank: idx + 1 }));
    return applyLeaderboardLimit(ranked, limit);
  }

  const list = [];
  matchups.forEach(m => {
    const yr = m.seasonYear, wk = m.weekNumber;
    const hS = m.homeScore, aS = m.awayScore;
    const hO = m.homeOwner, aO = m.awayOwner;
    const hT = m.homeTeam, aT = m.awayTeam;
    const margin = Math.round(Math.abs(hS - aS) * 100) / 100;
    const isPO = Boolean(m.isPlayoff);
    const stage = isPO ? (m.stage || 'Playoffs') : 'Regular Season';
    const stageStr = m.stage ? ` (${m.stage})` : (isPO && isCombined ? ' (Playoffs)' : '');
    const yrPrefix = isMultiSeason ? `${yr} ` : '';

    if (key === 'juggernaut' || key === 'featherweight') {
      list.push({ owner: hO, team: hT, oppTeam: aT, score: hS, metricValue: hS, teamScore: hS, oppScore: aS, margin, isPlayoff: isPO, stage, valStr: `${hS.toFixed(2)} pts`, sub: `${yrPrefix}W${wk}${stageStr} vs ${aO} (${hS.toFixed(1)}-${aS.toFixed(1)})`, year: yr, week: wk, homeOwner: hO, awayOwner: aO, oppOwner: aO });
      list.push({ owner: aO, team: aT, oppTeam: hT, score: aS, metricValue: aS, teamScore: aS, oppScore: hS, margin, isPlayoff: isPO, stage, valStr: `${aS.toFixed(2)} pts`, sub: `${yrPrefix}W${wk}${stageStr} vs ${hO} (${aS.toFixed(1)}-${hS.toFixed(1)})`, year: yr, week: wk, homeOwner: hO, awayOwner: aO, oppOwner: hO });
    } else if (hS !== aS) {
      const wS = hS > aS ? hS : aS, wO = hS > aS ? hO : aO, wT = hS > aS ? hT : aT;
      const lS = hS > aS ? aS : hS, lO = hS > aS ? aO : hO, lT = hS > aS ? aT : hT;

      if (key === 'cakewalk' || key === 'nailbiter') {
        list.push({ owner: wO, team: wT, oppTeam: lT, margin, metricValue: margin, teamScore: wS, oppScore: lS, isPlayoff: isPO, stage, valStr: `+${margin.toFixed(2)} pts`, sub: `${yrPrefix}W${wk}${stageStr} vs ${lO} (${wS.toFixed(1)}-${lS.toFixed(1)})`, year: yr, week: wk, homeOwner: hO, awayOwner: aO, oppOwner: lO });
      } else if (key === 'gutpunch') {
        list.push({ owner: lO, team: lT, oppTeam: wT, score: lS, metricValue: lS, teamScore: lS, oppScore: wS, margin, isPlayoff: isPO, stage, valStr: `${lS.toFixed(2)} pts`, sub: `${yrPrefix}W${wk}${stageStr} vs ${wO} (Lost ${lS.toFixed(1)}-${wS.toFixed(1)})`, year: yr, week: wk, homeOwner: hO, awayOwner: aO, oppOwner: wO });
      } else if (key === 'criminal') {
        list.push({ owner: wO, team: wT, oppTeam: lT, score: wS, metricValue: wS, teamScore: wS, oppScore: lS, margin, isPlayoff: isPO, stage, valStr: `${wS.toFixed(2)} pts`, sub: `${yrPrefix}W${wk}${stageStr} vs ${lO} (Won ${wS.toFixed(1)}-${lS.toFixed(1)})`, year: yr, week: wk, homeOwner: hO, awayOwner: aO, oppOwner: lO });
      }
    }
  });

  const tieBreak = (a, b) => {
    if ((b.year || 0) !== (a.year || 0)) return (b.year || 0) - (a.year || 0);
    if ((b.week || 0) !== (a.week || 0)) return (b.week || 0) - (a.week || 0);
    return String(a.owner || '').localeCompare(String(b.owner || ''));
  };

  if (key === 'juggernaut') list.sort((a, b) => (b.score !== a.score ? b.score - a.score : tieBreak(a, b)));
  else if (key === 'featherweight') list.sort((a, b) => (a.score !== b.score ? a.score - b.score : tieBreak(a, b)));
  else if (key === 'cakewalk') list.sort((a, b) => (b.margin !== a.margin ? b.margin - a.margin : tieBreak(a, b)));
  else if (key === 'nailbiter') list.sort((a, b) => (a.margin !== b.margin ? a.margin - b.margin : tieBreak(a, b)));
  else if (key === 'gutpunch') list.sort((a, b) => (b.score !== a.score ? b.score - a.score : tieBreak(a, b)));
  else if (key === 'criminal') list.sort((a, b) => (a.score !== b.score ? a.score - b.score : tieBreak(a, b)));

  const ranked = list.map((item, idx) => ({ ...item, rank: idx + 1 }));
  return applyLeaderboardLimit(ranked, limit);
}

/**
 * Queries, filters, sorts, and slices a stat record leaderboard while preserving
 * each entry's true unfiltered all-time/scope #rank.
 */
export function queryRecordLeaderboard({
  leagueData,
  metricKey,
  season = 'allTime',
  manager = 'all',
  seasonFilter = 'all',
  stageFilter = 'all',
  search = '',
  sortBy = 'rank',
  sortDir = 'asc',
  limit = 10
} = {}) {
  const allItems = getStatCardLeaderboard(leagueData, metricKey, season, null);

  const availableManagers = [...new Set(allItems.map(item => item.owner).filter(Boolean))]
    .sort((a, b) => String(a).localeCompare(String(b)));

  const availableYears = [...new Set(allItems.map(item => item.year).filter(y => Number.isFinite(Number(y))))]
    .map(y => Number(y))
    .sort((a, b) => b - a);

  const availableStages = [...new Set(allItems.map(item => item.stage).filter(Boolean))]
    .sort((a, b) => {
      const idxA = STAGE_SORT_ORDER.indexOf(a);
      const idxB = STAGE_SORT_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return String(a).localeCompare(String(b));
    });

  const cleanSearch = String(search || '').trim().toLowerCase();
  const isFiltered = Boolean(
    (manager && manager !== 'all') ||
    (seasonFilter && seasonFilter !== 'all') ||
    (stageFilter && stageFilter !== 'all') ||
    cleanSearch.length > 0
  );

  const filtered = allItems.filter(item => {
    if (manager && manager !== 'all' && item.owner !== manager) return false;
    if (seasonFilter && seasonFilter !== 'all' && String(item.year) !== String(seasonFilter)) return false;
    if (stageFilter && stageFilter !== 'all') {
      if (stageFilter === '__playoffs__' && !item.isPlayoff) return false;
      if (stageFilter === '__regular__' && item.isPlayoff) return false;
      if (stageFilter !== '__playoffs__' && stageFilter !== '__regular__' && item.stage !== stageFilter) return false;
    }
    if (cleanSearch) {
      const haystack = [item.owner, item.team, item.oppOwner, item.oppTeam, item.sub, item.stage, item.year]
        .filter(v => v !== undefined && v !== null)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(cleanSearch)) return false;
    }
    return true;
  });

  const normalizedSortBy = sortBy || 'rank';
  const normalizedSortDir = sortDir === 'desc' ? 'desc' : 'asc';
  const dirMul = normalizedSortDir === 'desc' ? -1 : 1;
  const isDefaultSort = normalizedSortBy === 'rank' && normalizedSortDir === 'asc';

  const sorted = filtered.slice().sort((a, b) => {
    let cmp = 0;
    if (normalizedSortBy === 'rank') {
      cmp = (a.rank || 0) - (b.rank || 0);
    } else if (normalizedSortBy === 'value') {
      const valA = a.metricValue ?? a.score ?? a.margin ?? a.streak ?? 0;
      const valB = b.metricValue ?? b.score ?? b.margin ?? b.streak ?? 0;
      cmp = valA - valB;
    } else if (normalizedSortBy === 'year') {
      const yrA = Number(a.year) || 0;
      const yrB = Number(b.year) || 0;
      cmp = yrA - yrB;
      if (cmp === 0) {
        cmp = (Number(a.week) || 0) - (Number(b.week) || 0);
      }
    } else if (normalizedSortBy === 'owner') {
      cmp = String(a.owner || '').localeCompare(String(b.owner || ''));
    } else if (normalizedSortBy === 'margin') {
      const mA = a.margin !== undefined && a.margin !== null ? Number(a.margin) : -1;
      const mB = b.margin !== undefined && b.margin !== null ? Number(b.margin) : -1;
      cmp = mA - mB;
    } else if (normalizedSortBy === 'teamScore') {
      const sA = a.teamScore !== undefined && a.teamScore !== null ? Number(a.teamScore) : (Number(a.score) || 0);
      const sB = b.teamScore !== undefined && b.teamScore !== null ? Number(b.teamScore) : (Number(b.score) || 0);
      cmp = sA - sB;
    }
    if (cmp !== 0) return cmp * dirMul;
    return (a.rank || 0) - (b.rank || 0);
  });

  const sliced = applyLeaderboardLimit(sorted, limit);

  return {
    items: sliced,
    top3Unfiltered: allItems.slice(0, 3),
    totalUnfiltered: allItems.length,
    totalMatched: filtered.length,
    availableManagers,
    availableYears,
    availableStages,
    isFiltered,
    isDefaultSort
  };
}

export function getGlobalAllTimeStatRecords(leagueData) {
  if (!leagueData || !leagueData.allMatchups) return {};
  let maxJug = null, minFeath = null, maxCake = null, minNail = null, maxHb = null, minCrim = null;

  leagueData.allMatchups.forEach(m => {
    if (m.isConsolation || m.stage === 'Consolation Round Robin' || m.rawTier === 'LOSERS_CONSOLATION_LADDER') return;
    if (isOneYearManager(m.homeOwner) || isOneYearManager(m.awayOwner)) return;

    const yr = m.seasonYear, wk = m.weekNumber;
    const hS = m.homeScore, aS = m.awayScore;
    const hO = m.homeOwner, aO = m.awayOwner;
    const hT = m.homeTeam, aT = m.awayTeam;
    const margin = Math.round(Math.abs(hS - aS) * 100) / 100;

    if (!maxJug || hS > maxJug.score) maxJug = { score: hS, owner: hO, team: hT, week: `${yr} W${wk}` };
    if (!maxJug || aS > maxJug.score) maxJug = { score: aS, owner: aO, team: aT, week: `${yr} W${wk}` };
    if (!minFeath || hS < minFeath.score) minFeath = { score: hS, owner: hO, team: hT, week: `${yr} W${wk}` };
    if (!minFeath || aS < minFeath.score) minFeath = { score: aS, owner: aO, team: aT, week: `${yr} W${wk}` };

    if (hS !== aS) {
      const wS = hS > aS ? hS : aS, wO = hS > aS ? hO : aO, wT = hS > aS ? hT : aT;
      const lS = hS > aS ? aS : hS, lO = hS > aS ? aO : hO, lT = hS > aS ? aT : hT;

      if (!maxCake || margin > maxCake.margin) maxCake = { margin: margin, winnerScore: wS, loserScore: lS, owner: wO, team: wT, week: `${yr} W${wk}` };
      if (!minNail || margin < minNail.margin) minNail = { margin: margin, winnerScore: wS, loserScore: lS, owner: wO, team: wT, week: `${yr} W${wk}` };
      if (!maxHb || lS > maxHb.score) maxHb = { score: lS, owner: lO, team: lT, week: `${yr} W${wk}` };
      if (!minCrim || wS < minCrim.score) minCrim = { score: wS, owner: wO, team: wT, week: `${yr} W${wk}` };
    }
  });

  return {
    juggernaut: maxJug,
    featherweight: minFeath,
    cakewalk: maxCake,
    nailbiter: minNail,
    heartbreak: maxHb,
    criminal: minCrim,
    victoryLap: { length: 6, owner: 'Dylan', team: 'Globo Gym', weeks: '2025 Weeks 11-17' },
    dumpsterFire: { length: 6, owner: 'Dustin', team: 'Dusty’s Dingleberries', weeks: '2025 Weeks 3-8' }
  };
}
