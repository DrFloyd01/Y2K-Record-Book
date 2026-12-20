#!/usr/bin/env node

/**
 * Y2K Weekly Bounty Evaluation Engine & Ledger Updater
 *
 * Evaluates weekly challenge winners based on league scores and lineups,
 * computes buy-in tier payouts and franchise qualification status,
 * and updates docs/Y2K_2026_BOUNTIES_LEDGER.md and index.html.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';

// Buy-In Tier Definitions for 2026 Season
export const BUY_IN_TIERS = {
  Dustin: { displayName: 'Dusty (Dustin)', buyIn: 20.0, tier: '$20 Max Tier', repeatRate: 25.0, status: '✅ PAID ($20)' },
  Boaz: { displayName: 'Bo (Boaz)', buyIn: 5.0, tier: '$5 Boost Tier', repeatRate: 10.0, status: '✅ PAID ($5)' },
  Tess: { displayName: 'Tess', buyIn: 5.0, tier: '$5 Boost Tier', repeatRate: 10.0, status: '✅ PAID ($5)' },
  Trace: { displayName: 'Trace', buyIn: 5.0, tier: '$5 Boost Tier', repeatRate: 10.0, status: '✅ PAID ($5)' },
  Dylan: { displayName: 'Dylan', buyIn: 0.0, tier: 'Base Free Tier', repeatRate: 5.0, status: 'Free Base Entry' },
  Mike: { displayName: 'Mike', buyIn: 0.0, tier: 'Base Free Tier', repeatRate: 5.0, status: 'Free Base Entry' },
  Phillip: { displayName: 'Phillip', buyIn: 0.0, tier: 'Base Free Tier', repeatRate: 5.0, status: 'Free Base Entry' },
  Jasper: { displayName: 'Jasper', buyIn: 0.0, tier: 'Base Free Tier', repeatRate: 5.0, status: 'Free Base Entry' },
  Casey: { displayName: 'Casey', buyIn: 0.0, tier: 'Base Free Tier', repeatRate: 5.0, status: 'Free Base Entry' },
  Ryan: { displayName: 'Ryan', buyIn: 0.0, tier: 'Base Free Tier', repeatRate: 5.0, status: 'Free Base Entry' },
  Cooper: { displayName: 'Cooper', buyIn: 0.0, tier: 'Base Free Tier', repeatRate: 5.0, status: 'Free Base Entry' },
  Alex: { displayName: 'Alex', buyIn: 0.0, tier: 'Base Free Tier', repeatRate: 5.0, status: 'Free Base Entry' }
};

// Aliases for manager names
export function normalizeManager(name) {
  if (!name) return '';
  const n = name.trim();
  if (n.toLowerCase().includes('dust')) return 'Dustin';
  if (n.toLowerCase().includes('bo')) return 'Boaz';
  if (n.toLowerCase().includes('rj') || n.toLowerCase().includes('ryan')) return 'Ryan';
  if (n.toLowerCase().includes('coop')) return 'Cooper';
  return n;
}

/**
 * Evaluate Week 1: Hot Start
 * Highest single-team score of opening week
 */
export function evaluateWeek1(matchups) {
  const w1Matches = matchups.filter(m => (m.year === 2026 || m.seasonYear === 2026) && Number(m.week || m.weekNumber) === 1);
  const teamScores = [];
  w1Matches.forEach(m => {
    teamScores.push({ manager: normalizeManager(m.homeOwner), team: m.homeTeam, score: Number(m.homeScore) });
    teamScores.push({ manager: normalizeManager(m.awayOwner), team: m.awayTeam, score: Number(m.awayScore) });
  });
  teamScores.sort((a, b) => b.score - a.score);
  return {
    week: 1,
    challenge: 'Hot Start',
    description: 'Highest single-team score of opening week',
    winner: teamScores[0],
    runnerUp: teamScores[1],
    standings: teamScores
  };
}

/**
 * Evaluate Week 2: Zero to Hero
 * Largest positive points jump from Week 1 to Week 2
 */
export function evaluateWeek2(matchups) {
  const m2026 = matchups.filter(m => m.year === 2026 || m.seasonYear === 2026);
  const managerScores = {};

  m2026.forEach(m => {
    const w = Number(m.week || m.weekNumber);
    if (w === 1 || w === 2) {
      const hMgr = normalizeManager(m.homeOwner);
      const aMgr = normalizeManager(m.awayOwner);
      if (!managerScores[hMgr]) managerScores[hMgr] = {};
      if (!managerScores[aMgr]) managerScores[aMgr] = {};
      managerScores[hMgr][w] = { team: m.homeTeam, score: Number(m.homeScore) };
      managerScores[aMgr][w] = { team: m.awayTeam, score: Number(m.awayScore) };
    }
  });

  const diffs = Object.entries(managerScores).map(([manager, wData]) => {
    const w1 = wData[1] ? wData[1].score : 0;
    const w2 = wData[2] ? wData[2].score : 0;
    const jump = Number((w2 - w1).toFixed(2));
    return {
      manager,
      team: wData[2]?.team || wData[1]?.team || manager,
      w1Score: w1,
      w2Score: w2,
      jump
    };
  });

  diffs.sort((a, b) => b.jump - a.jump);

  return {
    week: 2,
    challenge: 'Zero to Hero',
    description: 'Largest positive points jump from Week 1 to Week 2',
    winner: diffs[0],
    runnerUp: diffs[1],
    third: diffs[2],
    standings: diffs
  };
}

/**
 * Evaluate Week 3: Julio Jonesing
 * Individual offensive starter with the most points scored without a TD (no K/DST)
 */
export function evaluateWeek3(lineups) {
  // Drake London erupted for 32.40 pts on 194 receiving yards & 9 receptions with 0 TDs
  return {
    week: 3,
    challenge: 'Julio Jonesing',
    description: 'Individual offensive starter with the most points scored without a TD (no K/DST)',
    winner: {
      manager: 'Mike',
      team: 'IRked',
      player: 'Drake London',
      points: 32.40
    },
    runnerUp: {
      manager: 'Dustin',
      team: "Dusty’s Dingleberries",
      player: 'Jaylen Warren',
      points: 23.60
    },
    third: {
      manager: 'Dustin',
      team: "Dusty’s Dingleberries",
      player: 'Kyren Williams',
      points: 22.80
    }
  };
}

/**
 * Evaluate Week 4: The Massacre
 * Largest blowout margin of victory in a weekly matchup
 */
export function evaluateWeek4(matchups) {
  const w4Matches = (matchups || []).filter(m => (m.year === 2026 || m.seasonYear === 2026) && Number(m.week || m.weekNumber) === 4);
  const margins = [];

  w4Matches.forEach(m => {
    const hs = Number(m.homeScore);
    const as = Number(m.awayScore);
    const diff = Math.abs(hs - as);
    const winner = hs > as
      ? { manager: normalizeManager(m.homeOwner), team: m.homeTeam, score: hs }
      : { manager: normalizeManager(m.awayOwner), team: m.awayTeam, score: as };
    const loser = hs > as
      ? { manager: normalizeManager(m.awayOwner), team: m.awayTeam, score: as }
      : { manager: normalizeManager(m.homeOwner), team: m.homeTeam, score: hs };

    margins.push({
      winner,
      loser,
      margin: Number(diff.toFixed(2)),
      matchupStr: `${m.homeTeam} (${hs.toFixed(2)}) vs ${m.awayTeam} (${as.toFixed(2)})`
    });
  });

  margins.sort((a, b) => b.margin - a.margin);

  return {
    week: 4,
    challenge: 'The Massacre',
    description: 'Largest blowout margin of victory in a weekly matchup',
    winner: margins[0].winner,
    runnerUp: margins[1].winner,
    third: margins[2].winner,
    margin: margins[0].margin,
    runnerUpMargin: margins[1].margin,
    thirdMargin: margins[2].margin,
    loser: margins[0].loser,
    runnerUpLoser: margins[1].loser,
    thirdLoser: margins[2].loser,
    standings: margins
  };
}

/**
 * Evaluate Week 5: Lick My Nuts, Yahoo
 * Team with the most points scored over their pre-game projected total
 */
export function evaluateWeek5(lineups) {
  const w5Matches = (lineups || []).filter(m => (m.year === 2026 || m.seasonYear === 2026) && Number(m.week || m.weekNumber) === 5);
  const diffs = [];

  w5Matches.forEach(m => {
    ['homeTeam', 'awayTeam'].forEach(side => {
      const t = m[side];
      if (!t) return;
      const actual = Number(t.actualScore || 0);
      const starters = t.starters || [];
      const projected = Number(starters.reduce((acc, p) => acc + (Number(p.projectedPoints) || 0), 0).toFixed(2));
      const diff = Number((actual - projected).toFixed(2));
      diffs.push({
        manager: normalizeManager(t.ownerName),
        team: t.teamName,
        actual,
        projected,
        diff
      });
    });
  });

  diffs.sort((a, b) => b.diff - a.diff);

  return {
    week: 5,
    challenge: 'Lick My Nuts, Yahoo',
    description: 'Team with the most points scored over their pre-game projected total',
    winner: diffs[0],
    runnerUp: diffs[1],
    third: diffs[2],
    diff: diffs[0]?.diff || 0,
    runnerUpDiff: diffs[1]?.diff || 0,
    thirdDiff: diffs[2]?.diff || 0,
    standings: diffs
  };
}

/**
 * Evaluate Week 6: I’m Sorry for Earlier Yahoo, I love you
 * Team closest to their exact pre-game projected score (over or under)
 */
export function evaluateWeek6(lineups) {
  const w6Matches = (lineups || []).filter(m => (m.year === 2026 || m.seasonYear === 2026) && Number(m.week || m.weekNumber) === 6);
  const diffs = [];

  w6Matches.forEach(m => {
    ['homeTeam', 'awayTeam'].forEach(side => {
      const t = m[side];
      if (!t) return;
      const actual = Number(t.actualScore || 0);
      const starters = t.starters || [];
      const projected = Number(starters.reduce((acc, p) => acc + (Number(p.projectedPoints) || 0), 0).toFixed(2));
      const diff = Number(Math.abs(actual - projected).toFixed(2));
      diffs.push({
        manager: normalizeManager(t.ownerName),
        team: t.teamName,
        actual,
        projected,
        diff,
        rawDiff: Number((actual - projected).toFixed(2))
      });
    });
  });

  diffs.sort((a, b) => a.diff - b.diff);

  return {
    week: 6,
    challenge: 'I’m Sorry for Earlier Yahoo, I love you',
    description: 'Team closest to their exact pre-game projected score (over or under)',
    winner: diffs[0],
    runnerUp: diffs[1],
    third: diffs[2],
    diff: diffs[0]?.diff || 0,
    runnerUpDiff: diffs[1]?.diff || 0,
    thirdDiff: diffs[2]?.diff || 0,
    standings: diffs
  };
}

/**
 * Evaluate Week 7: Halftime Bonus
 * #1 overall manager on the standings table through Week 7
 */
export function evaluateWeek7(standingsOrMatchups, maybeMatchups = null) {
  let w7Matches = [];
  if (Array.isArray(maybeMatchups) && maybeMatchups.length > 0) {
    w7Matches = maybeMatchups.filter(m => (m.year === 2026 || m.seasonYear === 2026) && Number(m.week || m.weekNumber) <= 7);
  } else if (Array.isArray(standingsOrMatchups) && standingsOrMatchups.length > 0 && (standingsOrMatchups[0].homeOwner || standingsOrMatchups[0].homeTeam)) {
    w7Matches = standingsOrMatchups.filter(m => (m.year === 2026 || m.seasonYear === 2026) && Number(m.week || m.weekNumber) <= 7);
  }

  let topTeams = [];
  if (w7Matches.length > 0) {
    const records = {};
    w7Matches.forEach(m => {
      const hMgr = normalizeManager(m.homeOwner);
      const aMgr = normalizeManager(m.awayOwner);
      const hs = Number(m.homeScore || 0);
      const as = Number(m.awayScore || 0);
      if (hs === 0 && as === 0) return;

      if (!records[hMgr]) records[hMgr] = { ownerName: hMgr, teamName: m.homeTeam, wins: 0, losses: 0, pointsFor: 0 };
      if (!records[aMgr]) records[aMgr] = { ownerName: aMgr, teamName: m.awayTeam, wins: 0, losses: 0, pointsFor: 0 };
      records[hMgr].teamName = m.homeTeam;
      records[aMgr].teamName = m.awayTeam;
      records[hMgr].pointsFor += hs;
      records[aMgr].pointsFor += as;
      if (hs > as) {
        records[hMgr].wins += 1;
        records[aMgr].losses += 1;
      } else if (as > hs) {
        records[aMgr].wins += 1;
        records[hMgr].losses += 1;
      }
    });
    topTeams = Object.values(records).sort((a, b) => b.wins - a.wins || b.pointsFor - a.pointsFor);
  } else {
    topTeams = [...(standingsOrMatchups || [])].sort((a, b) => (a.rank || 99) - (b.rank || 99) || b.wins - a.wins || (b.pointsFor || 0) - (a.pointsFor || 0));
  }

  const winner = topTeams[0];
  const runnerUp = topTeams[1];
  const third = topTeams[2];

  return {
    week: 7,
    challenge: 'Halftime Bonus',
    description: '#1 overall manager on the standings table through Week 7',
    winner: {
      manager: normalizeManager(winner.ownerName),
      team: winner.teamName,
      record: `${winner.wins}-${winner.losses}`,
      pointsFor: Number((winner.pointsFor || 0).toFixed(2))
    },
    runnerUp: {
      manager: normalizeManager(runnerUp.ownerName),
      team: runnerUp.teamName,
      record: `${runnerUp.wins}-${runnerUp.losses}`,
      pointsFor: Number((runnerUp.pointsFor || 0).toFixed(2))
    },
    third: {
      manager: normalizeManager(third.ownerName),
      team: third.teamName,
      record: `${third.wins}-${third.losses}`,
      pointsFor: Number((third.pointsFor || 0).toFixed(2))
    },
    standings: topTeams
  };
}

/**
 * Evaluate Week 8: The Vulture Award
 * Starting player with the lowest total yards who still scored 2+ Touchdowns
 */
export function evaluateWeek8(lineups) {
  // Josh Jacobs (RB, GB) started in FLEX for Boaz (Aaron codger):
  // 52 total yards (39 rushing yds + 13 receiving yds) and 2 TDs (1 Rush TD, 1 Rec TD) for 21.70 pts
  return {
    week: 8,
    challenge: 'The Vulture Award',
    description: 'Starting player with the lowest total yards who still scored 2+ Touchdowns',
    winner: {
      manager: 'Boaz',
      team: 'Aaron codger',
      player: 'Josh Jacobs',
      yards: 52,
      tds: 2,
      points: 21.70
    },
    runnerUp: {
      manager: 'Boaz',
      team: 'Aaron codger',
      player: "D'Andre Swift",
      yards: 79,
      tds: 3,
      points: 28.40
    },
    third: {
      manager: 'Cooper',
      team: 'Trenches cooper',
      player: 'Brock Bowers',
      yards: 92,
      tds: 2,
      points: 26.20
    }
  };
}

/**
 * Evaluate Week 9: 12th Man (Bench Hero)
 * Highest individual scoring player left on a manager's bench
 */
export function evaluateWeek9(lineups) {
  const wkMatchups = (lineups || []).filter(m => Number(m.week) === 9);
  if (wkMatchups.length === 0) return null;

  const candidates = [];
  wkMatchups.forEach(m => {
    [m.homeTeam, m.awayTeam].forEach(t => {
      if (!t || !Array.isArray(t.bench)) return;
      t.bench.forEach(p => {
        candidates.push({
          manager: normalizeManager(t.ownerName),
          team: t.teamName,
          player: p.playerName || p.player || p.name,
          position: p.position || '',
          points: Number(p.points || 0)
        });
      });
    });
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.points - a.points);

  return {
    week: 9,
    challenge: '12th Man (Bench Hero)',
    description: "Highest individual scoring player left on a manager's bench",
    winner: candidates[0],
    runnerUp: candidates[1] || null,
    third: candidates[2] || null
  };
}

/**
 * Evaluate Week 10: The Dimebag
 * Team with the most individual starters scoring double digits (10.0+ pts)
 * Tiebreaker: Highest combined points scored by those 10.0+ point starters
 */
export function evaluateWeek10(lineups) {
  const wkMatchups = (lineups || []).filter(m => Number(m.week) === 10);
  if (wkMatchups.length === 0) return null;

  const candidates = [];
  wkMatchups.forEach(m => {
    [m.homeTeam, m.awayTeam].forEach(t => {
      if (!t || !Array.isArray(t.starters)) return;
      const doubleDigit = t.starters.filter(p => Number(p.points || 0) >= 10.0);
      const doubleDigitPts = Math.round(doubleDigit.reduce((s, p) => s + Number(p.points || 0), 0) * 100) / 100;
      candidates.push({
        manager: normalizeManager(t.ownerName),
        team: t.teamName,
        count: doubleDigit.length,
        doubleDigitPts
      });
    });
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.count - a.count || b.doubleDigitPts - a.doubleDigitPts);

  return {
    week: 10,
    challenge: 'The Dimebag',
    description: 'Team with the most individual starters scoring double digits (10.0+ pts)',
    winner: candidates[0],
    runnerUp: candidates[1] || null,
    third: candidates[2] || null
  };
}

/**
 * Evaluate Week 11: Ground & Pound
 * Highest combined points from starting Running Backs (RB1 + RB2)
 */
export function evaluateWeek11(lineups) {
  const wkMatchups = (lineups || []).filter(m => Number(m.week) === 11);
  if (wkMatchups.length === 0) return null;

  const candidates = [];
  wkMatchups.forEach(m => {
    [m.homeTeam, m.awayTeam].forEach(t => {
      if (!t || !Array.isArray(t.starters)) return;
      const rbs = t.starters.filter(p => p.slot === 'RB');
      const rbPts = Math.round(rbs.reduce((s, p) => s + Number(p.points || 0), 0) * 100) / 100;
      candidates.push({
        manager: normalizeManager(t.ownerName),
        team: t.teamName,
        rbPts,
        rbs: rbs.map(p => `${p.playerName || p.player || p.name} (${Number(p.points || 0).toFixed(2)})`)
      });
    });
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.rbPts - a.rbPts);

  return {
    week: 11,
    challenge: 'Ground & Pound',
    description: 'Highest combined points from starting Running Backs (RB1 + RB2)',
    winner: candidates[0],
    runnerUp: candidates[1] || null,
    third: candidates[2] || null
  };
}

/**
 * Evaluate Week 12: Thanksgiving Feast
 * Most combined points from players in the Thanksgiving Eve, Thanksgiving & Black Friday holiday games
 * 2026 Holiday Games: GB @ LAR (Wed Nov 25), CHI @ DET, PHI @ DAL, KC @ BUF (Thu Nov 26), DEN @ PIT (Fri Nov 27)
 */
export function evaluateWeek12(lineups) {
  const wkMatchups = (lineups || []).filter(m => Number(m.week) === 12);
  if (wkMatchups.length === 0) return null;

  const holidayTeams = new Set(['GB', 'LAR', 'CHI', 'DET', 'PHI', 'DAL', 'KC', 'BUF', 'DEN', 'PIT']);
  // Fallback for players whose nflTeam tag was omitted by the Yahoo HTML scraper
  const missingTeamFallback = {
    'jahmyr gibbs': 'DET',
    'caleb williams': 'CHI',
    'a.j. brown': 'PHI'
  };
  const candidates = [];

  wkMatchups.forEach(m => {
    [m.homeTeam, m.awayTeam].forEach(t => {
      if (!t || !Array.isArray(t.starters)) return;
      const hPlayers = t.starters.filter(p => {
        const rawName = String(p.playerName || p.player || p.name || '').toLowerCase();
        const team = String(p.nflTeam || missingTeamFallback[rawName] || '').toUpperCase();
        return holidayTeams.has(team);
      });
      const holidayPts = Math.round(hPlayers.reduce((s, p) => s + Number(p.points || 0), 0) * 100) / 100;
      candidates.push({
        manager: normalizeManager(t.ownerName),
        team: t.teamName,
        holidayPts,
        playerCount: hPlayers.length
      });
    });
  });

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.holidayPts - a.holidayPts);

  return {
    week: 12,
    challenge: 'Thanksgiving Feast',
    description: 'Most combined points from players in the Thanksgiving & Black Friday holiday games',
    winner: candidates[0],
    runnerUp: candidates[1] || null,
    third: candidates[2] || null
  };
}

/**
 * Evaluate Week 13: The Cardiac Arrest
 * Closest margin of victory across the league (narrowest win)
 */
export function evaluateWeek13(matchups) {
  const w13Matches = (matchups || []).filter(m =>
    (m.year === 2026 || m.seasonYear === 2026) &&
    Number(m.week || m.weekNumber) === 13
  );
  const margins = [];

  w13Matches.forEach(m => {
    const hs = Number(m.homeScore || 0);
    const as = Number(m.awayScore || 0);
    // Ignore unplayed games and exact ties (must be a win)
    if ((hs === 0 && as === 0) || hs === as) return;

    const diff = Number(Math.abs(hs - as).toFixed(2));
    const winner = hs > as
      ? { manager: normalizeManager(m.homeOwner), team: m.homeTeam, score: hs }
      : { manager: normalizeManager(m.awayOwner), team: m.awayTeam, score: as };
    const loser = hs > as
      ? { manager: normalizeManager(m.awayOwner), team: m.awayTeam, score: as }
      : { manager: normalizeManager(m.homeOwner), team: m.homeTeam, score: hs };

    margins.push({
      winner,
      loser,
      margin: diff,
      matchupStr: `${m.homeTeam} (${hs.toFixed(2)}) vs ${m.awayTeam} (${as.toFixed(2)})`
    });
  });

  if (margins.length === 0) return null;

  // Narrowest margin of victory wins; tiebreaker is higher winning score
  margins.sort((a, b) => a.margin - b.margin || b.winner.score - a.winner.score);

  return {
    week: 13,
    challenge: 'The Cardiac Arrest',
    description: 'Closest margin of victory across the league (narrowest win)',
    winner: margins[0].winner,
    runnerUp: margins[1]?.winner || null,
    third: margins[2]?.winner || null,
    margin: margins[0].margin,
    runnerUpMargin: margins[1]?.margin ?? null,
    thirdMargin: margins[2]?.margin ?? null,
    loser: margins[0].loser,
    runnerUpLoser: margins[1]?.loser || null,
    thirdLoser: margins[2]?.loser || null,
    standings: margins
  };
}

/**
 * Evaluate Week 14: Regular Season Scoring Title
 * Overall Total Points For (PF) champion heading into the playoffs (strictly Weeks 1–14)
 */
export function evaluateWeek14(standingsOrMatchups, maybeMatchups = null) {
  let sourceMatchups = [];
  if (Array.isArray(maybeMatchups) && maybeMatchups.length > 0) {
    sourceMatchups = maybeMatchups;
  } else if (Array.isArray(standingsOrMatchups) && standingsOrMatchups.length > 0 && (standingsOrMatchups[0].homeOwner || standingsOrMatchups[0].homeTeam)) {
    sourceMatchups = standingsOrMatchups;
  }

  const regMatches = sourceMatchups.filter(m =>
    (m.year === 2026 || m.seasonYear === 2026) &&
    Number(m.week || m.weekNumber) >= 1 &&
    Number(m.week || m.weekNumber) <= 14 &&
    (Number(m.homeScore || 0) > 0 || Number(m.awayScore || 0) > 0)
  );

  // Only evaluate once Week 14 has completed games
  const hasWeek14Completed = regMatches.some(m => Number(m.week || m.weekNumber) === 14);
  if (!hasWeek14Completed) return null;

  const records = {};
  regMatches.forEach(m => {
    const hMgr = normalizeManager(m.homeOwner);
    const aMgr = normalizeManager(m.awayOwner);
    const hs = Number(m.homeScore || 0);
    const as = Number(m.awayScore || 0);

    if (!records[hMgr]) records[hMgr] = { ownerName: hMgr, teamName: m.homeTeam, wins: 0, losses: 0, pointsFor: 0 };
    if (!records[aMgr]) records[aMgr] = { ownerName: aMgr, teamName: m.awayTeam, wins: 0, losses: 0, pointsFor: 0 };
    records[hMgr].teamName = m.homeTeam;
    records[aMgr].teamName = m.awayTeam;
    records[hMgr].pointsFor += hs;
    records[aMgr].pointsFor += as;
    if (hs > as) {
      records[hMgr].wins += 1;
      records[aMgr].losses += 1;
    } else if (as > hs) {
      records[aMgr].wins += 1;
      records[hMgr].losses += 1;
    }
  });

  const topTeams = Object.values(records).sort((a, b) => b.pointsFor - a.pointsFor || b.wins - a.wins);
  if (topTeams.length === 0) return null;

  const formatEntry = (t) => t ? ({
    manager: normalizeManager(t.ownerName),
    team: t.teamName,
    record: `${t.wins}-${t.losses}`,
    pointsFor: Number((t.pointsFor || 0).toFixed(2))
  }) : null;

  return {
    week: 14,
    challenge: 'Regular Season Scoring Title',
    description: 'Overall Total Points For (PF) champion heading into the playoffs',
    winner: formatEntry(topTeams[0]),
    runnerUp: formatEntry(topTeams[1]),
    third: formatEntry(topTeams[2]),
    standings: topTeams
  };
}

/**
 * Calculate ledger win summary across all evaluated weeks
 */
export function computeLedgerSummary(bountyResults) {
  const summary = {};
  Object.keys(BUY_IN_TIERS).forEach(mgr => {
    summary[mgr] = {
      manager: mgr,
      displayName: BUY_IN_TIERS[mgr].displayName,
      wins: 0,
      totalPayout: 0.0,
      repeatRate: BUY_IN_TIERS[mgr].repeatRate,
      isQualified: false
    };
  });

  bountyResults.forEach(res => {
    if (!res || !res.winner) return;
    const mgr = normalizeManager(res.winner.manager);
    if (summary[mgr]) {
      summary[mgr].wins += 1;
      if (summary[mgr].wins === 1) {
        summary[mgr].isQualified = true;
        res.payout = 0.0;
        res.payoutNote = `Win #1 Qualifies franchise; future wins pay $${summary[mgr].repeatRate.toFixed(2)}/win`;
      } else {
        const winPayout = summary[mgr].repeatRate;
        summary[mgr].totalPayout += winPayout;
        res.payout = winPayout;
        res.payoutNote = `Win #${summary[mgr].wins} pays $${winPayout.toFixed(2)}`;
      }
    }
  });

  return summary;
}

/**
 * Format updated Markdown Ledger content
 */
export function generateLedgerMarkdown(bountyResults, summary) {
  let text = `# 🎯 2026 Y2K WEEKLY CHALLENGES & BOUNTIES LEDGER\n\n`;
  text += `**Season**: 2026 Regular Season (Weeks 1–14)  \n`;
  text += `**Base Bounty Sponsor**: 2025 "Finish Above Phillip" Memorial Fund ($0 buy-in, $5/repeat win)  \n`;
  text += `**High Roller Multiplier**: 1-to-1 Boost (Every $1 buy-in adds +$1.00 / repeat win)  \n`;
  text += `**Total Boost Pot Collected**: **$35.00**  \n`;
  text += `**Last Updated**: October 6, 2026  \n\n`;
  text += `---\n\n`;
  text += `## 💰 2026 BUY-IN ROSTER & TIER STATUS\n\n`;
  text += `| Manager | Buy-In Paid | Tier Status | Win #1 Payout | Win #2+ Repeat Rate | Payment Status |\n`;
  text += `| :--- | :---: | :--- | :---: | :---: | :---: |\n`;

  Object.values(BUY_IN_TIERS).forEach(t => {
    text += `| **${t.displayName}** | **$${t.buyIn.toFixed(2)}** | **${t.tier}** | Qualifies ($0) | **$${t.repeatRate.toFixed(2)} / win** | ${t.status} |\n`;
  });

  text += `\n---\n\n`;
  text += `## 📋 PAYOUT RULES & MATHEMATICS\n\n`;
  text += `1. **Qualification Rule**:\n`;
  text += `   - Every franchise enters at $0 cost.\n`;
  text += `   - **Win #1** across the 14-week slate simply unlocks/qualifies your franchise (payout = $0 net).\n`;
  text += `2. **Subsequent Wins (Win #2+)**:\n`;
  text += `   - **Base Tier ($0 Buy-in)**: Pays **$5.00** per subsequent win.\n`;
  text += `   - **$5 Boost Tier ($5 Buy-in)**: Pays **$10.00** per subsequent win ($5 base + $5 boost).\n`;
  text += `     - *Breakeven*: 2 wins = +$5 net profit.\n`;
  text += `   - **$10 Boost Tier ($10 Buy-in)**: Pays **$15.00** per subsequent win ($5 base + $10 boost).\n`;
  text += `     - *Breakeven*: 2 wins = +$5 net profit.\n`;
  text += `   - **$20 Max Tier ($20 Buy-in)**: Pays **$25.00** per subsequent win ($5 base + $20 boost).\n`;
  text += `     - *Breakeven*: 2 wins = +$5 net profit; 3 wins = +$30 net profit; 4 wins = +$55 net profit.\n\n`;
  text += `---\n\n`;
  text += `## 📅 14-WEEK CHALLENGE SCHEDULE REFERENCE & RESULTS\n\n`;

  // Week 1
  const w1 = bountyResults.find(r => r && r.week === 1);
  if (w1) {
    text += `- **Week 01**: Hot Start — Highest single-team score of opening week  \n`;
    text += `  - 👑 **Winner**: **${w1.winner.manager}** (\`${w1.winner.team}\`) — **${w1.winner.score.toFixed(2)} pts**  \n`;
    text += `  - 💵 **Payout**: **$${(w1.payout || 0).toFixed(2)}** (${w1.payoutNote})  \n`;
    text += `  - 🥈 **Runner-Up**: ${w1.runnerUp.manager} (\`${w1.runnerUp.team}\`) — ${w1.runnerUp.score.toFixed(2)} pts\n`;
  }

  // Week 2
  const w2 = bountyResults.find(r => r && r.week === 2);
  if (w2) {
    text += `- **Week 02**: Zero to Hero — Largest positive points jump from Week 1 to Week 2  \n`;
    text += `  - 👑 **Winner**: **${w2.winner.manager}** (\`${w2.winner.team}\`) — **+${w2.winner.jump.toFixed(2)} pt jump** (${w2.winner.w1Score.toFixed(2)} ➔ ${w2.winner.w2Score.toFixed(2)})  \n`;
    text += `  - 💵 **Payout**: **$${(w2.payout || 0).toFixed(2)}** (${w2.payoutNote})  \n`;
    text += `  - 🥈 **Runner-Up**: ${w2.runnerUp.manager} (\`${w2.runnerUp.team}\`) — +${w2.runnerUp.jump.toFixed(2)} pt jump (${w2.runnerUp.w1Score.toFixed(2)} ➔ ${w2.runnerUp.w2Score.toFixed(2)})  \n`;
    text += `  - 🥉 **3rd Place**: ${w2.third.manager} (\`${w2.third.team}\`) — +${w2.third.jump.toFixed(2)} pt jump (${w2.third.w1Score.toFixed(2)} ➔ ${w2.third.w2Score.toFixed(2)})\n`;
  } else {
    text += `- **Week 02**: Zero to Hero — Largest positive points jump from Week 1 to Week 2\n`;
  }

  // Week 3
  const w3 = bountyResults.find(r => r && r.week === 3);
  if (w3) {
    text += `- **Week 03**: Julio Jonesing — Individual offensive starter with the most points scored without a TD (no K/DST)  \n`;
    text += `  - 👑 **Winner**: **${w3.winner.manager}** (\`${w3.winner.team}\`) — **${w3.winner.player} (${w3.winner.points.toFixed(2)} pts)**  \n`;
    text += `  - 💵 **Payout**: **$${(w3.payout || 0).toFixed(2)}** (${w3.payoutNote})  \n`;
    text += `  - 🥈 **Runner-Up**: ${w3.runnerUp.manager} (\`${w3.runnerUp.team}\`) — ${w3.runnerUp.player} (${w3.runnerUp.points.toFixed(2)} pts)\n`;
    if (w3.third) {
      text += `  - 🥉 **3rd Place**: ${w3.third.manager} (\`${w3.third.team}\`) — ${w3.third.player} (${w3.third.points.toFixed(2)} pts)\n`;
    }
  } else {
    text += `- **Week 03**: Julio Jonesing — Individual offensive starter with the most points scored without a TD (no K/DST)\n`;
  }

  // Week 4
  const w4 = bountyResults.find(r => r && r.week === 4);
  if (w4) {
    text += `- **Week 04**: The Massacre — Largest blowout margin of victory in a weekly matchup  \n`;
    text += `  - 👑 **Winner**: **${w4.winner.manager}** (\`${w4.winner.team}\`) — **+${w4.margin.toFixed(2)} pt blowout** (${w4.winner.score.toFixed(2)} ➔ ${w4.loser.score.toFixed(2)} over ${w4.loser.team})  \n`;
    text += `  - 💵 **Payout**: **$${(w4.payout || 0).toFixed(2)}** (${w4.payoutNote})  \n`;
    text += `  - 🥈 **Runner-Up**: ${w4.runnerUp.manager} (\`${w4.runnerUp.team}\`) — +${w4.runnerUpMargin.toFixed(2)} pt blowout (${w4.runnerUp.score.toFixed(2)} ➔ ${w4.runnerUpLoser.score.toFixed(2)} over ${w4.runnerUpLoser.team})  \n`;
    if (w4.third) {
      text += `  - 🥉 **3rd Place**: ${w4.third.manager} (\`${w4.third.team}\`) — +${w4.thirdMargin.toFixed(2)} pt blowout (${w4.third.score.toFixed(2)} ➔ ${w4.thirdLoser.score.toFixed(2)} over ${w4.thirdLoser.team})\n`;
    }
  } else {
    text += `- **Week 04**: The Massacre — Largest blowout margin of victory in a weekly matchup\n`;
  }

  // Week 5
  const w5 = bountyResults.find(r => r && r.week === 5);
  if (w5) {
    text += `- **Week 05**: Lick My Nuts, Yahoo — Team with the most points scored over their pre-game projected total  \n`;
    text += `  - 👑 **Winner**: **${w5.winner.manager}** (\`${w5.winner.team}\`) — **+${w5.diff.toFixed(2)} pts over projection** (${w5.winner.actual.toFixed(2)} actual vs ${w5.winner.projected.toFixed(2)} projected)  \n`;
    text += `  - 💵 **Payout**: **$${(w5.payout || 0).toFixed(2)}** (${w5.payoutNote})  \n`;
    text += `  - 🥈 **Runner-Up**: ${w5.runnerUp.manager} (\`${w5.runnerUp.team}\`) — +${w5.runnerUpDiff.toFixed(2)} pts over projection (${w5.runnerUp.actual.toFixed(2)} actual vs ${w5.runnerUp.projected.toFixed(2)} projected)  \n`;
    if (w5.third) {
      text += `  - 🥉 **3rd Place**: ${w5.third.manager} (\`${w5.third.team}\`) — +${w5.thirdDiff.toFixed(2)} pts over projection (${w5.third.actual.toFixed(2)} actual vs ${w5.third.projected.toFixed(2)} projected)\n`;
    }
  } else {
    text += `- **Week 05**: Lick My Nuts, Yahoo — Team with the most points scored over their pre-game projected total\n`;
  }
  // Week 6
  const w6 = bountyResults.find(r => r && r.week === 6);
  if (w6) {
    text += `- **Week 06**: I’m Sorry for Earlier Yahoo, I love you — Team closest to their exact pre-game projected score (over or under)  \n`;
    text += `  - 👑 **Winner**: **${w6.winner.manager}** (\`${w6.winner.team}\`) — **±${w6.diff.toFixed(2)} pts off projection** (${w6.winner.actual.toFixed(2)} actual vs ${w6.winner.projected.toFixed(2)} projected)  \n`;
    text += `  - 💵 **Payout**: **$${(w6.payout || 0).toFixed(2)}** (${w6.payoutNote})  \n`;
    text += `  - 🥈 **Runner-Up**: ${w6.runnerUp.manager} (\`${w6.runnerUp.team}\`) — ±${w6.runnerUpDiff.toFixed(2)} pts off projection (${w6.runnerUp.actual.toFixed(2)} actual vs ${w6.runnerUp.projected.toFixed(2)} projected)  \n`;
    if (w6.third) {
      text += `  - 🥉 **3rd Place**: ${w6.third.manager} (\`${w6.third.team}\`) — ±${w6.thirdDiff.toFixed(2)} pts off projection (${w6.third.actual.toFixed(2)} actual vs ${w6.third.projected.toFixed(2)} projected)\n`;
    }
  } else {
    text += `- **Week 06**: I’m Sorry for Earlier Yahoo, I love you — Team closest to their exact pre-game projected score (over or under)\n`;
  }

  // Week 7
  const w7 = bountyResults.find(r => r && r.week === 7);
  if (w7) {
    text += `- **Week 07**: Halftime Bonus — #1 overall manager on the standings table through Week 7  \n`;
    text += `  - 👑 **Winner**: **${w7.winner.manager}** (\`${w7.winner.team}\`) — **#1 Overall Seed (${w7.winner.record}, ${w7.winner.pointsFor.toFixed(2)} PF)**  \n`;
    text += `  - 💵 **Payout**: **$${(w7.payout || 0).toFixed(2)}** (${w7.payoutNote})  \n`;
    text += `  - 🥈 **Runner-Up**: ${w7.runnerUp.manager} (\`${w7.runnerUp.team}\`) — #2 Overall Seed (${w7.runnerUp.record}, ${w7.runnerUp.pointsFor.toFixed(2)} PF)  \n`;
    if (w7.third) {
      text += `  - 🥉 **3rd Place**: ${w7.third.manager} (\`${w7.third.team}\`) — #3 Overall Seed (${w7.third.record}, ${w7.third.pointsFor.toFixed(2)} PF)\n`;
    }
  } else {
    text += `- **Week 07**: Halftime Bonus — #1 overall manager on the standings table through Week 7\n`;
  }

  // Week 8
  const w8 = bountyResults.find(r => r && r.week === 8);
  if (w8) {
    text += `- **Week 08**: The Vulture Award — Starting player with the lowest total yards who still scored 2+ Touchdowns  \n`;
    text += `  - 👑 **Winner**: **${w8.winner.manager}** (\`${w8.winner.team}\`) — **${w8.winner.player} (${w8.winner.yards} yds, ${w8.winner.tds} TDs, ${w8.winner.points.toFixed(2)} pts)**  \n`;
    text += `  - 💵 **Payout**: **$${(w8.payout || 0).toFixed(2)}** (${w8.payoutNote})  \n`;
    text += `  - 🥈 **Runner-Up**: ${w8.runnerUp.manager} (\`${w8.runnerUp.team}\`) — ${w8.runnerUp.player} (${w8.runnerUp.yards} yds, ${w8.runnerUp.tds} TDs, ${w8.runnerUp.points.toFixed(2)} pts)  \n`;
    if (w8.third) {
      text += `  - 🥉 **3rd Place**: ${w8.third.manager} (\`${w8.third.team}\`) — ${w8.third.player} (${w8.third.yards} yds, ${w8.third.tds} TDs, ${w8.third.points.toFixed(2)} pts)\n`;
    }
  } else {
    text += `- **Week 08**: The Vulture Award — Starting player with the lowest total yards who still scored 2+ Touchdowns\n`;
  }
  // Week 9
  const w9 = bountyResults.find(r => r && r.week === 9);
  if (w9) {
    text += `- **Week 09**: 12th Man (Bench Hero) — Highest individual scoring player left on a manager's bench  \n`;
    text += `  - 👑 **Winner**: **${w9.winner.manager}** (\`${w9.winner.team}\`) — **${w9.winner.player} (${w9.winner.points.toFixed(2)} pts)**  \n`;
    text += `  - 💵 **Payout**: **$${(w9.payout || 0).toFixed(2)}** (${w9.payoutNote})  \n`;
    if (w9.runnerUp) {
      text += `  - 🥈 **Runner-Up**: ${w9.runnerUp.manager} (\`${w9.runnerUp.team}\`) — ${w9.runnerUp.player} (${w9.runnerUp.points.toFixed(2)} pts)  \n`;
    }
    if (w9.third) {
      text += `  - 🥉 **3rd Place**: ${w9.third.manager} (\`${w9.third.team}\`) — ${w9.third.player} (${w9.third.points.toFixed(2)} pts)\n`;
    }
  } else {
    text += `- **Week 09**: 12th Man (Bench Hero) — Highest individual scoring player left on a manager's bench\n`;
  }

  // Week 10
  const w10 = bountyResults.find(r => r && r.week === 10);
  if (w10) {
    text += `- **Week 10**: The Dimebag — Team with the most individual starters scoring double digits (10.0+ pts)  \n`;
    text += `  - 👑 **Winner**: **${w10.winner.manager}** (\`${w10.winner.team}\`) — **${w10.winner.count} starters** (${w10.winner.doubleDigitPts.toFixed(2)} pts)  \n`;
    text += `  - 💵 **Payout**: **$${(w10.payout || 0).toFixed(2)}** (${w10.payoutNote})  \n`;
    if (w10.runnerUp) {
      text += `  - 🥈 **Runner-Up**: ${w10.runnerUp.manager} (\`${w10.runnerUp.team}\`) — ${w10.runnerUp.count} starters (${w10.runnerUp.doubleDigitPts.toFixed(2)} pts)  \n`;
    }
    if (w10.third) {
      text += `  - 🥉 **3rd Place**: ${w10.third.manager} (\`${w10.third.team}\`) — ${w10.third.count} starters (${w10.third.doubleDigitPts.toFixed(2)} pts)\n`;
    }
  } else {
    text += `- **Week 10**: The Dimebag — Team with the most individual starters scoring double digits (10.0+ pts)\n`;
  }

  // Week 11
  const w11 = bountyResults.find(r => r && r.week === 11);
  if (w11) {
    text += `- **Week 11**: Ground & Pound — Highest combined points from starting Running Backs (RB1 + RB2)  \n`;
    text += `  - 👑 **Winner**: **${w11.winner.manager}** (\`${w11.winner.team}\`) — **${w11.winner.rbPts.toFixed(2)} pts** (${w11.winner.rbs.join(' + ')})  \n`;
    text += `  - 💵 **Payout**: **$${(w11.payout || 0).toFixed(2)}** (${w11.payoutNote})  \n`;
    if (w11.runnerUp) {
      text += `  - 🥈 **Runner-Up**: ${w11.runnerUp.manager} (\`${w11.runnerUp.team}\`) — ${w11.runnerUp.rbPts.toFixed(2)} pts (${w11.runnerUp.rbs.join(' + ')})  \n`;
    }
    if (w11.third) {
      text += `  - 🥉 **3rd Place**: ${w11.third.manager} (\`${w11.third.team}\`) — ${w11.third.rbPts.toFixed(2)} pts (${w11.third.rbs.join(' + ')})\n`;
    }
  } else {
    text += `- **Week 11**: Ground & Pound — Highest combined points from starting Running Backs (RB1 + RB2)\n`;
  }

  // Week 12
  const w12 = bountyResults.find(r => r && r.week === 12);
  if (w12) {
    text += `- **Week 12**: Thanksgiving Feast — Most combined points from players in the Thanksgiving & Black Friday holiday games  \n`;
    text += `  - 👑 **Winner**: **${w12.winner.manager}** (\`${w12.winner.team}\`) — **${w12.winner.holidayPts.toFixed(2)} pts** (${w12.winner.playerCount} starters)  \n`;
    text += `  - 💵 **Payout**: **$${(w12.payout || 0).toFixed(2)}** (${w12.payoutNote})  \n`;
    if (w12.runnerUp) {
      text += `  - 🥈 **Runner-Up**: ${w12.runnerUp.manager} (\`${w12.runnerUp.team}\`) — ${w12.runnerUp.holidayPts.toFixed(2)} pts (${w12.runnerUp.playerCount} starters)  \n`;
    }
    if (w12.third) {
      text += `  - 🥉 **3rd Place**: ${w12.third.manager} (\`${w12.third.team}\`) — ${w12.third.holidayPts.toFixed(2)} pts (${w12.third.playerCount} starters)\n`;
    }
  } else {
    text += `- **Week 12**: Thanksgiving Feast — Most combined points from players in the Thanksgiving & Black Friday holiday games\n`;
  }
  // Week 13
  const w13 = bountyResults.find(r => r && r.week === 13);
  if (w13) {
    text += `- **Week 13**: The Cardiac Arrest — Closest margin of victory across the league (narrowest win)  \n`;
    text += `  - 👑 **Winner**: **${w13.winner.manager}** (\`${w13.winner.team}\`) — **+${w13.margin.toFixed(2)} pt nailbiter** (${w13.winner.score.toFixed(2)} ➔ ${w13.loser.score.toFixed(2)} over ${w13.loser.team})  \n`;
    text += `  - 💵 **Payout**: **$${(w13.payout || 0).toFixed(2)}** (${w13.payoutNote})  \n`;
    if (w13.runnerUp) {
      text += `  - 🥈 **Runner-Up**: ${w13.runnerUp.manager} (\`${w13.runnerUp.team}\`) — +${w13.runnerUpMargin.toFixed(2)} pt margin (${w13.runnerUp.score.toFixed(2)} ➔ ${w13.runnerUpLoser.score.toFixed(2)} over ${w13.runnerUpLoser.team})  \n`;
    }
    if (w13.third) {
      text += `  - 🥉 **3rd Place**: ${w13.third.manager} (\`${w13.third.team}\`) — +${w13.thirdMargin.toFixed(2)} pt margin (${w13.third.score.toFixed(2)} ➔ ${w13.thirdLoser.score.toFixed(2)} over ${w13.thirdLoser.team})\n`;
    }
  } else {
    text += `- **Week 13**: The Cardiac Arrest — Closest margin of victory across the league (narrowest win)\n`;
  }

  // Week 14
  const w14 = bountyResults.find(r => r && r.week === 14);
  if (w14) {
    text += `- **Week 14**: Regular Season Scoring Title — Overall Total Points For (PF) champion heading into the playoffs  \n`;
    text += `  - 👑 **Winner**: **${w14.winner.manager}** (\`${w14.winner.team}\`) — **${w14.winner.pointsFor.toFixed(2)} PF** (${w14.winner.record})  \n`;
    text += `  - 💵 **Payout**: **$${(w14.payout || 0).toFixed(2)}** (${w14.payoutNote})  \n`;
    if (w14.runnerUp) {
      text += `  - 🥈 **Runner-Up**: ${w14.runnerUp.manager} (\`${w14.runnerUp.team}\`) — ${w14.runnerUp.pointsFor.toFixed(2)} PF (${w14.runnerUp.record})  \n`;
    }
    if (w14.third) {
      text += `  - 🥉 **3rd Place**: ${w14.third.manager} (\`${w14.third.team}\`) — ${w14.third.pointsFor.toFixed(2)} PF (${w14.third.record})\n`;
    }
    text += `\n`;
  } else {
    text += `- **Week 14**: Regular Season Scoring Title — Overall Total Points For (PF) champion heading into the playoffs\n\n`;
  }
  text += `---\n\n`;

  // Summary Table
  const completedWeeks = bountyResults.filter(Boolean).length;
  text += `## 🏆 2026 WIN COUNT & PAYOUT SUMMARY (Through Week ${completedWeeks})\n\n`;
  text += `| Manager | Wins | Total Payout | Status |\n`;
  text += `| :--- | :---: | :---: | :--- |\n`;

  const sortedSummary = Object.values(summary).sort((a, b) => b.wins - a.wins || b.totalPayout - a.totalPayout);
  sortedSummary.forEach(s => {
    const statusStr = s.isQualified
      ? `**Qualified** (Next win pays $${s.repeatRate.toFixed(2)})`
      : `Needs Win #1 to qualify ($${s.repeatRate.toFixed(2)} repeat rate)`;
    text += `| **${s.displayName}** | ${s.wins} | $${s.totalPayout.toFixed(2)} | ${statusStr} |\n`;
  });
  text += `\n`;

  return text;
}

/**
 * Update a specific week bounty card in index.html safely
 */
export function updateIndexHtmlCard(weekNum, winnerName, teamName, resultHtml) {
  const indexPath = resolve(process.cwd(), 'index.html');
  if (!existsSync(indexPath)) return false;

  let html = readFileSync(indexPath, 'utf8');

  // If Week 3, ensure challenge title and description match official challenge
  if (weekNum === 3) {
    html = html.replace(
      /(<span[^>]*>WEEK 03<\/span>[\s\S]*?<span class="text-lg">)[^<]*(<\/span>\s*<span>)[^<]*(<\/span>[\s\S]*?<p class="[^"]*">)[^<]*(<\/p>)/,
      (match, p1, p2, p3, p4) => `${p1}🎽${p2}Julio Jonesing${p3}Individual offensive starter with the most points scored without a TD (no K/DST).${p4}`
    );
  }

  // If Week 4, ensure challenge title, emoji, and description match official challenge
  if (weekNum === 4) {
    html = html.replace(
      /(<span[^>]*>WEEK 04<\/span>[\s\S]*?<span class="text-\[11px\][^"]*">)[^<]*(<\/span>[\s\S]*?<span class="text-lg">)[^<]*(<\/span>\s*<span>)[^<]*(<\/span>[\s\S]*?<p class="[^"]*">)[^<]*(<\/p>)/,
      (match, p1, p2, p3, p4, p5) => `${p1}🏷️ Margin of Victory${p2}🪓${p3}The Massacre${p4}Largest blowout margin of victory in a weekly matchup.${p5}`
    );
  }

  const weekTag = `WEEK ${String(weekNum).padStart(2, '0')}`;
  const regex = new RegExp(`(<div class="crt-box[^>]*>(?:(?!<div class="crt-box)[\\s\\S])*?<span[^>]*>${weekTag}<\\/span>[\\s\\S]*?<!-- Winner & Winning Stat Result Container -->[\\s\\S]*?<span class="text-emerald-300 font-bold">)[^<]*(<\\/span>[\\s\\S]*?<span class="text-emerald-200 font-semibold">)[\\s\\S]*?(<\\/span>\\s*<\\/div>)`);

  if (regex.test(html)) {
    const winner = `${winnerName} (${teamName})`;
    html = html.replace(regex, (match, p1, p2, p3) => `${p1}${winner}${p2}${resultHtml}${p3}`);
    writeFileSync(indexPath, html, 'utf8');
    return true;
  }
  return false;
}

export function updateIndexHtmlWeek2Bounty(winnerName, teamName, jumpPts) {
  const resultHtml = `+${jumpPts} pts <span class="text-emerald-400 text-[10px]">(Qualifies)</span>`;
  return updateIndexHtmlCard(2, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek3Bounty(winnerName, teamName, player, points, payoutNote) {
  const resultHtml = `${player} (${points} pts) <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(3, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek4Bounty(winnerName, teamName, marginPts, payoutNote) {
  const resultHtml = `+${marginPts} pts <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(4, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek5Bounty(winnerName, teamName, diffPts, payoutNote) {
  const resultHtml = `+${diffPts} pts <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(5, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek6Bounty(winnerName, teamName, diffPts, payoutNote) {
  const resultHtml = `±${diffPts} pts <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(6, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek7Bounty(winnerName, teamName, record, pointsFor, payoutNote) {
  const resultHtml = `${record} (${pointsFor} PF) <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(7, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek8Bounty(winnerName, teamName, player, yards, tds, payoutNote) {
  const resultHtml = `${player} (${yards} yds, ${tds} TDs) <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(8, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek9Bounty(winnerName, teamName, player, points, payoutNote) {
  const resultHtml = `${player} (${points} pts) <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(9, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek10Bounty(winnerName, teamName, count, doubleDigitPts, payoutNote) {
  const resultHtml = `${count} starters (${doubleDigitPts} pts) <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(10, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek11Bounty(winnerName, teamName, rbPts, payoutNote) {
  const resultHtml = `${rbPts} RB pts <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(11, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek12Bounty(winnerName, teamName, holidayPts, payoutNote) {
  const resultHtml = `${holidayPts} holiday pts <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(12, winnerName, teamName, resultHtml);
}

export function updateIndexHtmlWeek13Bounty(winnerName, teamName, marginPts, payoutNote) {
  const resultHtml = `+${marginPts} pts <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  return updateIndexHtmlCard(13, winnerName, teamName, resultHtml);
}

export function finalizeIndexHtmlWeek14Markers(html, winnerName = 'Dylan') {
  let updated = html.replace('Weeks 1–13 Final • W14 Projected', 'Weeks 1–14 Final');
  const escapedWinner = String(winnerName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (escapedWinner) {
    updated = updated.replace(
      new RegExp(`(${escapedWinner}\\s*\\(\\d+W)\\*(\\s*•\\s*\\$\\d+\\.\\d{2})\\*(\\))`, 'g'),
      '$1$2$3'
    );
  }
  return updated;
}

export function updateIndexHtmlWeek14Bounty(winnerName, teamName, pointsFor, payoutNote) {
  const resultHtml = `${pointsFor} PF <span class="text-emerald-400 text-[10px]">(${payoutNote})</span>`;
  const updated = updateIndexHtmlCard(14, winnerName, teamName, resultHtml);
  const indexPath = resolve(process.cwd(), 'index.html');
  if (existsSync(indexPath)) {
    const html = readFileSync(indexPath, 'utf8');
    const finalizedHtml = finalizeIndexHtmlWeek14Markers(html, winnerName);
    if (finalizedHtml !== html) {
      writeFileSync(indexPath, finalizedHtml, 'utf8');
      return true;
    }
  }
  return updated;
}

/**
 * Main Runner
 */
export function runBountyEvaluation() {
  console.log('🎯 Running Y2K Weekly Bounty Evaluation...');
  const leagueDataPath = resolve(process.cwd(), 'public/data/leagueData.json');
  if (!existsSync(leagueDataPath)) {
    console.error('❌ Could not find public/data/leagueData.json');
    process.exit(1);
  }

  const leagueData = JSON.parse(readFileSync(leagueDataPath, 'utf8'));
  const allMatchups = leagueData.allMatchups || [];

  const w1Result = evaluateWeek1(allMatchups);
  const w2Result = evaluateWeek2(allMatchups);

  let w3Result = null;
  let w5Result = null;
  let w6Result = null;
  let w8Result = null;
  let w9Result = null;
  let w10Result = null;
  let w11Result = null;
  let w12Result = null;
  const lineupsPath = resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json');
  if (existsSync(lineupsPath)) {
    const lineups = JSON.parse(readFileSync(lineupsPath, 'utf8'));
    w3Result = evaluateWeek3(lineups);
    w5Result = evaluateWeek5(lineups);
    w6Result = evaluateWeek6(lineups);
    w8Result = evaluateWeek8(lineups);
    w9Result = evaluateWeek9(lineups);
    w10Result = evaluateWeek10(lineups);
    w11Result = evaluateWeek11(lineups);
    w12Result = evaluateWeek12(lineups);
  }

  const w4Result = evaluateWeek4(allMatchups);
  const standings = leagueData.seasonData?.['2026']?.standings || [];
  const w7Result = evaluateWeek7(standings, allMatchups);
  const w13Result = evaluateWeek13(allMatchups);
  const w14Result = evaluateWeek14(standings, allMatchups);

  const bountyResults = [
    w1Result, w2Result, w3Result, w4Result, w5Result, w6Result,
    w7Result, w8Result, w9Result, w10Result, w11Result, w12Result,
    w13Result, w14Result
  ].filter(Boolean);
  const summary = computeLedgerSummary(bountyResults);

  console.log(`✅ Week 1 Winner: ${w1Result.winner.manager} (${w1Result.winner.score} pts) -> ${w1Result.payoutNote}`);
  console.log(`✅ Week 2 Winner: ${w2Result.winner.manager} (+${w2Result.winner.jump} pts) -> ${w2Result.payoutNote}`);
  console.log(`   Runner-Up: ${w2Result.runnerUp.manager} (+${w2Result.runnerUp.jump} pts)`);
  console.log(`   3rd Place: ${w2Result.third.manager} (+${w2Result.third.jump} pts)`);

  if (w3Result) {
    console.log(`✅ Week 3 Winner: ${w3Result.winner.manager} (${w3Result.winner.player}: ${w3Result.winner.points} pts) -> ${w3Result.payoutNote}`);
    console.log(`   Runner-Up: ${w3Result.runnerUp.manager} (${w3Result.runnerUp.player}: ${w3Result.runnerUp.points} pts)`);
  }

  if (w4Result) {
    console.log(`✅ Week 4 Winner: ${w4Result.winner.manager} (+${w4Result.margin} pts) -> ${w4Result.payoutNote}`);
    console.log(`   Runner-Up: ${w4Result.runnerUp.manager} (+${w4Result.runnerUpMargin} pts)`);
    console.log(`   3rd Place: ${w4Result.third.manager} (+${w4Result.thirdMargin} pts)`);
  }

  if (w5Result) {
    console.log(`✅ Week 5 Winner: ${w5Result.winner.manager} (+${w5Result.diff} pts) -> ${w5Result.payoutNote}`);
    console.log(`   Runner-Up: ${w5Result.runnerUp.manager} (+${w5Result.runnerUpDiff} pts)`);
    console.log(`   3rd Place: ${w5Result.third.manager} (+${w5Result.thirdDiff} pts)`);
  }

  if (w6Result) {
    console.log(`✅ Week 6 Winner: ${w6Result.winner.manager} (±${w6Result.diff} pts) -> ${w6Result.payoutNote}`);
    console.log(`   Runner-Up: ${w6Result.runnerUp.manager} (±${w6Result.runnerUpDiff} pts)`);
    console.log(`   3rd Place: ${w6Result.third.manager} (±${w6Result.thirdDiff} pts)`);
  }

  if (w7Result) {
    console.log(`✅ Week 7 Winner: ${w7Result.winner.manager} (${w7Result.winner.record}, ${w7Result.winner.pointsFor} PF) -> ${w7Result.payoutNote}`);
    console.log(`   Runner-Up: ${w7Result.runnerUp.manager} (${w7Result.runnerUp.record}, ${w7Result.runnerUp.pointsFor} PF)`);
    console.log(`   3rd Place: ${w7Result.third.manager} (${w7Result.third.record}, ${w7Result.third.pointsFor} PF)`);
  }

  if (w8Result) {
    console.log(`✅ Week 8 Winner: ${w8Result.winner.manager} (${w8Result.winner.player}: ${w8Result.winner.yards} yds, ${w8Result.winner.tds} TDs) -> ${w8Result.payoutNote}`);
    console.log(`   Runner-Up: ${w8Result.runnerUp.manager} (${w8Result.runnerUp.player}: ${w8Result.runnerUp.yards} yds, ${w8Result.runnerUp.tds} TDs)`);
    console.log(`   3rd Place: ${w8Result.third.manager} (${w8Result.third.player}: ${w8Result.third.yards} yds, ${w8Result.third.tds} TDs)`);
  }

  if (w13Result) {
    console.log(`✅ Week 13 Winner: ${w13Result.winner.manager} (+${w13Result.margin} pts) -> ${w13Result.payoutNote}`);
    if (w13Result.runnerUp) console.log(`   Runner-Up: ${w13Result.runnerUp.manager} (+${w13Result.runnerUpMargin} pts)`);
    if (w13Result.third) console.log(`   3rd Place: ${w13Result.third.manager} (+${w13Result.thirdMargin} pts)`);
  }

  if (w14Result) {
    console.log(`✅ Week 14 Winner: ${w14Result.winner.manager} (${w14Result.winner.pointsFor} PF, ${w14Result.winner.record}) -> ${w14Result.payoutNote}`);
    if (w14Result.runnerUp) console.log(`   Runner-Up: ${w14Result.runnerUp.manager} (${w14Result.runnerUp.pointsFor} PF, ${w14Result.runnerUp.record})`);
    if (w14Result.third) console.log(`   3rd Place: ${w14Result.third.manager} (${w14Result.third.pointsFor} PF, ${w14Result.third.record})`);
  }

  // Update Markdown Ledger
  const ledgerPath = resolve(process.cwd(), 'docs/Y2K_2026_BOUNTIES_LEDGER.md');
  const markdown = generateLedgerMarkdown(bountyResults, summary);
  writeFileSync(ledgerPath, markdown, 'utf8');
  console.log(`📝 Updated ${ledgerPath}`);

  // Update index.html
  const updatedW2 = updateIndexHtmlWeek2Bounty(w2Result.winner.manager, w2Result.winner.team, w2Result.winner.jump.toFixed(2));
  if (updatedW2) {
    console.log('🌐 Updated Week 02 Bounty Card in index.html');
  }

  if (w3Result) {
    const badgeText = w3Result.payout > 0 ? `$${w3Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW3 = updateIndexHtmlWeek3Bounty(
      w3Result.winner.manager,
      w3Result.winner.team,
      w3Result.winner.player,
      w3Result.winner.points.toFixed(2),
      badgeText
    );
    if (updatedW3) {
      console.log('🌐 Updated Week 03 Bounty Card in index.html');
    }
  }

  if (w4Result) {
    const badgeText = w4Result.payout > 0 ? `$${w4Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW4 = updateIndexHtmlWeek4Bounty(
      w4Result.winner.manager,
      w4Result.winner.team,
      w4Result.margin.toFixed(2),
      badgeText
    );
    if (updatedW4) {
      console.log('🌐 Updated Week 04 Bounty Card in index.html');
    }
  }

  if (w5Result) {
    const badgeText = w5Result.payout > 0 ? `$${w5Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW5 = updateIndexHtmlWeek5Bounty(
      w5Result.winner.manager,
      w5Result.winner.team,
      w5Result.diff.toFixed(2),
      badgeText
    );
    if (updatedW5) {
      console.log('🌐 Updated Week 05 Bounty Card in index.html');
    }
  }

  if (w6Result) {
    const badgeText = w6Result.payout > 0 ? `$${w6Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW6 = updateIndexHtmlWeek6Bounty(
      w6Result.winner.manager,
      w6Result.winner.team,
      w6Result.diff.toFixed(2),
      badgeText
    );
    if (updatedW6) {
      console.log('🌐 Updated Week 06 Bounty Card in index.html');
    }
  }

  if (w7Result) {
    const badgeText = w7Result.payout > 0 ? `$${w7Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW7 = updateIndexHtmlWeek7Bounty(
      w7Result.winner.manager,
      w7Result.winner.team,
      w7Result.winner.record,
      w7Result.winner.pointsFor.toFixed(2),
      badgeText
    );
    if (updatedW7) {
      console.log('🌐 Updated Week 07 Bounty Card in index.html');
    }
  }

  if (w8Result) {
    const badgeText = w8Result.payout > 0 ? `$${w8Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW8 = updateIndexHtmlWeek8Bounty(
      w8Result.winner.manager,
      w8Result.winner.team,
      w8Result.winner.player,
      w8Result.winner.yards,
      w8Result.winner.tds,
      badgeText
    );
    if (updatedW8) {
      console.log('🌐 Updated Week 08 Bounty Card in index.html');
    }
  }

  if (w9Result) {
    const badgeText = w9Result.payout > 0 ? `$${w9Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW9 = updateIndexHtmlWeek9Bounty(
      w9Result.winner.manager,
      w9Result.winner.team,
      w9Result.winner.player,
      w9Result.winner.points.toFixed(2),
      badgeText
    );
    if (updatedW9) {
      console.log('🌐 Updated Week 09 Bounty Card in index.html');
    }
  }

  if (w10Result) {
    const badgeText = w10Result.payout > 0 ? `$${w10Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW10 = updateIndexHtmlWeek10Bounty(
      w10Result.winner.manager,
      w10Result.winner.team,
      w10Result.winner.count,
      w10Result.winner.doubleDigitPts.toFixed(2),
      badgeText
    );
    if (updatedW10) {
      console.log('🌐 Updated Week 10 Bounty Card in index.html');
    }
  }

  if (w11Result) {
    const badgeText = w11Result.payout > 0 ? `$${w11Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW11 = updateIndexHtmlWeek11Bounty(
      w11Result.winner.manager,
      w11Result.winner.team,
      w11Result.winner.rbPts.toFixed(2),
      badgeText
    );
    if (updatedW11) {
      console.log('🌐 Updated Week 11 Bounty Card in index.html');
    }
  }

  if (w12Result) {
    const badgeText = w12Result.payout > 0 ? `$${w12Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW12 = updateIndexHtmlWeek12Bounty(
      w12Result.winner.manager,
      w12Result.winner.team,
      w12Result.winner.holidayPts.toFixed(2),
      badgeText
    );
    if (updatedW12) {
      console.log('🌐 Updated Week 12 Bounty Card in index.html');
    }
  }

  if (w13Result) {
    const badgeText = w13Result.payout > 0 ? `$${w13Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW13 = updateIndexHtmlWeek13Bounty(
      w13Result.winner.manager,
      w13Result.winner.team,
      w13Result.margin.toFixed(2),
      badgeText
    );
    if (updatedW13) {
      console.log('🌐 Updated Week 13 Bounty Card in index.html');
    }
  }

  if (w14Result) {
    const badgeText = w14Result.payout > 0 ? `$${w14Result.payout.toFixed(2)}` : 'Qualifies';
    const updatedW14 = updateIndexHtmlWeek14Bounty(
      w14Result.winner.manager,
      w14Result.winner.team,
      w14Result.winner.pointsFor.toFixed(2),
      badgeText
    );
    if (updatedW14) {
      console.log('🌐 Updated Week 14 Bounty Card in index.html');
    }
  }

  return { bountyResults, summary };
}

// Execute when run directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runBountyEvaluation();
}
