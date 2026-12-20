#!/usr/bin/env node

/**
 * Automated ESPN Weekly Box Score & Standings Ingestion Script
 *
 * Runs via CLI or GitHub Actions to pull latest weekly scores,
 * recompute standings, all-play, luck indices, and badges.
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { syncH2HDataAndStreaks } from '../src/analytics/h2h.js';
import { classifyPridePlayoffMatchups } from '../src/analytics/playoffs.js';


// Load .env if present
function loadEnv() {
  const envPath = resolve(process.cwd(), '.env');
  if (existsSync(envPath)) {
    const content = readFileSync(envPath, 'utf8');
    content.split('\n').forEach(line => {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const [k, ...v] = trimmed.split('=');
        if (k && v.length > 0) {
          const val = v.join('=').trim().replace(/^["']|["']$/g, '');
          if (!process.env[k.trim()]) {
            process.env[k.trim()] = val;
          }
        }
      }
    });
  }
}

loadEnv();

const CANONICAL_OWNER_MAP = {
  'Trace Bakulich': 'Trace Bakulich',
  'Michael Anderson': 'Michael Anderson',
  'Nathan Wells': 'Nathan Wells',
  'Andrew Wilson': 'Andrew Wilson',
  'tyler hicks': 'Tyler Hicks',
  'Tyler Hicks': 'Tyler Hicks',
  'Dylan Soth': 'Dylan Soth',
  "Aidan O'Sullivan": "Aidan O'Sullivan",
  'Austin Geller': 'Austin Geller',
  'Phillip Busick': 'Phillip Busick',
  'sean belcher': 'Sean Belcher',
  'Sean Belcher': 'Sean Belcher',
  'Brendan Sanders': 'Brendan Sanders',
  'Brodie Pirtle': 'Brodie Pirtle'
};

export const ESPN_2026_TEAM_ID_OWNER_MAP = {
  1: 'Sean Belcher',
  2: 'Austin Geller',
  3: 'Andrew Wilson',
  4: 'Dylan Soth',
  5: 'Michael Anderson',
  6: 'Trace Bakulich',
  8: "Aidan O'Sullivan",
  9: 'Nathan Wells',
  10: 'Brendan Sanders',
  11: 'Phillip Busick',
  12: 'Tyler Hicks',
  13: 'Brodie Pirtle'
};

async function updateEspnScores() {
  const leagueId = process.env.ESPN_LEAGUE_ID || '1629523';
  const s2 = process.env.ESPN_S2;
  const swid = process.env.ESPN_SWID;
  const seasonYear = parseInt(process.env.ESPN_SEASON || '2026', 10);

  const headers = {
    'Accept': 'application/json'
  };

  if (s2 && swid) {
    headers['Cookie'] = `espn_s2=${s2}; SWID=${swid};`;
  } else {
    console.log('ℹ️ ESPN credentials (S2/SWID) not provided; attempting public read access...');
  }

  console.log(`📡 Querying ESPN API for Season ${seasonYear} scores (League: ${leagueId})...`);
  const url = `https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/${seasonYear}/segments/0/leagues/${leagueId}?view=mSettings&view=mTeam&view=mMatchupScore&view=mStandings`;
  const res = await fetch(url, { headers });

  if (res.status !== 200) {
    console.error(`❌ ESPN API responded with HTTP ${res.status} ${res.statusText}`);
    process.exit(1);
  }

  const data = await res.json();
  const currentWeek = data.status?.currentMatchupPeriod || 1;
  console.log(`✅ Retrieved league data. Current Matchup Period: Week ${currentWeek}`);

  // Load existing prideGuysData.json
  const dataPath = resolve(process.cwd(), 'public/data/prideGuysData.json');
  const prideData = JSON.parse(readFileSync(dataPath, 'utf8'));

  // Build Member & Team Maps
  const memberMap = {};
  data.members?.forEach(m => {
    const rawName = `${m.firstName} ${m.lastName}`.trim();
    memberMap[m.id] = CANONICAL_OWNER_MAP[rawName] || rawName;
  });

  const teamMap = {};
  data.teams?.forEach(t => {
    const ownerId = t.owners ? t.owners[0] : null;
    const ownerName = memberMap[ownerId] || ESPN_2026_TEAM_ID_OWNER_MAP[t.id] || t.primaryOwner || 'Unknown';
    const teamName = t.name || (t.location ? `${t.location} ${t.nickname}` : `Team ${t.id}`);
    teamMap[t.id] = {
      teamId: t.id,
      teamName: teamName,
      ownerName: ownerName
    };
  });

  // Check completed matchups (Regular Season Weeks 1–14 + Playoffs/Consolation Weeks 15–17)
  const regularSeasonWeeks = data.settings?.scheduleSettings?.matchupPeriodCount || 14;
  const lastPlayoffWeek = regularSeasonWeeks + 3;
  const rawSchedule = data.schedule || [];
  let completedGameCount = 0;
  const updatedSchedule = [];
  const rawPlayoffGames = [];
  const weeklyScoresMap = {}; // { week: [ { owner, team, score, oppOwner, oppScore, won } ] }

  rawSchedule.forEach(m => {
    const week = m.matchupPeriodId;
    if (week && week <= regularSeasonWeeks) {
      const homeInfo = teamMap[m.home?.teamId] || { teamName: 'TBD', ownerName: 'TBD' };
      const awayInfo = teamMap[m.away?.teamId] || { teamName: 'TBD', ownerName: 'TBD' };
      const hScore = m.home?.totalPoints || 0.0;
      const aScore = m.away?.totalPoints || 0.0;

      const isCompleted = (hScore > 0 || aScore > 0) && (m.winner !== 'UNDECIDED' || week < currentWeek);
      if (isCompleted) {
        completedGameCount++;
        let winner = 'Tie';
        if (hScore > aScore) winner = homeInfo.ownerName;
        else if (aScore > hScore) winner = awayInfo.ownerName;

        const margin = Math.abs(hScore - aScore);

        updatedSchedule.push({
          week: week,
          weekNumber: week,
          seasonYear: seasonYear,
          year: seasonYear,
          matchupId: m.id,
          homeTeam: homeInfo.teamName,
          homeOwner: homeInfo.ownerName,
          homeScore: hScore,
          awayTeam: awayInfo.teamName,
          awayOwner: awayInfo.ownerName,
          awayScore: aScore,
          winner: winner,
          margin: parseFloat(margin.toFixed(2)),
          isPlayoff: false
        });

        if (!weeklyScoresMap[week]) weeklyScoresMap[week] = [];
        weeklyScoresMap[week].push(
          { owner: homeInfo.ownerName, team: homeInfo.teamName, score: hScore, oppOwner: awayInfo.ownerName, oppScore: aScore, won: hScore > aScore },
          { owner: awayInfo.ownerName, team: awayInfo.teamName, score: aScore, oppOwner: homeInfo.ownerName, oppScore: hScore, won: aScore > hScore }
        );
      } else {
        updatedSchedule.push({
          week: week,
          weekNumber: week,
          seasonYear: seasonYear,
          year: seasonYear,
          matchupId: m.id,
          homeTeam: homeInfo.teamName,
          homeOwner: homeInfo.ownerName,
          homeScore: 0.0,
          awayTeam: awayInfo.teamName,
          awayOwner: awayInfo.ownerName,
          awayScore: 0.0,
          winner: 'TBD',
          margin: 0.0,
          isPlayoff: false
        });
      }
    } else if (week && week > regularSeasonWeeks && week <= lastPlayoffWeek && m.home && m.away) {
      const homeInfo = teamMap[m.home?.teamId] || { teamName: 'TBD', ownerName: 'TBD' };
      const awayInfo = teamMap[m.away?.teamId] || { teamName: 'TBD', ownerName: 'TBD' };
      const hScore = m.home?.totalPoints || 0.0;
      const aScore = m.away?.totalPoints || 0.0;
      const isCompleted = (hScore > 0 || aScore > 0) && (m.winner !== 'UNDECIDED' || week < currentWeek);
      if (homeInfo.ownerName !== 'TBD' && awayInfo.ownerName !== 'TBD') {
        rawPlayoffGames.push({
          week,
          weekNumber: week,
          seasonYear,
          year: seasonYear,
          matchupId: m.id,
          homeTeam: homeInfo.teamName,
          homeOwner: homeInfo.ownerName,
          homeScore: isCompleted ? hScore : 0.0,
          awayTeam: awayInfo.teamName,
          awayOwner: awayInfo.ownerName,
          awayScore: isCompleted ? aScore : 0.0,
          winner: isCompleted ? undefined : 'TBD',
          playoffTierType: m.playoffTierType || ''
        });
      }
    }
  });

  if (completedGameCount === 0) {
    console.log('ℹ️ Pre-season / Week 0: No games completed yet. Standings cleanly default to 0-0.');
    if (!prideData.seasonData[seasonYear.toString()]) {
      console.log('Generating initial season template...');
    }
    // Update schedule and team names
    if (prideData.seasonData[seasonYear.toString()]) {
      prideData.seasonData[seasonYear.toString()].schedule = updatedSchedule;
      if (!prideData.seasonData[seasonYear.toString()].preSeasonStandings && prideData.seasonData[seasonYear.toString()].standings) {
        prideData.seasonData[seasonYear.toString()].preSeasonStandings = prideData.seasonData[seasonYear.toString()].standings.map(s => ({
          rank: s.rank,
          ownerName: s.ownerName,
          teamName: s.teamName
        }));
      }
    }
  } else {
    console.log(`📊 Processing ${completedGameCount} completed games across ${Object.keys(weeklyScoresMap).length} weeks...`);

    // Compute seasonal standings & advanced analytics
    const managerStats = {};
    data.teams.forEach(t => {
      const tInfo = teamMap[t.id];
      managerStats[tInfo.ownerName] = {
        ownerName: tInfo.ownerName,
        teamName: tInfo.teamName,
        wins: 0,
        losses: 0,
        ties: 0,
        pointsFor: 0.0,
        pointsAgainst: 0.0,
        form: [],
        expWins: 0,
        expLosses: 0,
        ovrWins: 0,
        ovrLosses: 0,
        weeklyWins: 0,
        wwDetails: [],
        luckiestWins: 0,
        lwDetails: [],
        heartbreaks: 0,
        hbDetails: [],
        toughestLosses: 0,
        tlDetails: []
      };
    });

    const completedWeeks = Object.keys(weeklyScoresMap).map(Number).sort((a, b) => a - b);
    completedWeeks.forEach(wk => {
      const weekEntries = weeklyScoresMap[wk];
      const maxScore = Math.max(...weekEntries.map(e => e.score));
      const topScorers = weekEntries.filter(e => e.score === maxScore && e.score > 0);
      topScorers.forEach(ts => {
        if (managerStats[ts.owner]) {
          managerStats[ts.owner].weeklyWins += 1;
          managerStats[ts.owner].wwDetails.push({
            year: seasonYear,
            week: wk,
            score: ts.score,
            teamName: ts.team
          });
        }
      });

      weekEntries.forEach(entry => {
        const stat = managerStats[entry.owner];
        if (!stat) return;

        stat.pointsFor += entry.score;
        stat.pointsAgainst += entry.oppScore;

        if (entry.score > entry.oppScore) {
          stat.wins += 1;
          stat.form.push('W');
        } else if (entry.score < entry.oppScore) {
          stat.losses += 1;
          stat.form.push('L');
        } else {
          stat.ties += 1;
          stat.form.push('T');
        }

        // All-Play (OVR Record) against all opponents in the league that week
        weekEntries.forEach(opp => {
          if (opp.owner !== entry.owner) {
            if (entry.score > opp.score) stat.ovrWins += 1;
            else if (entry.score < opp.score) stat.ovrLosses += 1;
          }
        });
      });

      const winners = weekEntries.filter(e => e.won);
      const losers = weekEntries.filter(e => !e.won && e.score < e.oppScore);

      // Luckiest Win: Lowest score among winning teams of the week
      if (winners.length > 0) {
        const minWinScore = Math.min(...winners.map(w => w.score));
        const lowestWinners = winners.filter(w => w.score === minWinScore);
        lowestWinners.forEach(lw => {
          const stat = managerStats[lw.owner];
          if (stat) {
            stat.luckiestWins += 1;
            stat.lwDetails.push({
              owner: lw.owner,
              team: lw.team,
              score: lw.score,
              oppOwner: lw.oppOwner,
              oppScore: lw.oppScore,
              margin: parseFloat(Math.abs(lw.score - lw.oppScore).toFixed(2)),
              year: seasonYear,
              week: wk
            });
          }
        });
      }

      // Heartbreak: Smallest margin of defeat among losing teams of the week (closest loss)
      if (losers.length > 0) {
        const minMargin = Math.min(...losers.map(l => Math.abs(l.oppScore - l.score)));
        const heartbreakLosers = losers.filter(l => Math.abs(Math.abs(l.oppScore - l.score) - minMargin) < 0.001);
        heartbreakLosers.forEach(hb => {
          const stat = managerStats[hb.owner];
          if (stat) {
            stat.heartbreaks += 1;
            stat.hbDetails.push({
              owner: hb.owner,
              team: hb.team,
              score: hb.score,
              oppOwner: hb.oppOwner,
              oppScore: hb.oppScore,
              margin: parseFloat(Math.abs(hb.oppScore - hb.score).toFixed(2)),
              year: seasonYear,
              week: wk
            });
          }
        });
      }

      // Toughest Loss: Highest score among losing teams of the week (best losing score)
      if (losers.length > 0) {
        const maxLossScore = Math.max(...losers.map(l => l.score));
        const toughestLosers = losers.filter(l => l.score === maxLossScore);
        toughestLosers.forEach(tl => {
          const stat = managerStats[tl.owner];
          if (stat) {
            stat.toughestLosses += 1;
            stat.tlDetails.push({
              owner: tl.owner,
              team: tl.team,
              score: tl.score,
              oppOwner: tl.oppOwner,
              oppScore: tl.oppScore,
              margin: parseFloat(Math.abs(tl.oppScore - tl.score).toFixed(2)),
              year: seasonYear,
              week: wk
            });
          }
        });
      }
    });

    // Compute seasonal single-game and margin records
    let highestScore = { owner: '-', team: '-', score: 0.0, week: 0 };
    let lowestScore = { owner: '-', team: '-', score: 9999.0, week: 0 };
    let closestMargin = { winner: '-', loser: '-', margin: 9999.0, scoreStr: '-', week: 0 };
    let biggestBlowout = { winner: '-', loser: '-', margin: 0.0, scoreStr: '-', week: 0 };

    completedWeeks.forEach(wk => {
      const weekEntries = weeklyScoresMap[wk] || [];
      weekEntries.forEach(entry => {
        if (entry.score > highestScore.score) {
          highestScore = { owner: entry.owner, team: entry.team, score: entry.score, week: wk };
        }
        if (entry.score > 0 && entry.score < lowestScore.score) {
          lowestScore = { owner: entry.owner, team: entry.team, score: entry.score, week: wk };
        }
      });

      const wkMatchups = updatedSchedule.filter(m => (m.weekNumber || m.week) === wk && (m.homeScore > 0 || m.awayScore > 0));
      wkMatchups.forEach(m => {
        const winOwner = m.homeScore > m.awayScore ? m.homeOwner : m.awayOwner;
        const loseOwner = m.homeScore > m.awayScore ? m.awayOwner : m.homeOwner;
        const winScore = Math.max(m.homeScore, m.awayScore);
        const loseScore = Math.min(m.homeScore, m.awayScore);
        const mMargin = parseFloat(Math.abs(winScore - loseScore).toFixed(2));

        if (mMargin < closestMargin.margin) {
          closestMargin = {
            winner: winOwner,
            loser: loseOwner,
            margin: mMargin,
            scoreStr: `${winScore.toFixed(2)} - ${loseScore.toFixed(2)}`,
            week: wk
          };
        }
        if (mMargin > biggestBlowout.margin) {
          biggestBlowout = {
            winner: winOwner,
            loser: loseOwner,
            margin: mMargin,
            scoreStr: `${winScore.toFixed(2)} - ${loseScore.toFixed(2)}`,
            week: wk
          };
        }
      });
    });

    // Compute Win Pct, Exp Record, and Standings Ranking
    const standingsList = Object.values(managerStats).map(st => {
      const totalGames = st.wins + st.losses + st.ties;
      const winPct = totalGames > 0 ? Math.round((st.wins / totalGames) * 1000) / 10 : 0.0;
      const ovrTotal = st.ovrWins + st.ovrLosses;
      const ovrWinPct = ovrTotal > 0 ? Math.round((st.ovrWins / ovrTotal) * 1000) / 10 : 0.0;

      // Expected Wins based on All-Play ratio
      const expWins = ovrTotal > 0 ? Math.round((st.ovrWins / (ovrTotal / totalGames))) : 0;
      const expLosses = totalGames - expWins;
      const luckVal = st.wins - expWins;

      return {
        ...st,
        winPct,
        pointsFor: parseFloat(st.pointsFor.toFixed(2)),
        pointsAgainst: parseFloat(st.pointsAgainst.toFixed(2)),
        expWins,
        expLosses,
        expRecord: `${expWins}-${expLosses}`,
        luck: luckVal,
        ovrWinPct,
        ovrRecord: `${st.ovrWins}-${st.ovrLosses}`,
        form: st.form.slice(-5)
      };
    });

    // Sort by wins -> pointsFor
    standingsList.sort((a, b) => b.wins !== a.wins ? b.wins - a.wins : b.pointsFor - a.pointsFor);
    standingsList.forEach((st, idx) => st.rank = idx + 1);

    // Preserve existing managerial metrics (coachingEfficiency, optimalPF, dOhs)
    const existingStandingsMap = {};
    (prideData.seasonData[seasonYear.toString()]?.standings || []).forEach(st => {
      existingStandingsMap[st.ownerName] = st;
    });

    standingsList.forEach(st => {
      const prev = existingStandingsMap[st.ownerName];
      if (prev) {
        if (prev.coachingEfficiency !== undefined) st.coachingEfficiency = prev.coachingEfficiency;
        if (prev.optimalPF !== undefined) st.optimalPF = prev.optimalPF;
        if (prev.optimalPointsFor !== undefined) st.optimalPointsFor = prev.optimalPointsFor;
        if (prev.dOhs !== undefined) st.dOhs = prev.dOhs;
        if (prev.dOhCount !== undefined) st.dOhCount = prev.dOhCount;
        if (prev.dOhDetails !== undefined) st.dOhDetails = prev.dOhDetails;
      }
    });

    prideData.seasonData[seasonYear.toString()].standings = standingsList;
    prideData.seasonData[seasonYear.toString()].schedule = updatedSchedule;
    if (seasonYear === 2026) {
      prideData.seasonData['2026'].schedule2026 = updatedSchedule;
    }
    prideData.seasonData[seasonYear.toString()].statRecords = {
      highestScore,
      lowestScore: lowestScore.score === 9999.0 ? { owner: '-', team: '-', score: 0.0, week: 0 } : lowestScore,
      closestMargin: closestMargin.margin === 9999.0 ? { winner: '-', loser: '-', margin: 0.0, scoreStr: '-', week: 0 } : closestMargin,
      biggestBlowout
    };

    // Sync updatedSchedule into allMatchups
    if (prideData.allMatchups && Array.isArray(prideData.allMatchups)) {
      updatedSchedule.forEach(m => {
        const match = prideData.allMatchups.find(am =>
          (am.seasonYear || am.year) === seasonYear &&
          (am.weekNumber || am.week) === (m.weekNumber || m.week) &&
          am.homeOwner === m.homeOwner &&
          am.awayOwner === m.awayOwner
        );
        if (match) {
          match.homeTeam = m.homeTeam;
          match.awayTeam = m.awayTeam;
          match.homeScore = m.homeScore;
          match.awayScore = m.awayScore;
          match.winner = m.winner;
          match.margin = m.margin;
        }
      });
    }

    // Update allTimeStandings with current 2026 team names
    if (prideData.allTimeStandings && Array.isArray(prideData.allTimeStandings)) {
      prideData.allTimeStandings.forEach(st => {
        const cur = standingsList.find(s => s.ownerName === st.ownerName);
        if (cur && cur.teamName) {
          st.teamName = cur.teamName;
        }
      });
    }

    // Classify & persist Pride Guys 6-team playoff bracket + Consolation Ladder (Weeks 15–17)
    if (rawPlayoffGames.length > 0) {
      const playoffTeamCount = data.settings?.scheduleSettings?.playoffTeamCount || prideData.seasonData[seasonYear.toString()]?.settings?.playoffTeamCount || 6;
      const { playoffMatchups, championship } = classifyPridePlayoffMatchups({
        rawMatchups: rawPlayoffGames,
        standings: standingsList,
        seasonYear,
        regularSeasonWeeks,
        playoffTeamCount,
        includeScheduled: true
      });

      if (playoffMatchups.length > 0) {
        prideData.seasonData[seasonYear.toString()].playoffMatchups = playoffMatchups;
        if (prideData.allMatchups && Array.isArray(prideData.allMatchups)) {
          // Remove any stale unplayed 0-0 / TBD postseason entries so H2H/allMatchups stays completed-only
          prideData.allMatchups = prideData.allMatchups.filter(am => {
            const isSeasonPostseason = (am.seasonYear || am.year) === seasonYear &&
              (am.isPlayoff || Number(am.weekNumber || am.week) > regularSeasonWeeks);
            if (!isSeasonPostseason) return true;
            const isDone = am.winner && am.winner !== 'TBD' && (Number(am.homeScore || 0) > 0 || Number(am.awayScore || 0) > 0);
            return Boolean(isDone);
          });

          const completedPlayoffs = playoffMatchups.filter(
            pm => pm.winner && pm.winner !== 'TBD' && (Number(pm.homeScore || 0) > 0 || Number(pm.awayScore || 0) > 0)
          );
          const scheduledCount = playoffMatchups.length - completedPlayoffs.length;

          completedPlayoffs.forEach(pm => {
            const existingIdx = prideData.allMatchups.findIndex(am =>
              (am.seasonYear || am.year) === seasonYear &&
              (am.weekNumber || am.week) === pm.week &&
              ((am.homeOwner === pm.homeOwner && am.awayOwner === pm.awayOwner) ||
               (am.homeOwner === pm.awayOwner && am.awayOwner === pm.homeOwner))
            );
            if (existingIdx >= 0) {
              prideData.allMatchups[existingIdx] = pm;
            } else {
              prideData.allMatchups.push(pm);
            }
          });
          console.log(`🏆 Synced ${playoffMatchups.length} Pride Guys ${seasonYear} playoff & consolation matchup(s) (${completedPlayoffs.length} completed, ${scheduledCount} scheduled)!`);
        }
      }

      if (championship && Array.isArray(prideData.championships)) {
        const champIdx = prideData.championships.findIndex(c => Number(c.seasonYear) === seasonYear);
        if (champIdx >= 0) {
          prideData.championships[champIdx] = championship;
        } else {
          prideData.championships.push(championship);
        }
        console.log(`👑 Updated ${seasonYear} Pride Guys Championship Podium: ${championship.firstOwner} (${championship.firstTeam})`);
      }
    }

    // Sync H2H matrix and win streaks from allMatchups
    syncH2HDataAndStreaks(prideData, true);
  }

  writeFileSync(dataPath, JSON.stringify(prideData, null, 2), 'utf8');
  console.log('🎉 public/data/prideGuysData.json updated successfully!');
}

updateEspnScores();
