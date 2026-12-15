/**
 * Matchups View Component: 5-Across Standing-Sorted Cards & Manager Season Game Log
 */
import { CRT_THEME, pickTheme, resolveThemeMode } from '../theme/theme.js';
import { buildMatchupLineupCardHtml } from './managerialView.js';

/**
 * Formats a playoff stage tag for game log display
 */
export function formatPlayoffStageTag(stage, year) {
  if (!stage) return `Playoff'${String(year).slice(2)}`;
  const s = stage.toLowerCase();
  if (s.includes('semi')) return `Semifinal'${String(year).slice(2)}`;
  if (s.includes('3rd') || s.includes('bronze')) return `🥉 3rd Place'${String(year).slice(2)}`;
  if (s.includes('champ') || s.includes('final') || s.includes('1st')) return `🏆 Finals'${String(year).slice(2)}`;
  if (s.includes('consol') || s.includes('toilet') || s.includes('sacko')) return `Consolation'${String(year).slice(2)}`;
  return `Playoffs'${String(year).slice(2)}`;
}

/**
 * Sorts weekly matchups by team standing ranks (e.g. #1 vs #4, #2 vs #3, etc.)
 */
export function sortMatchupsByStandingRank(matchups, rankMap) {
  return [...matchups].sort((mA, mB) => {
    const rA1 = rankMap[mA.homeOwner]?.rank || 99;
    const rA2 = rankMap[mA.awayOwner]?.rank || 99;
    const rB1 = rankMap[mB.homeOwner]?.rank || 99;
    const rB2 = rankMap[mB.awayOwner]?.rank || 99;

    const minA = Math.min(rA1, rA2);
    const minB = Math.min(rB1, rB2);

    if (minA !== minB) return minA - minB;
    return (rA1 + rA2) - (rB1 + rB2);
  });
}

/**
 * Computes stakes (H2H record, active streak games, and playoff history) between two owners
 */
export function computeMatchupStakes({
  o1,
  o2,
  season = 2025,
  week = 1,
  customM = null,
  allMatchups = [],
  mode = 'recap'
}) {
  const currentSeason = Number(season);
  const currentWeek = Number(week);
  const isRecap = (mode === 'recap');

  // Fallback to window.LEAGUE_DATA.allMatchups if allMatchups array is empty
  const sourceMatchups = (allMatchups && allMatchups.length > 0)
    ? allMatchups
    : (typeof window !== 'undefined' && window.LEAGUE_DATA?.allMatchups ? window.LEAGUE_DATA.allMatchups : []);

  // Filter completed games between o1 and o2 played strictly before (in preview) or through (in recap) the current matchup
  const pastGames = sourceMatchups
    .filter(m => {
      const isPair = (m.homeOwner === o1 && m.awayOwner === o2) || (m.homeOwner === o2 && m.awayOwner === o1);
      if (!isPair) return false;
      const yr = Number(m.seasonYear ?? m.year ?? 0);
      const wk = Number(m.weekNumber ?? m.week ?? 0);
      if (yr > currentSeason) return false;
      if (yr === currentSeason) {
        if (isRecap ? (wk > currentWeek) : (wk >= currentWeek)) return false;
      }
      const sH = Number(m.homeScore || 0);
      const sA = Number(m.awayScore || 0);
      return (sH > 0 || sA > 0);
    })
    .sort((a, b) => {
      const yrA = Number(a.seasonYear ?? a.year ?? 0);
      const yrB = Number(b.seasonYear ?? b.year ?? 0);
      if (yrA !== yrB) return yrA - yrB;
      return (Number(a.weekNumber ?? a.week ?? 0)) - (Number(b.weekNumber ?? b.week ?? 0));
    });

  // Calculate lifetime H2H record from perspective of o1 (top team) vs o2 (bottom team)
  let o1Wins = 0, o2Wins = 0, ties = 0;
  pastGames.forEach(m => {
    const sH = Number(m.homeScore || 0);
    const sA = Number(m.awayScore || 0);
    if (m.homeOwner === o1) {
      if (sH > sA) o1Wins++;
      else if (sA > sH) o2Wins++;
      else ties++;
    } else {
      if (sA > sH) o1Wins++;
      else if (sH > sA) o2Wins++;
      else ties++;
    }
  });

  const isFlipped = Boolean(customM && customM.homeOwner === o2 && customM.awayOwner === o1);
  function formatFallbackRecord(rawStr) {
    if (!rawStr) return rawStr;
    const str = String(rawStr).trim();
    if (!isFlipped) return str;
    return str.replace(/^(\d+)-(\d+)(.*)$/, (match, p1, p2, rest) => `${p2}-${p1}${rest}`);
  }

  let h2hClean = `${o1Wins}-${o2Wins}${ties > 0 ? `-${ties}` : ''}`;
  let h2hFull = h2hClean;

  if (pastGames.length === 0) {
    if (isRecap) {
      if (customM && (customM.h2hPostWeek || customM.h2hPostWeek1 || customM.recapH2H)) {
        const recH2h = formatFallbackRecord(customM.h2hPostWeek || customM.h2hPostWeek1 || customM.recapH2H);
        h2hFull = recH2h;
        h2hClean = recH2h.replace(/\s*\(.*?\)/g, '').trim();
      }
    } else {
      if (customM && (customM.h2h || customM.seasonH2H)) {
        const customH2hStr = formatFallbackRecord(customM.h2h || customM.seasonH2H);
        h2hFull = customH2hStr;
        h2hClean = customH2hStr.replace(/\s*\(.*?\)/g, '').trim();
      }
    }
  }

  // Calculate active winning streak games
  const streakGames = [];
  let streakLeader = null;
  let streakCount = 0;

  if (pastGames.length > 0) {
    const lastGame = pastGames[pastGames.length - 1];
    const sH = Number(lastGame.homeScore || 0);
    const sA = Number(lastGame.awayScore || 0);
    if (sH !== sA) {
      streakLeader = sH > sA ? lastGame.homeOwner : lastGame.awayOwner;
      for (let i = pastGames.length - 1; i >= 0; i--) {
        const gm = pastGames[i];
        const gh = Number(gm.homeScore || 0);
        const ga = Number(gm.awayScore || 0);
        const gWinner = gh > ga ? gm.homeOwner : (ga > gh ? gm.awayOwner : null);
        if (gWinner === streakLeader) {
          const gLoser = gWinner === gm.homeOwner ? gm.awayOwner : gm.homeOwner;
          streakGames.push({
            year: Number(gm.seasonYear ?? gm.year),
            week: Number(gm.weekNumber ?? gm.week),
            stage: gm.stage || (gm.isPlayoff ? 'Playoffs' : 'Regular Season'),
            winner: gWinner,
            loser: gLoser,
            winnerScore: Math.max(gh, ga),
            loserScore: Math.min(gh, ga),
            margin: Math.abs(gh - ga)
          });
        } else {
          break;
        }
      }
      streakCount = streakGames.length;
    }
  }

  // Parse customM.streak if available for fallback or enhancement
  if (customM && customM.streak !== undefined && customM.streak !== null) {
    const sStr = String(customM.streak).trim();
    if (sStr === '0' || sStr.toLowerCase() === 'none') {
      if (streakGames.length === 0) {
        streakLeader = null;
        streakCount = 0;
      }
    } else {
      const match = sStr.match(/^([A-Za-z0-9_'\s]+?)\s*(?:W)?(\d+)(?:[,\s]*\((.*?)\)|,\s*(.*))?$/);
      if (match) {
        const parsedLeader = match[1].trim();
        const parsedCount = parseInt(match[2], 10);
        const parsedDetail = match[3] || match[4] || '';
        if (streakGames.length === 0 && parsedCount > 0) {
          streakLeader = parsedLeader;
          streakCount = parsedCount;
          let synWk = 1, synYr = 2025, synWScore = 0, synLScore = 0;
          const dMatch = parsedDetail.match(/Wk(\d+)(?:'(\d+))?(?:,\s*([\d.]+)-([\d.]+))?/i);
          if (dMatch) {
            synWk = parseInt(dMatch[1], 10);
            synYr = dMatch[2] ? (parseInt(dMatch[2], 10) < 100 ? 2000 + parseInt(dMatch[2], 10) : parseInt(dMatch[2], 10)) : 2025;
            synWScore = dMatch[3] ? parseFloat(dMatch[3]) : 0;
            synLScore = dMatch[4] ? parseFloat(dMatch[4]) : 0;
          }
          const synLoser = (parsedLeader === o1) ? o2 : o1;
          streakGames.push({
            year: synYr,
            week: synWk,
            stage: 'Regular Season',
            winner: parsedLeader,
            loser: synLoser,
            winnerScore: synWScore,
            loserScore: synLScore,
            margin: Math.abs(synWScore - synLScore)
          });
        }
      }
    }
  }

  let streakClean = '0';
  if (streakCount > 0 && streakLeader) {
    streakClean = `${streakLeader} ${streakCount}`;
  }
  let streakFull = streakClean;
  if (isRecap) {
    if (streakCount > 0 && streakGames.length > 0) {
      const topG = streakGames[0];
      streakFull = `${streakLeader} ${streakCount} (Wk${topG.week}'${String(topG.year).slice(-2)}, ${topG.winnerScore.toFixed(2)}-${topG.loserScore.toFixed(2)})`;
    } else if (customM && (customM.streakPostWeek || customM.streakPostWeek1 || customM.recapStreak)) {
      streakFull = String(customM.streakPostWeek || customM.streakPostWeek1 || customM.recapStreak);
    }
  } else {
    if (streakCount > 0 && streakGames.length > 0) {
      const topG = streakGames[0];
      streakFull = `${streakLeader} ${streakCount} (Wk${topG.week}'${String(topG.year).slice(-2)}, ${topG.winnerScore.toFixed(2)}-${topG.loserScore.toFixed(2)})`;
    } else if (customM && customM.streak !== undefined && customM.streak !== null) {
      streakFull = String(customM.streak);
    }
  }

  // Calculate historical playoff matchups
  const playoffGames = pastGames
    .filter(m => Boolean(m.isPlayoff || (m.stage && !m.stage.toLowerCase().includes('regular'))))
    .map(m => {
      const gh = Number(m.homeScore || 0);
      const ga = Number(m.awayScore || 0);
      const winner = gh > ga ? m.homeOwner : (ga > gh ? m.awayOwner : (m.winner || 'Tie'));
      const loser = winner === m.homeOwner ? m.awayOwner : m.homeOwner;
      return {
        year: Number(m.seasonYear ?? m.year),
        week: Number(m.weekNumber ?? m.week),
        stage: m.stage || (Number(m.weekNumber ?? m.week) >= 17 ? 'Finals' : (Number(m.weekNumber ?? m.week) === 16 ? 'Semifinals' : 'Playoffs')),
        winner,
        loser,
        winnerScore: Math.max(gh, ga),
        loserScore: Math.min(gh, ga),
        margin: Math.abs(gh - ga)
      };
    })
    .reverse(); // Most recent first

  // Parse customM.playoffs if available and playoffGames is empty
  if (playoffGames.length === 0 && customM && (customM.playoffs || customM.playoffH2H)) {
    const pStr = String(customM.playoffs || customM.playoffH2H).trim();
    if (pStr && pStr !== '0-0') {
      const match = pStr.match(/^(\d+-\d+)(?:[,\s]*\((.*?)\)|,\s*(.*))?$/);
      if (match) {
        const pDetail = match[2] || match[3] || '';
        if (pDetail) {
          const dMatch = pDetail.match(/([A-Za-z0-9_]+)'?(\d+)?(?:,\s*([\d.]+)-([\d.]+))?/i);
          if (dMatch) {
            const synStage = dMatch[1];
            const synYr = dMatch[2] ? (parseInt(dMatch[2], 10) < 100 ? 2000 + parseInt(dMatch[2], 10) : parseInt(dMatch[2], 10)) : 2025;
            const synWScore = dMatch[3] ? parseFloat(dMatch[3]) : 0;
            const synLScore = dMatch[4] ? parseFloat(dMatch[4]) : 0;
            playoffGames.push({
              year: synYr,
              week: 17,
              stage: synStage,
              winner: o1,
              loser: o2,
              winnerScore: synWScore,
              loserScore: synLScore,
              margin: Math.abs(synWScore - synLScore)
            });
          }
        }
      }
    }
  }

  let o1PlayoffWins = playoffGames.filter(g => g.winner === o1).length;
  let o2PlayoffWins = playoffGames.filter(g => g.winner === o2).length;
  let playoffRec = `${o1PlayoffWins}-${o2PlayoffWins}`;

  if (playoffGames.length === 0 && customM && (customM.playoffs || customM.playoffH2H)) {
    const pRaw = String(customM.playoffs || customM.playoffH2H);
    const cleanRec = pRaw.replace(/\s*\(.*?\)/g, '').split(',')[0].trim();
    if (cleanRec) playoffRec = cleanRec;
  }

  let playoffClean = playoffRec;
  let playoffFull = playoffRec;
  if (customM && customM.playoffs) {
    playoffFull = String(customM.playoffs);
  } else if (customM && customM.playoffH2H) {
    playoffFull = String(customM.playoffH2H);
  } else if (playoffGames.length > 0) {
    const topP = playoffGames[0];
    playoffFull = `${playoffRec} (${topP.stage}'${String(topP.year).slice(-2)}, ${topP.winnerScore.toFixed(2)}-${topP.loserScore.toFixed(2)})`;
  }

  return {
    h2hStr: h2hClean,
    h2hClean,
    h2hFull,
    streakLeader,
    streakCount,
    streakGames,
    streakClean,
    streakFull,
    playoffRec,
    playoffGames,
    playoffClean,
    playoffFull
  };
}

export const Y2K_2026_PRESEASON_STANDINGS = [
  { rank: 1, ownerName: 'Dylan', teamName: 'Globo Gym' },
  { rank: 2, ownerName: 'Phillip', teamName: 'Ho Chi Win City' },
  { rank: 3, ownerName: 'Jasper', teamName: "Blue's Balls" },
  { rank: 4, ownerName: 'Tess', teamName: 'Tess Finesse' },
  { rank: 5, ownerName: 'Trace', teamName: 'Gl Hf (you’re gay)' },
  { rank: 6, ownerName: 'Casey', teamName: 'AARPFL' },
  { rank: 7, ownerName: 'Mike', teamName: 'IRKed' },
  { rank: 8, ownerName: 'Boaz', teamName: 'Aaron codger' },
  { rank: 9, ownerName: 'Dustin', teamName: 'Dusty’s Dingleberries' },
  { rank: 10, ownerName: 'Ryan', teamName: 'Donkey Squad' },
  { rank: 11, ownerName: 'Cooper', teamName: 'Trenches cooper' },
  { rank: 12, ownerName: 'Alex', teamName: 'Darnold Schwarzenegger' }
];

export const PRIDE_2026_PRESEASON_STANDINGS = [
  { rank: 1, ownerName: 'Dylan Soth', teamName: 'Human Eros TDs' },
  { rank: 2, ownerName: 'Sean Belcher', teamName: 'Milkshake Baddies' },
  { rank: 3, ownerName: 'Michael Anderson', teamName: 'CTESPN' },
  { rank: 4, ownerName: 'Tyler Hicks', teamName: "tyler's Talented Team" },
  { rank: 5, ownerName: 'Brodie Pirtle', teamName: 'BloodSword2000' },
  { rank: 6, ownerName: 'Austin Geller', teamName: 'Football' },
  { rank: 7, ownerName: 'Trace Bakulich', teamName: 'ProudER' },
  { rank: 8, ownerName: 'Brendan Sanders', teamName: 'Stroking my penix' },
  { rank: 9, ownerName: 'Phillip Busick', teamName: 'Joey Chestnuts' },
  { rank: 10, ownerName: 'Andrew Wilson', teamName: 'L Central' },
  { rank: 11, ownerName: 'Nathan Wells', teamName: 'Defense Contractor #1' },
  { rank: 12, ownerName: "Aidan O'Sullivan", teamName: 'JD Vance in Drag' }
];

/**
 * Computes weekly rank map and win-loss record for each manager based on week and mode:
 * - In Week 1 Preview: resets ranks to pre-season order with 0-0 records.
 * - In Week N Preview (N > 1): ranks and records are computed from completed games strictly before Week N (< N),
 *   preserving the standings as they were entering the week.
 * - In Week N Recap: ranks and records are computed from completed games through Week N (<= N),
 *   updating standings to reflect Week N results.
 */
export function getWeeklyRankMap({
  season = 2026,
  week = 1,
  mode = 'recap',
  sData = null,
  allMatchups = [],
  commentary = null
}) {
  const currentSeason = Number(season);
  const currentWeek = Number(week);
  const isRecap = (mode === 'recap');

  const rankMap = {};

  // Case 1: Pre-season / Week 1 Preview -> 0-0 records with pre-season order
  if (currentWeek === 1 && !isRecap) {
    // 1. Check sData.preSeasonStandings
    if (sData?.preSeasonStandings && Array.isArray(sData.preSeasonStandings) && sData.preSeasonStandings.length > 0) {
      sData.preSeasonStandings.forEach((st, idx) => {
        const owner = st.ownerName || st.owner;
        if (owner) {
          rankMap[owner] = { rank: st.rank || (idx + 1), rec: '0-0' };
        }
      });
    }

    // 2. Static 2026 pre-season fallback if sData.preSeasonStandings is missing
    if (Object.keys(rankMap).length === 0 && currentSeason === 2026) {
      const isPride = (sData?.standings || []).some(st => (st.ownerName || st.owner || '').includes('Soth') || (st.ownerName || st.owner || '').includes("O'Sullivan"));
      const fallbackList = isPride ? PRIDE_2026_PRESEASON_STANDINGS : Y2K_2026_PRESEASON_STANDINGS;
      fallbackList.forEach((st, idx) => {
        rankMap[st.ownerName] = { rank: st.rank || (idx + 1), rec: '0-0' };
      });
    }

    // 3. Check commentary matchups for any pre-season homeRank / awayRank
    const weekCommentary = commentary || (typeof window !== 'undefined' && window.LEAGUE_DATA?.weeklyCommentary?.[String(currentSeason)]?.[String(currentWeek)]);
    if (weekCommentary?.matchups && Array.isArray(weekCommentary.matchups)) {
      weekCommentary.matchups.forEach(cm => {
        if (cm.homeOwner && cm.homeRank != null && !rankMap[cm.homeOwner]) {
          rankMap[cm.homeOwner] = { rank: cm.homeRank, rec: '0-0' };
        }
        if (cm.awayOwner && cm.awayRank != null && !rankMap[cm.awayOwner]) {
          rankMap[cm.awayOwner] = { rank: cm.awayRank, rec: '0-0' };
        }
      });
    }

    // 4. Fallback for older historical seasons
    if (Object.keys(rankMap).length === 0 && sData?.standings && Array.isArray(sData.standings)) {
      sData.standings.forEach((st, idx) => {
        const owner = st.ownerName || st.owner;
        if (owner) {
          rankMap[owner] = { rank: st.rank || (idx + 1), rec: '0-0' };
        }
      });
    }

    return rankMap;
  }

  // Case 2: Week N Recap (<= N) or Week N Preview for N > 1 (< N)
  let sourceMatchups = (allMatchups && allMatchups.length > 0)
    ? allMatchups
    : (typeof window !== 'undefined' && window.LEAGUE_DATA?.allMatchups ? window.LEAGUE_DATA.allMatchups : (sData?.schedule || sData?.schedule2026 || []));

  // If allMatchups lacks completed scores for currentSeason but sData.schedule2026 has them, use schedule2026
  if (sData?.schedule2026 && Array.isArray(sData.schedule2026)) {
    const s26Scores = sData.schedule2026.some(m => Number(m.homeScore || 0) > 0 || Number(m.awayScore || 0) > 0);
    const srcScores = sourceMatchups.some(m => Number(m.seasonYear ?? m.year) === currentSeason && (Number(m.homeScore || 0) > 0 || Number(m.awayScore || 0) > 0));
    if (s26Scores && !srcScores) {
      sourceMatchups = sData.schedule2026;
    }
  }

  const ownerStatsTarget = {};

  // Initialize known owners so every team appears in the standings
  if (sData?.preSeasonStandings && Array.isArray(sData.preSeasonStandings)) {
    sData.preSeasonStandings.forEach(st => {
      const owner = st.ownerName || st.owner;
      if (owner && !ownerStatsTarget[owner]) {
        ownerStatsTarget[owner] = { owner, w: 0, l: 0, t: 0, pf: 0, pa: 0 };
      }
    });
  }
  if (sData?.standings && Array.isArray(sData.standings)) {
    sData.standings.forEach(st => {
      const owner = st.ownerName || st.owner;
      if (owner && !ownerStatsTarget[owner]) {
        ownerStatsTarget[owner] = { owner, w: 0, l: 0, t: 0, pf: 0, pa: 0 };
      }
    });
  }

  sourceMatchups
    .filter(m => {
      const yr = Number(m.seasonYear ?? m.year ?? 0);
      const wk = Number(m.weekNumber ?? m.week ?? 0);
      if (yr !== currentSeason) return false;
      if (isRecap ? wk > currentWeek : wk >= currentWeek) return false;
      if (m.isPlayoff) return false;
      const sH = Number(m.homeScore || 0);
      const sA = Number(m.awayScore || 0);
      return (sH > 0 || sA > 0);
    })
    .forEach(m => {
      const h = m.homeOwner, a = m.awayOwner;
      const sH = Number(m.homeScore || 0), sA = Number(m.awayScore || 0);
      if (!ownerStatsTarget[h]) ownerStatsTarget[h] = { owner: h, w: 0, l: 0, t: 0, pf: 0, pa: 0 };
      if (!ownerStatsTarget[a]) ownerStatsTarget[a] = { owner: a, w: 0, l: 0, t: 0, pf: 0, pa: 0 };
      ownerStatsTarget[h].pf += sH;
      ownerStatsTarget[h].pa += sA;
      ownerStatsTarget[a].pf += sA;
      ownerStatsTarget[a].pa += sH;

      if (sH > sA) {
        ownerStatsTarget[h].w++;
        ownerStatsTarget[a].l++;
      } else if (sA > sH) {
        ownerStatsTarget[a].w++;
        ownerStatsTarget[h].l++;
      } else if (sH === sA && (sH > 0 || sA > 0)) {
        ownerStatsTarget[h].t++;
        ownerStatsTarget[a].t++;
      }
    });

  const ownersList = Object.values(ownerStatsTarget);
  const totalGamesPlayed = ownersList.reduce((sum, o) => sum + o.w + o.l + o.t, 0);

  // If no completed games found before this cutoff (e.g. previewing future week with no games yet),
  // fallback to pre-season standings
  if (totalGamesPlayed === 0) {
    if (sData?.preSeasonStandings && Array.isArray(sData.preSeasonStandings)) {
      sData.preSeasonStandings.forEach((st, idx) => {
        const owner = st.ownerName || st.owner;
        if (owner) rankMap[owner] = { rank: st.rank || (idx + 1), rec: '0-0' };
      });
      return rankMap;
    }
    if (currentSeason === 2026) {
      const isPride = (sData?.standings || []).some(st => (st.ownerName || st.owner || '').includes('Soth') || (st.ownerName || st.owner || '').includes("O'Sullivan"));
      const fallbackList = isPride ? PRIDE_2026_PRESEASON_STANDINGS : Y2K_2026_PRESEASON_STANDINGS;
      fallbackList.forEach((st, idx) => {
        rankMap[st.ownerName] = { rank: st.rank || (idx + 1), rec: '0-0' };
      });
      return rankMap;
    }
  }

  ownersList.sort((a, b) => {
    const totalA = a.w + a.l + a.t || 1;
    const totalB = b.w + b.l + b.t || 1;
    const pctA = (a.w + 0.5 * a.t) / totalA;
    const pctB = (b.w + 0.5 * b.t) / totalB;
    if (pctB !== pctA) return pctB - pctA;
    if (b.w !== a.w) return b.w - a.w;
    return b.pf - a.pf;
  });

  ownersList.forEach((st, idx) => {
    const recStr = st.t > 0 ? `${st.w}-${st.l}-${st.t}` : `${st.w}-${st.l}`;
    rankMap[st.owner] = { rank: idx + 1, rec: recStr };
  });

  return rankMap;
}

/**
 * Builds HTML for the weekly matchups grid (3x2 on desktop, 1 col on mobile)
 */
export function buildWeeklyMatchupsGridHtml({
  matchups = [],
  rankMap = null,
  season = 2025,
  week = 1,
  mode = 'recap',
  commentary = null,
  lineups = [],
  allMatchups = [],
  showReportScores = false,
  theme = CRT_THEME,
  sData = null
}) {
  const themeMode = resolveThemeMode(theme);
  const isCrt = themeMode === 'crt';
  const isFtlm = themeMode === 'ftlm';
  const isRecap = mode === 'recap';

  const activeRankMap = (rankMap && Object.keys(rankMap).length > 0)
    ? rankMap
    : getWeeklyRankMap({ season, week, mode, sData, allMatchups, commentary });

  if (!matchups || matchups.length === 0) {
    const emptyBox = pickTheme(theme, {
      crt: 'border-emerald-800 bg-emerald-950/20',
      pride: 'border-pink-300 bg-pink-50/50',
      ftlm: 'border-ftlm-rule bg-ftlm-sheet'
    });
    const emptyTitle = pickTheme(theme, {
      crt: 'text-amber-400 font-mono font-black',
      pride: 'text-pink-600 font-fredoka font-bold',
      ftlm: 'text-ftlm-green font-mono font-black'
    });
    const emptySub = pickTheme(theme, {
      crt: 'text-emerald-400 font-mono',
      pride: 'text-purple-700 font-sans',
      ftlm: 'text-ftlm-muted font-broadsheet'
    });
    return `
      <div class="crt-box rounded p-8 text-center border ${emptyBox}">
        <div class="${emptyTitle} text-base mb-2">
          ${isFtlm ? '' : '&gt; '}NO MATCHUPS RECORDED FOR ${season} WEEK ${week}
        </div>
        <p class="text-xs ${emptySub} max-w-md mx-auto leading-relaxed">
          No game results or editorial write-ups exist for ${season} Week ${week}.
        </p>
      </div>
    `;
  }

  // Sort matchups so top-ranked marquee games appear first
  const sortedMatchups = sortMatchupsByStandingRank(matchups, activeRankMap);

  const popBoxCls = pickTheme(theme, {
    crt: 'bg-[#020b05] text-emerald-100 border-2 border-emerald-500',
    pride: 'bg-white text-purple-950 border-2 border-pink-400',
    ftlm: 'bg-ftlm-cotton text-ftlm-ink border-2 border-ftlm-green'
  });
  const popHdrCls = pickTheme(theme, {
    crt: 'border-emerald-800 text-amber-300',
    pride: 'border-pink-200 text-pink-700',
    ftlm: 'border-ftlm-rule text-ftlm-green'
  });
  const popHdrSubCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-purple-600', ftlm: 'text-ftlm-muted' });
  const popRowCls = pickTheme(theme, {
    crt: 'bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-800/80 text-emerald-200',
    pride: 'bg-pink-50 hover:bg-pink-100 border border-pink-200 text-purple-950',
    ftlm: 'bg-ftlm-sheet hover:bg-ftlm-greenTint border border-ftlm-rule text-ftlm-ink'
  });
  const popRowMetaCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-pink-600', ftlm: 'text-ftlm-green' });
  const popWinCls = pickTheme(theme, { crt: 'text-amber-300', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
  const popMarginCls = pickTheme(theme, { crt: 'text-emerald-400 font-mono', pride: 'text-purple-600 font-sans', ftlm: 'text-ftlm-muted font-mono' });
  const popBtnCls = pickTheme(theme, {
    crt: 'font-mono bg-emerald-800 text-emerald-200 group-hover:bg-amber-400 group-hover:text-black',
    pride: 'font-sans bg-pink-200 text-pink-800 group-hover:bg-pink-600 group-hover:text-white',
    ftlm: 'font-mono bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule group-hover:bg-ftlm-green group-hover:text-ftlm-sheet'
  });
  const popEmptyCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-purple-600', ftlm: 'text-ftlm-muted' });

  const stakesBarCls = pickTheme(theme, { crt: 'border-emerald-900/80 font-mono', pride: 'border-pink-200 font-sans', ftlm: 'border-ftlm-rowRule font-mono' });
  const gotwBadgeCls = pickTheme(theme, {
    crt: 'bg-amber-950 text-amber-300 border border-amber-600 animate-pulse',
    pride: 'bg-amber-100 text-amber-800 border border-amber-300 animate-pulse',
    ftlm: 'bg-ftlm-brassTint text-ftlm-brass border border-ftlm-brassRule'
  });
  const chipBtnCls = pickTheme(theme, {
    crt: 'bg-emerald-950/70 hover:bg-emerald-900 text-emerald-300 border border-emerald-700/80 hover:border-emerald-500',
    pride: 'bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-300',
    ftlm: 'bg-ftlm-greenTint hover:bg-ftlm-green hover:text-ftlm-sheet text-ftlm-green border border-ftlm-greenRule'
  });
  const chipValCls = pickTheme(theme, { crt: 'text-amber-300', pride: 'text-purple-900', ftlm: 'text-ftlm-ink group-hover:text-ftlm-sheet' });
  const dOhMatchCls = pickTheme(theme, {
    crt: 'bg-red-950 text-red-400 border border-red-700',
    pride: 'bg-red-50 text-red-700 border border-red-300',
    ftlm: 'bg-ftlm-crimsonTint text-ftlm-crimson border border-ftlm-crimsonRule'
  });
  const expWrapCls = pickTheme(theme, { crt: 'border-emerald-900/60', pride: 'border-pink-200', ftlm: 'border-ftlm-rowRule' });
  const expBtnCls = pickTheme(theme, {
    crt: 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-700',
    pride: 'bg-pink-100 hover:bg-pink-200 text-pink-700 border border-pink-300',
    ftlm: 'bg-ftlm-greenTint hover:bg-ftlm-green hover:text-ftlm-sheet text-ftlm-green border border-ftlm-greenRule'
  });
  const commBoxCls = pickTheme(theme, {
    crt: 'bg-black/90 border border-emerald-800/80 text-emerald-300',
    pride: 'bg-purple-50 border border-pink-200 text-purple-900',
    ftlm: 'bg-ftlm-sheet border border-ftlm-rule text-ftlm-slate font-broadsheet'
  });
  const commTagCls = pickTheme(theme, {
    crt: 'text-emerald-500 font-mono',
    pride: 'text-pink-600 font-fredoka',
    ftlm: 'text-ftlm-green font-mono'
  });
  const rankBadgeCls = pickTheme(theme, {
    crt: 'bg-emerald-950 text-amber-400 border border-emerald-800',
    pride: 'bg-pink-100 text-pink-700 border border-pink-300',
    ftlm: 'bg-ftlm-sheet text-ftlm-ink border border-ftlm-rule'
  });
  const teamNameCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-purple-950', ftlm: 'text-ftlm-ink font-editorial' });
  const ownerSubCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });
  const winScoreCls = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
  const loseScoreCls = pickTheme(theme, { crt: 'text-emerald-700', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });
  const optSubCls = pickTheme(theme, { crt: 'text-emerald-500 font-mono', pride: 'text-purple-700 font-sans', ftlm: 'text-ftlm-muted font-mono' });
  const outcomePillCls = pickTheme(theme, {
    crt: 'bg-emerald-950 text-emerald-300 border-emerald-700',
    pride: 'bg-pink-50 text-pink-700 border-pink-300',
    ftlm: 'bg-ftlm-greenTint text-ftlm-green border-ftlm-greenRule'
  });
  const drawerWrapCls = pickTheme(theme, {
    crt: 'bg-black/95 border-emerald-500 text-emerald-300',
    pride: 'bg-white border-2 border-pink-300 shadow-2xl text-purple-950',
    ftlm: 'bg-ftlm-cotton border-2 border-ftlm-green shadow-lg text-ftlm-ink'
  });
  const drawerHdrCls = pickTheme(theme, { crt: 'border-emerald-800 font-mono', pride: 'border-pink-200 font-fredoka', ftlm: 'border-ftlm-rule font-mono' });
  const drawerTitleCls = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
  const drawerCloseCls = pickTheme(theme, {
    crt: 'bg-emerald-950 text-emerald-300 border border-emerald-700 hover:bg-emerald-900',
    pride: 'bg-pink-100 text-pink-700 border border-pink-300 hover:bg-pink-200',
    ftlm: 'bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule hover:bg-ftlm-green hover:text-ftlm-sheet'
  });

  const cardsHtml = sortedMatchups.map((m, idx) => {
    const rawHomeOwner = m.homeOwner;
    const rawAwayOwner = m.awayOwner;
    const rawHomeTeam = m.homeTeam;
    const rawAwayTeam = m.awayTeam;
    const rawHomeScore = Number(m.homeScore || 0);
    const rawAwayScore = Number(m.awayScore || 0);

    const infoHome = activeRankMap[rawHomeOwner] || { rank: '-', rec: '0-0' };
    const infoAway = activeRankMap[rawAwayOwner] || { rank: '-', rec: '0-0' };

    const rHome = (typeof infoHome.rank === 'number') ? infoHome.rank : parseInt(infoHome.rank, 10);
    const rAway = (typeof infoAway.rank === 'number') ? infoAway.rank : parseInt(infoAway.rank, 10);

    // Place the higher-ranked team (lower rank number) atop the lower-ranked team
    const awayIsHigher = (!isNaN(rAway) && !isNaN(rHome)) ? (rAway < rHome) : false;

    const o1 = awayIsHigher ? rawAwayOwner : rawHomeOwner;
    const o2 = awayIsHigher ? rawHomeOwner : rawAwayOwner;
    const t1 = awayIsHigher ? rawAwayTeam : rawHomeTeam;
    const t2 = awayIsHigher ? rawHomeTeam : rawAwayTeam;
    const s1 = awayIsHigher ? rawAwayScore : rawHomeScore;
    const s2 = awayIsHigher ? rawHomeScore : rawAwayScore;
    const info1 = awayIsHigher ? infoAway : infoHome;
    const info2 = awayIsHigher ? infoHome : infoAway;

    const isWinner1 = s1 > s2;
    const isWinner2 = s2 > s1;
    const margin = Math.abs(s1 - s2);

    // Look for ingested player lineup box score
    const safeLineups = Array.isArray(lineups) ? lineups : [];
    const lineupMatch = safeLineups.find(lm =>
      String(lm.seasonYear) === String(season) &&
      Number(lm.week) === Number(week) &&
      ((lm.homeTeam?.ownerName === o1 && lm.awayTeam?.ownerName === o2) ||
       (lm.homeTeam?.ownerName === o2 && lm.awayTeam?.ownerName === o1))
    );

    let lHome = null, lAway = null;
    if (lineupMatch) {
      lHome = lineupMatch.homeTeam?.ownerName === o1 ? lineupMatch.homeTeam : lineupMatch.awayTeam;
      lAway = lineupMatch.homeTeam?.ownerName === o2 ? lineupMatch.homeTeam : lineupMatch.awayTeam;
    }

    const mId = `m_${season}_w${week}_${o1}_${o2}_${idx}`.replace(/[^a-zA-Z0-9_]/g, '_');

    // Editorial Commentary lookup
    let customM = null;
    let isGameOfWeek = false;
    if (commentary && commentary.matchups) {
      customM = commentary.matchups.find(cm =>
        (cm.homeOwner === o1 && cm.awayOwner === o2) || (cm.homeOwner === o2 && cm.awayOwner === o1)
      );
      if (customM) {
        const checkText = customM.writeup || customM.previewWriteup || customM.recapWriteup || '';
        isGameOfWeek = Boolean(customM.isGameOfTheWeek || checkText.startsWith('Game of the Week:'));
      }
    }

    // Compute stakes: H2H, Streak (with all games), Playoffs (with all games)
    const stakes = computeMatchupStakes({
      o1,
      o2,
      season,
      week,
      customM,
      allMatchups,
      mode
    });

    const h2hBadgeText = showReportScores ? stakes.h2hFull : stakes.h2hClean;
    const streakBadgeText = showReportScores ? stakes.streakFull : stakes.streakClean;
    const playoffBadgeText = showReportScores ? stakes.playoffFull : stakes.playoffClean;

    // Popover for Streak: shows every game in the winning streak
    const streakPopoverHtml = `
      <div class="tooltip-content tooltip-content-bottom matchup-stakes-popover p-2.5 ${popBoxCls} rounded-lg text-xs shadow-2xl text-left font-normal min-w-[270px] z-50 overflow-hidden" style="max-height: none !important; overflow: hidden !important;">
        <div class="font-bold text-[11px] pb-1.5 mb-1.5 border-b ${popHdrCls} flex items-center justify-between">
          <span>⚡ ACTIVE STREAK: ${stakes.streakLeader || 'None'} ${stakes.streakCount > 0 ? `(${stakes.streakCount} Game${stakes.streakCount === 1 ? '' : 's'})` : ''}</span>
          <span class="font-mono text-[10px] ${popHdrSubCls}">${stakes.streakClean}</span>
        </div>
        ${stakes.streakGames.length > 0 ? `
          <div class="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar pr-0.5" style="scrollbar-width: none; -ms-overflow-style: none;">
            ${stakes.streakGames.map(g => {
              return `
              <div class="p-1.5 rounded ${popRowCls} transition-all flex items-center justify-between gap-2 cursor-pointer group"
                   data-year="${g.year}"
                   data-week="${g.week}"
                   data-win="${(g.winner || '').replace(/"/g, '&quot;')}"
                   data-lose="${(g.loser || '').replace(/"/g, '&quot;')}"
                   onclick="event.stopPropagation(); window.jumpToMatchup(Number(this.getAttribute('data-year')), Number(this.getAttribute('data-week')), this.getAttribute('data-win'), this.getAttribute('data-lose'))"
                   title="Jump to ${g.year} Week ${g.week} Box Score">
                <div class="min-w-0">
                  <div class="font-mono text-[10px] ${popRowMetaCls} font-bold">
                    ${g.year} Wk ${g.week} ${g.stage && !g.stage.toLowerCase().includes('regular') ? `• ${g.stage}` : ''}
                  </div>
                  <div class="text-[11px] font-bold truncate">
                    <span class="${popWinCls} font-extrabold">${g.winner}</span> ${g.winnerScore.toFixed(2)} - ${g.loserScore.toFixed(2)} ${g.loser}
                  </div>
                  <div class="text-[9px] ${popMarginCls}">Margin: +${g.margin.toFixed(2)} pts</div>
                </div>
                <span class="text-[10px] shrink-0 px-1.5 py-0.5 rounded ${popBtnCls} transition-colors font-bold">
                  Box ➔
                </span>
              </div>
            `;
            }).join('')}
          </div>
        ` : `
          <div class="text-[11px] ${popEmptyCls} py-1 text-center">
            No active winning streak between these teams.
          </div>
        `}
      </div>
    `;

    // Popover for Playoffs: shows every historical playoff game
    const playoffPopoverHtml = `
      <div class="tooltip-content tooltip-content-right tooltip-content-bottom matchup-stakes-popover p-2.5 ${popBoxCls} rounded-lg text-xs shadow-2xl text-left font-normal min-w-[270px] z-50 overflow-hidden" style="max-height: none !important; overflow: hidden !important;">
        <div class="font-bold text-[11px] pb-1.5 mb-1.5 border-b ${popHdrCls} flex items-center justify-between">
          <span>🏆 POSTSEASON HISTORY (${stakes.playoffGames.length} Game${stakes.playoffGames.length === 1 ? '' : 's'})</span>
          <span class="font-mono text-[10px] ${popHdrSubCls}">${stakes.playoffRec}</span>
        </div>
        ${stakes.playoffGames.length > 0 ? `
          <div class="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar pr-0.5" style="scrollbar-width: none; -ms-overflow-style: none;">
            ${stakes.playoffGames.map(g => {
              return `
              <div class="p-1.5 rounded ${popRowCls} transition-all flex items-center justify-between gap-2 cursor-pointer group"
                   data-year="${g.year}"
                   data-week="${g.week}"
                   data-win="${(g.winner || '').replace(/"/g, '&quot;')}"
                   data-lose="${(g.loser || '').replace(/"/g, '&quot;')}"
                   onclick="event.stopPropagation(); window.jumpToMatchup(Number(this.getAttribute('data-year')), Number(this.getAttribute('data-week')), this.getAttribute('data-win'), this.getAttribute('data-lose'))"
                   title="Jump to ${g.year} Week ${g.week} Playoff Box Score">
                <div class="min-w-0">
                  <div class="font-mono text-[10px] ${popRowMetaCls} font-bold">
                    ${g.year} ${formatPlayoffStageTag(g.stage, g.year)} (Wk ${g.week})
                  </div>
                  <div class="text-[11px] font-bold truncate">
                    <span class="${popWinCls} font-extrabold">${g.winner}</span> ${g.winnerScore.toFixed(2)} - ${g.loserScore.toFixed(2)} ${g.loser}
                  </div>
                  <div class="text-[9px] ${popMarginCls}">Margin: +${g.margin.toFixed(2)} pts</div>
                </div>
                <span class="text-[10px] shrink-0 px-1.5 py-0.5 rounded ${popBtnCls} transition-colors font-bold">
                  Box ➔
                </span>
              </div>
            `;
            }).join('')}
          </div>
        ` : `
          <div class="text-[11px] ${popEmptyCls} py-1 text-center">
            No previous playoff matchups recorded.
          </div>
        `}
      </div>
    `;

    // Top Stakes Marquee Bar
    const topStakesBarHtml = `
      <div class="flex items-center justify-between gap-1 mb-2.5 pb-2 border-b ${stakesBarCls} text-[10px] flex-wrap sm:flex-nowrap">
        ${isGameOfWeek ? `<span class="px-1.5 py-0.5 rounded ${gotwBadgeCls} font-black text-[9px] tracking-wide shrink-0">🔥 GOTW</span>` : ''}
        <!-- H2H Deeplink Chip -->
        <button type="button"
                data-o1="${(o1 || '').replace(/"/g, '&quot;')}"
                data-o2="${(o2 || '').replace(/"/g, '&quot;')}"
                onclick="event.stopPropagation(); window.jumpToH2H(this.getAttribute('data-o1'), this.getAttribute('data-o2'))"
                class="group px-2 py-1 rounded ${chipBtnCls} font-bold transition-all cursor-pointer flex items-center gap-1 shadow-sm shrink-0"
                title="Jump to Head-to-Head Hub for ${(o1 || '').replace(/"/g, '&quot;')} vs ${(o2 || '').replace(/"/g, '&quot;')}">
          <span>⚔️ H2H: <strong class="${chipValCls}">${h2hBadgeText}</strong></span>
          <span class="text-[9px] opacity-70">➔</span>
        </button>

        <!-- Streak Popover Chip -->
        <div class="tooltip-trigger relative inline-flex">
          <button type="button" class="group px-2 py-1 rounded ${chipBtnCls} font-bold transition-all cursor-pointer flex items-center gap-1 shadow-sm shrink-0"
                  title="Inspect active winning streak game details">
            <span>⚡ STREAK: <strong class="${chipValCls}">${streakBadgeText}</strong></span>
            <span class="text-[9px] opacity-70">▾</span>
          </button>
          ${streakPopoverHtml}
        </div>

        <!-- Playoffs Popover Chip -->
        <div class="tooltip-trigger relative inline-flex">
          <button type="button" class="group px-2 py-1 rounded ${chipBtnCls} font-bold transition-all cursor-pointer flex items-center gap-1 shadow-sm shrink-0"
                  title="Inspect playoff matchup history">
            <span>🏆 PLAYOFFS: <strong class="${chipValCls}">${playoffBadgeText}</strong></span>
            <span class="text-[9px] opacity-70">▾</span>
          </button>
          ${playoffPopoverHtml}
        </div>
      </div>
    `;

    // D'Oh Blunder banner (recaps only - hidden on previews)
    let dOhBadge = '';
    const hasDOh = (lineupMatch?.homeTeam?.dOhOccurred || lineupMatch?.awayTeam?.dOhOccurred);
    if (isRecap && hasDOh) {
      const dOhTeam = lineupMatch.homeTeam?.dOhOccurred ? lineupMatch.homeTeam : lineupMatch.awayTeam;
      if (dOhTeam?.dOhDetails) {
        dOhBadge = `
          <div class="mt-2 px-2 py-1 ${dOhMatchCls} rounded text-[10px] font-bold text-center leading-tight">
            🤦‍♂️ D'OH! BLUNDER: ${dOhTeam.ownerName} benched ${dOhTeam.dOhDetails.benchPlayer} (+${dOhTeam.dOhDetails.winMargin} pt win missed)
          </div>
        `;
      }
    }

    // Lineup Boxscore Drawer Button (recaps only - hidden on previews to avoid incomplete data confusion)
    let lineupExpanderBtn = '';
    if (isRecap && lineupMatch) {
      lineupExpanderBtn = `
        <div class="mt-2.5 pt-2 border-t ${expWrapCls}">
          <button type="button" onclick="window.toggleMatchupLineupBox('${mId}')" class="w-full py-1 px-2 ${expBtnCls} font-bold text-[11px] rounded transition-all flex items-center justify-between cursor-pointer">
            <span>📋 Box Score &amp; Best Ball</span>
            <span id="matchup-lineup-arrow-${mId}">▼</span>
          </button>
        </div>
      `;
    }

    // Editorial Commentary without redundant duplicate meta line
    let commentaryHtml = '';
    let writeupText = null;
    let isPlaceholder = false;

    if (isRecap) {
      if (customM?.recapWriteup) {
        writeupText = customM.recapWriteup;
      } else if (commentary?.mode === 'recap' && customM?.writeup) {
        writeupText = customM.writeup;
      } else {
        writeupText = 'Draft recap in progress. Full editorial writeup pending weekly review.';
        isPlaceholder = true;
      }
    } else {
      writeupText = customM?.previewWriteup || (commentary?.mode === 'preview' ? customM?.writeup : null);
    }

    if (writeupText) {
      commentaryHtml = `
        <div class="mt-2 p-2.5 ${commBoxCls} rounded text-[11px] leading-relaxed">
          <span class="text-[9px] uppercase font-bold ${commTagCls} block mb-1">${isFtlm ? '' : '&gt; '}${isRecap ? (isPlaceholder ? 'RECAP_PENDING' : 'RECAP_NOTES') : 'MATCHUP_PREVIEW'}:</span>
          <div class="text-[11px] leading-relaxed ${isPlaceholder ? 'italic opacity-70' : ''}">${writeupText}</div>
        </div>
      `;
    }

    const baseBorder = isGameOfWeek
      ? pickTheme(theme, {
          crt: 'border-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.25)]',
          pride: 'border-amber-400 shadow-lg',
          ftlm: 'border-2 border-ftlm-brassRule shadow-md'
        })
      : pickTheme(theme, {
          crt: 'border-emerald-800 hover:border-emerald-500',
          pride: 'border-pink-200 hover:border-pink-400 shadow-md',
          ftlm: 'border-ftlm-rule hover:border-ftlm-green shadow-sm'
        });
    const cardBg = isCrt
      ? `bg-black/80 ${baseBorder}`
      : (isFtlm ? `${isGameOfWeek ? 'bg-ftlm-brassTint/30' : 'bg-ftlm-cotton'} ${baseBorder}` : `bg-white ${baseBorder}`);
    const rowT1Bg = isRecap && isWinner1
      ? pickTheme(theme, {
          crt: 'bg-emerald-950/60 border-l-2 border-emerald-400',
          pride: 'bg-pink-50/80 border-l-2 border-pink-500',
          ftlm: 'bg-ftlm-greenTint border-l-2 border-ftlm-green'
        })
      : '';
    const rowT2Bg = isRecap && isWinner2
      ? pickTheme(theme, {
          crt: 'bg-emerald-950/60 border-l-2 border-emerald-400',
          pride: 'bg-pink-50/80 border-l-2 border-pink-500',
          ftlm: 'bg-ftlm-greenTint border-l-2 border-ftlm-green'
        })
      : '';

    const cardContent = `
      <div id="matchup-card-${mId}" data-season="${season}" data-week="${week}" data-owner1="${o1}" data-owner2="${o2}" data-matchup-key="${season}-w${week}-${[o1, o2].sort().join('-')}" class="matchup-card-container crt-box rounded-xl p-3 border ${cardBg} flex flex-col justify-between transition-all overflow-visible relative">
        <div>
          <!-- Top Stakes Marquee Bar -->
          ${topStakesBarHtml}

          <!-- Team 1 Row -->
          <div class="p-2 rounded mb-1.5 flex items-center justify-between gap-2 ${rowT1Bg}">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="px-1.5 py-0.2 rounded text-[10px] font-bold ${rankBadgeCls}">#${info1.rank}</span>
                <span class="font-bold text-xs truncate ${teamNameCls}" title="${t1}">${t1}</span>
              </div>
              <span class="text-[10px] ${ownerSubCls} block">[${o1}] • ${info1.rec}</span>
            </div>
            ${isRecap ? `
              <div class="text-right shrink-0">
                <span class="text-base font-black font-mono ${isWinner1 ? winScoreCls : loseScoreCls}">${s1.toFixed(2)}</span>
                ${lHome ? `<span class="text-[9px] ${optSubCls} block">Opt ${lHome.optimalScore?.toFixed(1)} (${lHome.coachingEfficiency}%)</span>` : ''}
              </div>
            ` : ''}
          </div>

          <!-- Team 2 Row -->
          <div class="p-2 rounded mb-1.5 flex items-center justify-between gap-2 ${rowT2Bg}">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="px-1.5 py-0.2 rounded text-[10px] font-bold ${rankBadgeCls}">#${info2.rank}</span>
                <span class="font-bold text-xs truncate ${teamNameCls}" title="${t2}">${t2}</span>
              </div>
              <span class="text-[10px] ${ownerSubCls} block">[${o2}] • ${info2.rec}</span>
            </div>
            ${isRecap ? `
              <div class="text-right shrink-0">
                <span class="text-base font-black font-mono ${isWinner2 ? winScoreCls : loseScoreCls}">${s2.toFixed(2)}</span>
                ${lAway ? `<span class="text-[9px] ${optSubCls} block">Opt ${lAway.optimalScore?.toFixed(1)} (${lAway.coachingEfficiency}%)</span>` : ''}
              </div>
            ` : ''}
          </div>

          <!-- Outcome Pill -->
          ${isRecap ? `
            <div class="text-center my-1.5">
              <span class="px-2 py-0.5 rounded text-[10px] font-bold border ${outcomePillCls}">
                🏆 ${isWinner1 ? o1 : (isWinner2 ? o2 : 'Tie')} (+${margin.toFixed(2)} pts)
              </span>
            </div>
          ` : ''}

          ${dOhBadge}
          ${commentaryHtml}
        </div>

        ${lineupExpanderBtn}
      </div>
    `;

    const fullWidthDrawer = (isRecap && lineupMatch) ? `
      <div id="matchup-lineup-content-${mId}" class="col-span-full hidden my-3 p-4 crt-box rounded-2xl border ${drawerWrapCls} transition-all">
        <div class="flex justify-between items-center pb-2 mb-3 border-b ${drawerHdrCls}">
          <div class="flex items-center gap-2">
            <span class="text-sm font-black ${drawerTitleCls}">📋 WEEK ${week} FULL BOX SCORE &amp; ROSTERS: ${t1} vs ${t2}</span>
          </div>
          <button type="button" onclick="window.toggleMatchupLineupBox('${mId}')" class="px-3 py-1 ${drawerCloseCls} font-bold text-xs rounded-full transition-all cursor-pointer">
            ✕ Close Box Score
          </button>
        </div>
        ${buildMatchupLineupCardHtml({ matchup: lineupMatch, theme })}
      </div>
    ` : '';

    return cardContent + fullWidthDrawer;
  }).join('');

  return `
    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      ${cardsHtml}
    </div>
  `;
}

/**
 * Builds HTML for a single manager's season game log (all weeks on one page)
 */
export function buildManagerSeasonGameLogHtml({
  owner,
  season = 2025,
  matchups = [],
  rankMap = {},
  commentary = null,
  lineups = [],
  theme = CRT_THEME
}) {
  const mode = resolveThemeMode(theme);
  const isCrt = mode === 'crt';
  const isFtlm = mode === 'ftlm';
  const isPride = mode === 'pride';

  const mgrGames = (matchups || [])
    .filter(m => String(m.seasonYear) === String(season) && (m.homeOwner === owner || m.awayOwner === owner))
    .sort((a, b) => (Number(a.weekNumber) || 0) - (Number(b.weekNumber) || 0));

  if (mgrGames.length === 0) {
    const emptyWrap = pickTheme(theme, { crt: 'border-emerald-800 bg-emerald-950/20', pride: 'border-pink-300 bg-pink-50/50', ftlm: 'border-ftlm-rule bg-ftlm-sheet' });
    const emptyTit = pickTheme(theme, { crt: 'text-amber-400 font-mono font-black', pride: 'text-pink-600 font-fredoka font-bold', ftlm: 'text-ftlm-green font-mono font-black' });
    return `
      <div class="crt-box rounded p-8 text-center border ${emptyWrap}">
        <div class="${emptyTit} text-base mb-2">
          ${isFtlm ? '' : '&gt; '}NO GAMES RECORDED FOR ${owner} IN ${season}
        </div>
      </div>
    `;
  }

  let totalWins = 0, totalLosses = 0, totalPF = 0, totalPA = 0, totalOpt = 0, totalDOhs = 0;

  const gameDOhCls = pickTheme(theme, { crt: 'bg-red-950 text-red-400 border border-red-700', pride: 'bg-red-50 text-red-700 border border-red-300', ftlm: 'bg-ftlm-crimsonTint text-ftlm-crimson border border-ftlm-crimsonRule' });
  const gameExpBorder = pickTheme(theme, { crt: 'border-emerald-900/60', pride: 'border-pink-200', ftlm: 'border-ftlm-rowRule' });
  const gameExpBtn = pickTheme(theme, { crt: 'bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-700', pride: 'bg-pink-100 hover:bg-pink-200 text-pink-700 border border-pink-300', ftlm: 'bg-ftlm-greenTint hover:bg-ftlm-green hover:text-ftlm-sheet text-ftlm-green border border-ftlm-greenRule' });
  const winBadgeHtml = pickTheme(theme, {
    crt: '<span class="px-2 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-500 font-extrabold text-[10px] rounded">WIN</span>',
    pride: '<span class="px-2 py-0.5 bg-pink-100 text-pink-700 border border-pink-300 font-extrabold text-[10px] rounded">WIN</span>',
    ftlm: '<span class="px-2 py-0.5 bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule font-extrabold text-[10px] rounded">WIN</span>'
  });
  const lossBadgeHtml = pickTheme(theme, {
    crt: '<span class="px-2 py-0.5 bg-red-950 text-red-400 border border-red-700 font-extrabold text-[10px] rounded">LOSS</span>',
    pride: '<span class="px-2 py-0.5 bg-purple-100 text-purple-700 border border-purple-300 font-extrabold text-[10px] rounded">LOSS</span>',
    ftlm: '<span class="px-2 py-0.5 bg-ftlm-crimsonTint text-ftlm-crimson border border-ftlm-crimsonRule font-extrabold text-[10px] rounded">LOSS</span>'
  });
  const logCardCls = pickTheme(theme, {
    crt: 'bg-black/80 border-emerald-900 hover:border-emerald-600',
    pride: 'bg-white border-pink-200 hover:border-pink-400 shadow-md',
    ftlm: 'bg-ftlm-cotton border-ftlm-rule hover:border-ftlm-green shadow-sm'
  });
  const logHdrCls = pickTheme(theme, { crt: 'border-emerald-900/80 font-mono text-xs', pride: 'border-pink-200 font-fredoka text-xs', ftlm: 'border-ftlm-rowRule font-mono text-xs' });
  const logStageCls = pickTheme(theme, { crt: 'text-amber-400', pride: 'text-pink-700', ftlm: 'text-ftlm-brass' });
  const logWinScoreCls = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
  const logLoseScoreCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });
  const logWinNumCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
  const logLoseNumCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });
  const logOppCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-purple-700', ftlm: 'text-ftlm-slate' });
  const logMarginCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-pink-600', ftlm: 'text-ftlm-muted' });
  const logEffBoxCls = pickTheme(theme, {
    crt: 'bg-emerald-950/40 border border-emerald-900 text-emerald-300 font-mono',
    pride: 'bg-pink-50 border border-pink-200 text-purple-900',
    ftlm: 'bg-ftlm-sheet border border-ftlm-rule text-ftlm-ink font-mono'
  });
  const logDrawerCls = pickTheme(theme, {
    crt: 'bg-black/95 border-emerald-500 text-emerald-300',
    pride: 'bg-white border-2 border-pink-300 shadow-2xl text-purple-950',
    ftlm: 'bg-ftlm-cotton border-2 border-ftlm-green shadow-lg text-ftlm-ink'
  });
  const logDrawerHdrCls = pickTheme(theme, { crt: 'border-emerald-800 font-mono', pride: 'border-pink-200 font-fredoka', ftlm: 'border-ftlm-rule font-mono' });
  const logDrawerTitleCls = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
  const logDrawerBtnCls = pickTheme(theme, {
    crt: 'bg-emerald-950 text-emerald-300 border border-emerald-700 hover:bg-emerald-900',
    pride: 'bg-pink-100 text-pink-700 border border-pink-300 hover:bg-pink-200',
    ftlm: 'bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule hover:bg-ftlm-green hover:text-ftlm-sheet'
  });

  const gameCards = mgrGames.map((m, idx) => {
    const wk = Number(m.weekNumber);
    const isHome = m.homeOwner === owner;
    const teamName = isHome ? m.homeTeam : m.awayTeam;
    const oppOwner = isHome ? m.awayOwner : m.homeOwner;
    const oppTeam = isHome ? m.awayTeam : m.homeTeam;
    const myScore = Number(isHome ? m.homeScore : m.awayScore);
    const oppScore = Number(isHome ? m.awayScore : m.homeScore);

    const isWin = myScore > oppScore;
    const isLoss = oppScore > myScore;
    const margin = Math.abs(myScore - oppScore);

    if (isWin) totalWins++;
    if (isLoss) totalLosses++;
    totalPF += myScore;
    totalPA += oppScore;

    // Lineup matching
    const safeLineups = Array.isArray(lineups) ? lineups : [];
    const lineupMatch = safeLineups.find(lm =>
      String(lm.seasonYear) === String(season) &&
      Number(lm.week) === wk &&
      ((lm.homeTeam?.ownerName === owner && lm.awayTeam?.ownerName === oppOwner) ||
       (lm.homeTeam?.ownerName === oppOwner && lm.awayTeam?.ownerName === owner))
    );

    let myLineup = null;
    if (lineupMatch) {
      myLineup = lineupMatch.homeTeam?.ownerName === owner ? lineupMatch.homeTeam : lineupMatch.awayTeam;
      if (myLineup) {
        totalOpt += (myLineup.optimalScore || 0);
        if (myLineup.dOhOccurred) totalDOhs++;
      }
    }

    const mId = `mgr_${season}_w${wk}_${owner}`.replace(/[^a-zA-Z0-9_]/g, '_');

    let dOhBadge = '';
    if (myLineup?.dOhOccurred && myLineup.dOhDetails) {
      dOhBadge = `
        <div class="mt-2 px-2 py-1 ${gameDOhCls} rounded text-[10px] font-bold text-center leading-tight">
          🤦‍♂️ D'OH! Benched ${myLineup.dOhDetails.benchPlayer} (+${myLineup.dOhDetails.winMargin} pt win missed)
        </div>
      `;
    }

    let lineupExpanderBtn = '';
    if (lineupMatch) {
      lineupExpanderBtn = `
        <div class="mt-2.5 pt-2 border-t ${gameExpBorder}">
          <button type="button" onclick="window.toggleMatchupLineupBox('${mId}')" class="w-full py-1 px-2 ${gameExpBtn} font-bold text-[11px] rounded transition-all flex items-center justify-between cursor-pointer">
            <span>📋 Box Score &amp; Starters</span>
            <span id="matchup-lineup-arrow-${mId}">▼</span>
          </button>
        </div>
      `;
    }

    const isPlayoff = m.isPlayoff || wk >= 15;
    const stageTag = isPlayoff ? formatPlayoffStageTag(m.stage, season) : `Week ${wk}`;
    const outcomeBadge = isWin ? winBadgeHtml : lossBadgeHtml;

    const cardContent = `
      <div id="matchup-card-${mId}" data-season="${season}" data-week="${wk}" data-owner1="${owner}" data-owner2="${oppOwner}" data-matchup-key="${season}-w${wk}-${[owner, oppOwner].sort().join('-')}" class="matchup-card-container crt-box rounded-xl p-3 border ${logCardCls} flex flex-col justify-between transition-all overflow-visible relative">
        <div>
          <!-- Card Header -->
          <div class="flex items-center justify-between pb-1.5 mb-2 border-b ${logHdrCls}">
            <span class="font-bold ${logStageCls}">${stageTag}</span>
            ${outcomeBadge}
          </div>

          <!-- Opponent & Score details -->
          <div class="text-xs ${isPride ? 'font-sans' : 'font-mono'} mb-2">
            <div class="flex items-center justify-between font-bold mb-1">
              <span class="${isWin ? logWinScoreCls : logLoseScoreCls}">${teamName}:</span>
              <span class="font-black text-sm ${isWin ? logWinNumCls : logLoseNumCls}">${myScore.toFixed(2)}</span>
            </div>
            <div class="flex items-center justify-between text-[11px] ${logOppCls}">
              <span>vs ${oppTeam} [${oppOwner}]:</span>
              <span class="font-mono">${oppScore.toFixed(2)}</span>
            </div>
            <div class="text-[10px] text-right mt-1 ${logMarginCls}">
              Margin: <strong>${isWin ? '+' : '-'}${margin.toFixed(2)} pts</strong>
            </div>
          </div>

          <!-- Coaching Efficiency & Optimal -->
          ${myLineup ? `
            <div class="p-1.5 rounded ${logEffBoxCls} text-[10px] flex items-center justify-between">
              <span>🧠 Coaching Eff: <strong>${myLineup.coachingEfficiency}%</strong></span>
              <span>Opt: <strong>${myLineup.optimalScore?.toFixed(1)}</strong></span>
            </div>
          ` : ''}

          ${dOhBadge}
        </div>

        ${lineupExpanderBtn}
      </div>
    `;

    const fullWidthDrawer = lineupMatch ? `
      <div id="matchup-lineup-content-${mId}" class="col-span-full hidden my-3 p-4 crt-box rounded-2xl border ${logDrawerCls} transition-all">
        <div class="flex justify-between items-center pb-2 mb-3 border-b ${logDrawerHdrCls}">
          <div class="flex items-center gap-2">
            <span class="text-sm font-black ${logDrawerTitleCls}">📋 WEEK ${wk} FULL BOX SCORE &amp; ROSTERS: ${teamName} vs ${oppTeam}</span>
          </div>
          <button type="button" onclick="window.toggleMatchupLineupBox('${mId}')" class="px-3 py-1 ${logDrawerBtnCls} font-bold text-xs rounded-full transition-all cursor-pointer">
            ✕ Close Box Score
          </button>
        </div>
        ${buildMatchupLineupCardHtml({ matchup: lineupMatch, theme })}
      </div>
    ` : '';

    return cardContent + fullWidthDrawer;
  }).join('');

  const winPct = (totalWins + totalLosses > 0) ? Math.round((totalWins / (totalWins + totalLosses)) * 1000) / 10 : 0;
  const avgEff = (totalOpt > 0) ? ((totalPF / totalOpt) * 100).toFixed(1) : '-';

  const mgrBanCls = pickTheme(theme, {
    crt: 'bg-emerald-950/50 border-emerald-600 text-emerald-300 font-mono',
    pride: 'bg-gradient-to-r from-pink-100 via-purple-50 to-pink-50 border-2 border-pink-300 text-purple-950 font-sans shadow-md',
    ftlm: 'bg-ftlm-sheet border border-ftlm-rule text-ftlm-ink font-mono'
  });
  const mgrTagCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-pink-600', ftlm: 'text-ftlm-brass' });
  const mgrTitleCls = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-pink-700 font-fredoka', ftlm: 'text-ftlm-ink font-editorial' });
  const kpiBoxCls = pickTheme(theme, { crt: 'bg-black border-emerald-700', pride: 'bg-white border-pink-300 shadow-sm', ftlm: 'bg-ftlm-cotton border-ftlm-rule shadow-sm' });
  const kpiLblCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });
  const kpiValCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });

  return `
    <div class="space-y-4">
      <!-- Manager Summary Banner -->
      <div class="crt-box rounded-2xl p-4 border ${mgrBanCls}">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span class="text-[10px] uppercase font-bold tracking-wider ${mgrTagCls} block">${isCrt ? '&gt;_ MANAGER_SEASON_SCHEDULE_LOG' : 'MANAGER SEASON SCHEDULE LOG'}</span>
            <h3 class="text-xl font-black ${mgrTitleCls}">${owner} — ${season} Season Game Log</h3>
          </div>
          <div class="flex items-center gap-3 flex-wrap text-center text-xs">
            <div class="px-3 py-1.5 rounded border ${kpiBoxCls}">
              <span class="text-[10px] uppercase font-bold ${kpiLblCls} block">RECORD</span>
              <span class="font-extrabold ${kpiValCls}">${totalWins}-${totalLosses} (${winPct}%)</span>
            </div>
            <div class="px-3 py-1.5 rounded border ${kpiBoxCls}">
              <span class="text-[10px] uppercase font-bold ${kpiLblCls} block">TOTAL PF</span>
              <span class="font-extrabold ${kpiValCls}">${totalPF.toFixed(1)}</span>
            </div>
            <div class="px-3 py-1.5 rounded border ${kpiBoxCls}">
              <span class="text-[10px] uppercase font-bold ${kpiLblCls} block">COACHING EFF</span>
              <span class="font-extrabold ${kpiValCls}">${avgEff}${avgEff !== '-' ? '%' : ''}</span>
            </div>
            <div class="px-3 py-1.5 rounded border ${kpiBoxCls}">
              <span class="text-[10px] uppercase font-bold ${isFtlm ? 'text-ftlm-crimson' : 'text-red-500'} block">D'OHS</span>
              <span class="font-extrabold ${isFtlm ? 'text-ftlm-crimson' : 'text-red-400'}">🤦‍♂️ ${totalDOhs}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Games Grid -->
      <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
        ${gameCards}
      </div>
    </div>
  `;
}

/**
 * Determines the default matchup week and view mode (preview vs recap)
 * automatically based on completed games and day of the week:
 * - Pre-season (0 games completed): defaults to Week 1 preview.
 * - Concluded season (all weeks completed or historical season): defaults to final completed week recap.
 * - Active in-progress season:
 *   - Tuesday (day === 2) and Wednesday (day === 3): defaults to latest completed week recap (Week N Recap).
 *   - Thursday (day === 4) through Monday (day === 1): defaults to upcoming week preview (Week N+1 Preview).
 */
export function getWeeklyMatchupDefaultState({
  season = 2026,
  seasonData = {},
  weeklyCommentary = null,
  commentary = null,
  now = new Date(),
  regularSeasonWeeks = 14,
  allMatchups = []
} = {}) {
  // 1. Identify weeks with completed games in schedule (falling back to allMatchups for historical seasons)
  const rawSchedule = seasonData.schedule || seasonData.schedule2026 || [];
  const playoffSchedule = Array.isArray(seasonData.playoffMatchups) ? seasonData.playoffMatchups : [];
  const schedule = rawSchedule.length > 0
    ? [...rawSchedule, ...playoffSchedule]
    : (playoffSchedule.length > 0
      ? playoffSchedule
      : (allMatchups || []).filter(m => Number(m.seasonYear || m.year) === Number(season)));
  const completedWeeks = new Set();
  let maxScheduleWeek = Number(regularSeasonWeeks) || 14;
  schedule.forEach(m => {
    const sH = Number(m.homeScore || 0);
    const sA = Number(m.awayScore || 0);
    const wk = Number(m.weekNumber || m.week || 0);
    if (wk > maxScheduleWeek) {
      maxScheduleWeek = wk;
    }
    if ((sH > 0 || sA > 0) && wk > 0) {
      completedWeeks.add(wk);
    }
  });

  const maxCompletedWeek = completedWeeks.size > 0 ? Math.max(...completedWeeks) : 0;

  // 2. Pre-season (0 weeks completed)
  if (maxCompletedWeek === 0) {
    if (Number(season) < 2026) {
      return {
        week: maxScheduleWeek,
        mode: 'recap'
      };
    }
    return {
      week: 1,
      mode: 'preview'
    };
  }

  // 3. Concluded or historical season
  if (maxCompletedWeek >= maxScheduleWeek || Number(season) < 2026) {
    return {
      week: maxCompletedWeek,
      mode: 'recap'
    };
  }

  // 4. Active in-progress season:
  // Tuesday (2) & Wednesday (3) -> Week N Recap
  // Thursday (4), Friday (5), Saturday (6), Sunday (0), Monday (1) -> Week N+1 Preview
  const parsedNow = (now instanceof Date && !isNaN(now)) ? now : new Date(now);
  const day = !isNaN(parsedNow) ? parsedNow.getDay() : new Date().getDay();

  if (day === 2 || day === 3) {
    return {
      week: maxCompletedWeek,
      mode: 'recap'
    };
  }

  return {
    week: Math.min(maxCompletedWeek + 1, maxScheduleWeek),
    mode: 'preview'
  };
}

