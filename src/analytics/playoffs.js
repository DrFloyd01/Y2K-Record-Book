/**
 * Shared Playoff Bracket Classification & Progression Engine
 *
 * Supports:
 *  - Y2K 2026+: 7-team playoff bracket (#1 seed on Week 15 Bye; 3 Wild Card games,
 *    2 Semi-Finals, Nebuchadnezzar Cup & 3rd Place Game) as well as legacy 6-team brackets.
 *  - Pride Guys 2026+: 6-team championship bracket (#1 & #2 seeds on Week 15 Bye)
 *    plus 12-team Consolation Ladder (seeds #7–#12) or 10-team Consolation Ladder (#7–#10).
 */

function buildSeedMap(standings = []) {
  const seedMap = {};
  (standings || []).forEach((s, idx) => {
    if (s?.ownerName) {
      seedMap[s.ownerName] = Number(s.rank) || (idx + 1);
    }
  });
  return seedMap;
}

function getGameWinnerAndLoser(m) {
  const hs = Number(m.homeScore || 0);
  const as = Number(m.awayScore || 0);
  if (hs === 0 && as === 0) return { winner: 'TBD', loser: 'TBD', isCompleted: false };
  if (hs > as) return { winner: m.homeOwner, loser: m.awayOwner, isCompleted: true };
  if (as > hs) return { winner: m.awayOwner, loser: m.homeOwner, isCompleted: true };
  // Tiebreaker in playoffs: higher seed (lower seed number) advances if present
  const hSeed = Number(m.homeSeed || 99);
  const aSeed = Number(m.awaySeed || 99);
  if (hSeed < aSeed) return { winner: m.homeOwner, loser: m.awayOwner, isCompleted: true };
  if (aSeed < hSeed) return { winner: m.awayOwner, loser: m.homeOwner, isCompleted: true };
  return { winner: 'Tie', loser: 'Tie', isCompleted: true };
}

/**
 * Classifies Y2K postseason matchups (Weeks regularSeasonWeeks+1 .. regularSeasonWeeks+3).
 *
 * Format:
 *  - 7-team playoffs (2026+): Seed #1 gets a Round 1 (Week 15) bye.
 *      Week 15: 3 Wild Card games among seeds #2–#7.
 *      Week 16: 2 Semi-Finals among { #1 } U { 3 Wild Card winners }.
 *      Week 17: Nebuchadnezzar Cup (2 Semi-Final winners) & 3rd Place Game (2 Semi-Final losers).
 *  - 6-team playoffs (legacy): Seeds #1 and #2 get Round 1 byes.
 *      Week 15: 2 Wild Card games among seeds #3–#6.
 *      Week 16: 2 Semi-Finals among { #1, #2 } U { 2 Wild Card winners }.
 *      Week 17: Nebuchadnezzar Cup & 3rd Place Game.
 */
export function classifyY2kPlayoffMatchups({
  rawMatchups = [],
  standings = [],
  seasonYear = 2026,
  regularSeasonWeeks = 14,
  playoffTeamCount = 7,
  includeScheduled = false
} = {}) {
  const seedMap = buildSeedMap(standings);
  const byeCount = playoffTeamCount === 7 ? 1 : (playoffTeamCount === 6 ? 2 : 0);
  const byeOwners = new Set(
    (standings || [])
      .filter((s, idx) => (Number(s.rank) || (idx + 1)) <= byeCount)
      .map(s => s.ownerName)
  );

  const w1 = regularSeasonWeeks + 1; // Week 15 (Wild Card)
  const w2 = regularSeasonWeeks + 2; // Week 16 (Semi-Finals)
  const w3 = regularSeasonWeeks + 3; // Week 17 (Nebuchadnezzar Cup & 3rd Place Game)

  const playoffRaw = (rawMatchups || []).filter(m => {
    const wk = Number(m.weekNumber || m.week);
    const hs = Number(m.homeScore || 0);
    const as = Number(m.awayScore || 0);
    const hasBothOwners = Boolean(m.homeOwner && m.awayOwner && m.homeOwner !== 'TBD' && m.awayOwner !== 'TBD');
    return wk >= w1 && wk <= w3 && hasBothOwners && ((hs > 0 || as > 0) || includeScheduled);
  });

  const byWeek = { [w1]: [], [w2]: [], [w3]: [] };
  playoffRaw.forEach(m => {
    const wk = Number(m.weekNumber || m.week);
    if (byWeek[wk]) byWeek[wk].push(m);
  });

  const classified = [];
  const wildCardWinners = new Set();
  const semiWinners = new Set();
  const semiLosers = new Set();

  // Round 1 (Week 15): Wild Card
  byWeek[w1].forEach(m => {
    const homeSeed = Number(m.homeSeed || seedMap[m.homeOwner] || 99);
    const awaySeed = Number(m.awaySeed || seedMap[m.awayOwner] || 99);
    const inChampBracket = homeSeed <= playoffTeamCount && awaySeed <= playoffTeamCount && homeSeed > byeCount && awaySeed > byeCount;
    if (!inChampBracket) return;

    const { winner } = getGameWinnerAndLoser({ ...m, homeSeed, awaySeed });
    if (winner && winner !== 'TBD' && winner !== 'Tie') wildCardWinners.add(winner);

    classified.push({
      week: w1,
      weekNumber: w1,
      seasonYear,
      year: seasonYear,
      homeOwner: m.homeOwner,
      homeTeam: m.homeTeam,
      homeScore: Number(m.homeScore || 0),
      homeSeed,
      awayOwner: m.awayOwner,
      awayTeam: m.awayTeam,
      awayScore: Number(m.awayScore || 0),
      awaySeed,
      winner,
      margin: parseFloat(Math.abs(Number(m.homeScore || 0) - Number(m.awayScore || 0)).toFixed(2)),
      stage: 'Wild Card',
      isPlayoff: true
    });
  });

  // Round 2 (Week 16): Semi-Finals
  const semiContenders = new Set([...byeOwners, ...wildCardWinners]);
  byWeek[w2].forEach(m => {
    const homeSeed = Number(m.homeSeed || seedMap[m.homeOwner] || 99);
    const awaySeed = Number(m.awaySeed || seedMap[m.awayOwner] || 99);
    const isSemi = semiContenders.size >= 4
      ? (semiContenders.has(m.homeOwner) && semiContenders.has(m.awayOwner))
      : (homeSeed <= playoffTeamCount && awaySeed <= playoffTeamCount);

    if (!isSemi) return;

    const { winner, loser } = getGameWinnerAndLoser({ ...m, homeSeed, awaySeed });
    if (winner && winner !== 'TBD' && winner !== 'Tie') semiWinners.add(winner);
    if (loser && loser !== 'TBD' && loser !== 'Tie') semiLosers.add(loser);

    classified.push({
      week: w2,
      weekNumber: w2,
      seasonYear,
      year: seasonYear,
      homeOwner: m.homeOwner,
      homeTeam: m.homeTeam,
      homeScore: Number(m.homeScore || 0),
      homeSeed,
      awayOwner: m.awayOwner,
      awayTeam: m.awayTeam,
      awayScore: Number(m.awayScore || 0),
      awaySeed,
      winner,
      margin: parseFloat(Math.abs(Number(m.homeScore || 0) - Number(m.awayScore || 0)).toFixed(2)),
      stage: 'Semi-Finals',
      isPlayoff: true
    });
  });

  // Round 3 (Week 17): Nebuchadnezzar Cup & 3rd Place Game
  let cupGame = null;
  let thirdPlaceGame = null;

  byWeek[w3].forEach(m => {
    const homeSeed = Number(m.homeSeed || seedMap[m.homeOwner] || 99);
    const awaySeed = Number(m.awaySeed || seedMap[m.awayOwner] || 99);
    let stage = null;

    if (semiWinners.has(m.homeOwner) && semiWinners.has(m.awayOwner)) {
      stage = 'Nebuchadnezzar Cup';
    } else if (semiLosers.has(m.homeOwner) && semiLosers.has(m.awayOwner)) {
      stage = '3rd Place Game';
    }
    if (!stage) return;

    const { winner } = getGameWinnerAndLoser({ ...m, homeSeed, awaySeed });
    const entry = {
      week: w3,
      weekNumber: w3,
      seasonYear,
      year: seasonYear,
      homeOwner: m.homeOwner,
      homeTeam: m.homeTeam,
      homeScore: Number(m.homeScore || 0),
      homeSeed,
      awayOwner: m.awayOwner,
      awayTeam: m.awayTeam,
      awayScore: Number(m.awayScore || 0),
      awaySeed,
      winner,
      margin: parseFloat(Math.abs(Number(m.homeScore || 0) - Number(m.awayScore || 0)).toFixed(2)),
      stage,
      isPlayoff: true
    };
    classified.push(entry);
    if (stage === 'Nebuchadnezzar Cup') cupGame = entry;
    if (stage === '3rd Place Game') thirdPlaceGame = entry;
  });

  // Sort reverse-chronological (Week 17 -> 16 -> 15) matching Y2K historical convention
  const stagePriority = { 'Nebuchadnezzar Cup': 1, '3rd Place Game': 2, 'Semi-Finals': 3, 'Wild Card': 4 };
  classified.sort((a, b) => (b.week - a.week) || ((stagePriority[a.stage] || 99) - (stagePriority[b.stage] || 99)) || (Math.min(a.homeSeed, a.awaySeed) - Math.min(b.homeSeed, b.awaySeed)));

  // Build championship podium object if Nebuchadnezzar Cup is completed
  let championship = null;
  if (cupGame && cupGame.winner && cupGame.winner !== 'TBD') {
    const firstIsHome = cupGame.winner === cupGame.homeOwner;
    const thirdIsHome = thirdPlaceGame ? (thirdPlaceGame.winner === thirdPlaceGame.homeOwner) : true;
    const scoringChamp = [...(standings || [])].sort((a, b) => (b.pointsFor || 0) - (a.pointsFor || 0))[0];
    championship = {
      seasonYear,
      firstOwner: firstIsHome ? cupGame.homeOwner : cupGame.awayOwner,
      firstTeam: firstIsHome ? cupGame.homeTeam : cupGame.awayTeam,
      secondOwner: firstIsHome ? cupGame.awayOwner : cupGame.homeOwner,
      secondTeam: firstIsHome ? cupGame.awayTeam : cupGame.homeTeam,
      thirdOwner: thirdPlaceGame ? (thirdIsHome ? thirdPlaceGame.homeOwner : thirdPlaceGame.awayOwner) : '',
      thirdTeam: thirdPlaceGame ? (thirdIsHome ? thirdPlaceGame.homeTeam : thirdPlaceGame.awayTeam) : '',
      scoringChampOwner: scoringChamp?.ownerName || '',
      scoringChampTeam: scoringChamp?.teamName || '',
      scoringChampPF: scoringChamp ? Number((scoringChamp.pointsFor || 0).toFixed(2)) : 0
    };
  }

  return { playoffMatchups: classified, championship };
}

/**
 * Classifies Pride Guys postseason matchups (Weeks regularSeasonWeeks+1 .. regularSeasonWeeks+3)
 * for 6-team Championship Bracket (#1 & #2 on Bye) + Consolation Ladder (4 teams in 10-team
 * league or 6 teams in 12-team league).
 */
export function classifyPridePlayoffMatchups({
  rawMatchups = [],
  standings = [],
  seasonYear = 2026,
  regularSeasonWeeks = 14,
  playoffTeamCount = 6,
  includeScheduled = false
} = {}) {
  const seedMap = buildSeedMap(standings);
  const byeCount = playoffTeamCount === 6 ? 2 : (playoffTeamCount === 7 ? 1 : 0);
  const byeOwners = new Set(
    (standings || [])
      .filter((s, idx) => (Number(s.rank) || (idx + 1)) <= byeCount)
      .map(s => s.ownerName)
  );

  const w1 = regularSeasonWeeks + 1; // Week 15
  const w2 = regularSeasonWeeks + 2; // Week 16
  const w3 = regularSeasonWeeks + 3; // Week 17

  const playoffRaw = (rawMatchups || []).filter(m => {
    const wk = Number(m.weekNumber || m.week);
    const hs = Number(m.homeScore || 0);
    const as = Number(m.awayScore || 0);
    // Ignore bye-week phantom entries where one side is missing / TBD
    const hasBothOwners = Boolean(m.homeOwner && m.awayOwner && m.homeOwner !== 'TBD' && m.awayOwner !== 'TBD');
    return wk >= w1 && wk <= w3 && hasBothOwners && ((hs > 0 || as > 0) || includeScheduled);
  });

  const byWeek = { [w1]: [], [w2]: [], [w3]: [] };
  playoffRaw.forEach(m => {
    const wk = Number(m.weekNumber || m.week);
    if (byWeek[wk]) byWeek[wk].push(m);
  });

  const classified = [];
  const wildCardWinners = new Set();
  const wildCardLosers = new Set();
  const semiWinners = new Set();
  const semiLosers = new Set();

  function formatPridePlayoffEntry(m, week, stage, homeSeed, awaySeed, winner) {
    const hs = Number(m.homeScore || 0);
    const as = Number(m.awayScore || 0);
    const entry = {
      week,
      weekNumber: week,
      seasonYear,
      year: seasonYear,
      stage,
      homeOwner: m.homeOwner,
      homeTeam: m.homeTeam,
      homeScore: hs,
      homeSeed,
      awayOwner: m.awayOwner,
      awayTeam: m.awayTeam,
      awayScore: as,
      awaySeed,
      winner,
      margin: parseFloat(Math.abs(hs - as).toFixed(2)),
      isPlayoff: true,
      team1Owner: m.homeOwner,
      team1Score: hs,
      team2Owner: m.awayOwner,
      team2Score: as
    };
    if (m.playoffTierType || m.rawTier) {
      entry.rawTier = m.playoffTierType || m.rawTier;
    }
    return entry;
  }

  // Round 1 (Week 15): Wild Card + Opening Consolation Ladder
  const w1Games = [...byWeek[w1]].sort((a, b) => {
    const sA = Math.min(Number(a.homeSeed || seedMap[a.homeOwner] || 99), Number(a.awaySeed || seedMap[a.awayOwner] || 99));
    const sB = Math.min(Number(b.homeSeed || seedMap[b.homeOwner] || 99), Number(b.awaySeed || seedMap[b.awayOwner] || 99));
    return sA - sB;
  });

  w1Games.forEach(m => {
    const homeSeed = Number(m.homeSeed || seedMap[m.homeOwner] || 99);
    const awaySeed = Number(m.awaySeed || seedMap[m.awayOwner] || 99);
    const tier = String(m.playoffTierType || m.rawTier || '').toUpperCase();
    const isConsolation = tier.includes('LOSERS') || (homeSeed > playoffTeamCount && awaySeed > playoffTeamCount);
    const isWildCard = !isConsolation && (tier === 'WINNERS_BRACKET' || (homeSeed <= playoffTeamCount && awaySeed <= playoffTeamCount));

    const stage = isWildCard ? 'Wild Card' : 'Consolation Ladder';
    const { winner, loser } = getGameWinnerAndLoser({ ...m, homeSeed, awaySeed });
    if (isWildCard) {
      if (winner && winner !== 'TBD' && winner !== 'Tie') wildCardWinners.add(winner);
      if (loser && loser !== 'TBD' && loser !== 'Tie') wildCardLosers.add(loser);
    }

    classified.push(formatPridePlayoffEntry(m, w1, stage, homeSeed, awaySeed, winner));
  });

  // Round 2 (Week 16): Semi-Finals, 5th Place Game, Consolation Ladder
  const semiContenders = new Set([...byeOwners, ...wildCardWinners]);
  const w2Games = [...byWeek[w2]].sort((a, b) => {
    const sA = Math.min(Number(a.homeSeed || seedMap[a.homeOwner] || 99), Number(a.awaySeed || seedMap[a.awayOwner] || 99));
    const sB = Math.min(Number(b.homeSeed || seedMap[b.homeOwner] || 99), Number(b.awaySeed || seedMap[b.awayOwner] || 99));
    return sA - sB;
  });

  w2Games.forEach(m => {
    const homeSeed = Number(m.homeSeed || seedMap[m.homeOwner] || 99);
    const awaySeed = Number(m.awaySeed || seedMap[m.awayOwner] || 99);
    const tier = String(m.playoffTierType || m.rawTier || '').toUpperCase();

    let stage = 'Consolation Ladder';
    if (tier.includes('LOSERS') || (homeSeed > playoffTeamCount && awaySeed > playoffTeamCount)) {
      stage = 'Consolation Ladder';
    } else if (tier === 'WINNERS_CONSOLATION_LADDER' || (wildCardLosers.has(m.homeOwner) && wildCardLosers.has(m.awayOwner))) {
      stage = '5th Place Game';
    } else if (tier === 'WINNERS_BRACKET' || (semiContenders.has(m.homeOwner) && semiContenders.has(m.awayOwner))) {
      stage = 'Semi-Finals';
    }

    const { winner, loser } = getGameWinnerAndLoser({ ...m, homeSeed, awaySeed });
    if (stage === 'Semi-Finals') {
      if (winner && winner !== 'TBD' && winner !== 'Tie') semiWinners.add(winner);
      if (loser && loser !== 'TBD' && loser !== 'Tie') semiLosers.add(loser);
    }

    classified.push(formatPridePlayoffEntry(m, w2, stage, homeSeed, awaySeed, winner));
  });

  // Round 3 (Week 17): Championship Final, 3rd Place Game, 5th Place Game, Consolation Ladder
  let finalGame = null;
  let thirdPlaceGame = null;
  const w3Games = [...byWeek[w3]].sort((a, b) => {
    const sA = Math.min(Number(a.homeSeed || seedMap[a.homeOwner] || 99), Number(a.awaySeed || seedMap[a.awayOwner] || 99));
    const sB = Math.min(Number(b.homeSeed || seedMap[b.homeOwner] || 99), Number(b.awaySeed || seedMap[b.awayOwner] || 99));
    return sA - sB;
  });

  w3Games.forEach(m => {
    const homeSeed = Number(m.homeSeed || seedMap[m.homeOwner] || 99);
    const awaySeed = Number(m.awaySeed || seedMap[m.awayOwner] || 99);
    const tier = String(m.playoffTierType || m.rawTier || '').toUpperCase();

    let stage = 'Consolation Ladder';
    if (semiWinners.has(m.homeOwner) && semiWinners.has(m.awayOwner)) {
      stage = 'Championship Final';
    } else if (semiLosers.has(m.homeOwner) && semiLosers.has(m.awayOwner)) {
      stage = '3rd Place Game';
    } else if (tier === 'WINNERS_CONSOLATION_LADDER' || (wildCardLosers.has(m.homeOwner) && wildCardLosers.has(m.awayOwner))) {
      stage = '5th Place Game';
    } else if (!tier.includes('LOSERS') && homeSeed <= playoffTeamCount && awaySeed <= playoffTeamCount) {
      stage = tier === 'WINNERS_BRACKET' ? 'Championship Final' : '5th Place Game';
    }

    const { winner } = getGameWinnerAndLoser({ ...m, homeSeed, awaySeed });
    const entry = formatPridePlayoffEntry(m, w3, stage, homeSeed, awaySeed, winner);
    classified.push(entry);
    if (stage === 'Championship Final') finalGame = entry;
    if (stage === '3rd Place Game') thirdPlaceGame = entry;
  });

  // Sort chronological (Week 15 -> 16 -> 17) with championship stages before consolation, matching Pride Guys historical convention
  const stageOrder = {
    'Wild Card': 1,
    'Semi-Finals': 1,
    'Championship Final': 1,
    '3rd Place Game': 2,
    '5th Place Game': 3,
    'Consolation Ladder': 4
  };
  classified.sort((a, b) =>
    (a.week - b.week) ||
    ((stageOrder[a.stage] || 9) - (stageOrder[b.stage] || 9)) ||
    (Math.min(a.homeSeed, a.awaySeed) - Math.min(b.homeSeed, b.awaySeed))
  );

  let championship = null;
  if (finalGame && finalGame.winner && finalGame.winner !== 'TBD') {
    const firstIsHome = finalGame.winner === finalGame.homeOwner;
    const thirdIsHome = thirdPlaceGame ? (thirdPlaceGame.winner === thirdPlaceGame.homeOwner) : true;
    const scoringChamp = [...(standings || [])].sort((a, b) => (b.pointsFor || 0) - (a.pointsFor || 0))[0];
    championship = {
      seasonYear,
      firstOwner: firstIsHome ? finalGame.homeOwner : finalGame.awayOwner,
      firstTeam: firstIsHome ? finalGame.homeTeam : finalGame.awayTeam,
      secondOwner: firstIsHome ? finalGame.awayOwner : finalGame.homeOwner,
      secondTeam: firstIsHome ? finalGame.awayTeam : finalGame.homeTeam,
      thirdOwner: thirdPlaceGame ? (thirdIsHome ? thirdPlaceGame.homeOwner : thirdPlaceGame.awayOwner) : '',
      thirdTeam: thirdPlaceGame ? (thirdIsHome ? thirdPlaceGame.homeTeam : thirdPlaceGame.awayTeam) : '',
      scoringChampOwner: scoringChamp?.ownerName || '',
      scoringChampTeam: scoringChamp?.teamName || '',
      scoringChampPF: scoringChamp ? Number((scoringChamp.pointsFor || 0).toFixed(2)) : 0
    };
  }

  return { playoffMatchups: classified, championship };
}
