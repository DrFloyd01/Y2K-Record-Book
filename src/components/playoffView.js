/**
 * Playoff & Postseason Bracket Component Renderers
 */
import { CRT_THEME } from '../theme/theme.js';
import { formatPlayoffWeek } from '../analytics/statRecords.js';

/**
 * Builds HTML for Consolation Ladder (Seeds #7-#10)
 */
export function buildConsolationLadderHtml({ season, consolationMatchups = [], standings = [], theme = CRT_THEME }) {
  if (!consolationMatchups || consolationMatchups.length === 0) return '';
  const isCrt = theme.name === 'crt';
  const isPride = Boolean(theme && theme.name === 'pride');

  // Group Consolation Games by Week
  const consByWk = {};
  consolationMatchups.forEach(m => {
    const wk = m.weekNumber || m.week;
    if (!consByWk[wk]) consByWk[wk] = [];
    consByWk[wk].push(m);
  });

  // Compute ladder placement from final week (Week 17 / max week)
  const allWeeks = Object.keys(consByWk).map(Number).sort((a, b) => a - b);
  const finalWk = allWeeks[allWeeks.length - 1];
  const finalMatchups = consByWk[finalWk] || [];

  // Determine consolation team count dynamically (4 teams / 2 games in 10-team leagues, 6 teams / 3 games in 12-team leagues)
  const maxGamesPerWeek = Math.max(...allWeeks.map(wk => (consByWk[wk] || []).length), 0);
  const consTeamCount = Math.max(finalMatchups.length * 2, maxGamesPerWeek * 2, 4);
  const maxDraftPick = consTeamCount;

  // Standings ranking: 7th..10th (10-team) or 7th..12th (12-team)
  const allFinalMatchupsCompleted = finalMatchups.length >= 2 && finalMatchups.every(
    mGame => (Number(mGame.homeScore || 0) > 0 || Number(mGame.awayScore || 0) > 0) && mGame.winner !== 'TBD'
  );
  const ladderPlacements = [];
  if (allFinalMatchupsCompleted) {
    finalMatchups.forEach((mGame, idx) => {
      const winner = mGame.homeScore > mGame.awayScore ? mGame.homeOwner : mGame.awayOwner;
      const winnerTeam = mGame.homeScore > mGame.awayScore ? mGame.homeTeam : mGame.awayTeam;
      const loser = mGame.homeScore > mGame.awayScore ? mGame.awayOwner : mGame.homeOwner;
      const loserTeam = mGame.homeScore > mGame.awayScore ? mGame.awayTeam : mGame.homeTeam;

      const winRank = 7 + idx * 2;
      const loseRank = 8 + idx * 2;
      const winPick = 1 + idx * 2;
      const losePick = 2 + idx * 2;

      const winLabel = winRank === 7 ? '7th Place (Ladder Champ)' : `${winRank}th Place`;
      const loseLabel = loseRank === 8 ? '8th Place (Ladder Runner-Up)' : `${loseRank}th Place`;

      ladderPlacements.push({ rank: winRank, draftPick: winPick, owner: winner, team: winnerTeam, label: winLabel });
      ladderPlacements.push({ rank: loseRank, draftPick: losePick, owner: loser, team: loserTeam, label: loseLabel });
    });
  } else {
    // Fallback to season standings
    const maxRank = 6 + consTeamCount;
    const sStandings = standings.filter(s => s.rank >= 7 && s.rank <= maxRank).sort((a, b) => a.rank - b.rank);
    sStandings.forEach((s, idx) => {
      ladderPlacements.push({ rank: s.rank, draftPick: idx + 1, owner: s.ownerName, team: s.teamName, label: `${s.rank}th Place` });
    });
  }

  // Calculate record & total PF in ladder
  const consStats = {};
  consolationMatchups.forEach(m => {
    for (const [o, t, s, oppS] of [[m.homeOwner, m.homeTeam, m.homeScore, m.awayScore], [m.awayOwner, m.awayTeam, m.awayScore, m.homeScore]]) {
      if (!consStats[o]) consStats[o] = { owner: o, wins: 0, losses: 0, pf: 0.0 };
      consStats[o].pf += (s || 0);
      if (s > oppS) consStats[o].wins += 1;
      else if (s < oppS) consStats[o].losses += 1;
    }
  });

  let consTableRows = '';
  ladderPlacements.forEach((lp) => {
    const stat = consStats[lp.owner] || { wins: 0, losses: 0, pf: 0 };
    const badgeClass = lp.draftPick === 1
      ? (isCrt ? 'bg-amber-950 text-amber-300 border-amber-500' : 'bg-amber-100 text-amber-900 border-amber-300')
      : (lp.draftPick === 2
        ? (isCrt ? 'bg-emerald-950 text-slate-300 border-slate-500' : 'bg-slate-100 text-slate-800 border-slate-300')
        : (isCrt ? 'bg-black text-emerald-400 border-emerald-800' : 'bg-pink-50 text-pink-700 border-pink-200'));

    consTableRows += `
      <tr class="border-b ${isCrt ? 'border-emerald-950' : 'border-pink-100'} text-xs">
        <td class="p-2"><span class="px-1.5 py-0.5 font-bold border rounded text-[11px] ${badgeClass}">Pick #${lp.draftPick}</span></td>
        <td class="p-2 font-bold ${isCrt ? 'text-emerald-300' : 'text-pink-700'}">${lp.team} <span class="text-[10px] ${isCrt ? 'text-emerald-500' : 'text-purple-700'} block">[${lp.owner}]</span></td>
        <td class="p-2 font-semibold ${isCrt ? 'text-emerald-400 font-mono' : 'text-purple-900 font-sans'} text-xs">${lp.label}</td>
        <td class="p-2 text-center ${isCrt ? 'font-mono text-emerald-300' : 'font-sans font-bold text-purple-800'}">${stat.wins}-${stat.losses}</td>
        <td class="p-2 text-right ${isCrt ? 'font-mono text-emerald-400' : 'font-sans font-bold text-pink-700'}">${stat.pf.toFixed(2)}</td>
      </tr>
    `;
  });

  let consGamesHtml = '';
  allWeeks.forEach((wk, wIdx) => {
    let wkListHtml = '';
    const isFinalWk = wIdx === allWeeks.length - 1;
    const isFirstWk = wIdx === 0;
    const wkGames = consByWk[wk] || [];

    const wkLabel = formatPlayoffWeek(season, wk, 'Consolation', isPride);
    const rungSummary = wkGames.length >= 3 ? '7v8, 9v10 & 11v12' : '7v8 & 9v10';
    let wkTitle = `${wkLabel} LADDER MATCHUPS`;
    if (isFirstWk) wkTitle = `${wkLabel}: OPENING RUNGS (${rungSummary})`;
    else if (isFinalWk) wkTitle = `${wkLabel}: LADDER FINALS (${rungSummary})`;
    else wkTitle = `${wkLabel}: PROMOTION / RELEGATION`;

    wkGames.forEach((m, gIdx) => {
      const isUpcoming = (Number(m.homeScore || 0) === 0 && Number(m.awayScore || 0) === 0) || m.winner === 'TBD';
      const isHomeWin = !isUpcoming && m.homeScore > m.awayScore;
      const isAwayWin = !isUpcoming && m.awayScore > m.homeScore;
      const rankHi = 7 + gIdx * 2;
      const rankLo = 8 + gIdx * 2;
      const pickHi = 1 + gIdx * 2;
      const pickLo = 2 + gIdx * 2;
      let rungLabel = '';
      if (isFinalWk) {
        const icon = gIdx === 0 ? '🏆' : (gIdx === 1 ? '🥉' : '🪜');
        rungLabel = `${icon} ${rankHi}TH / ${rankLo}TH PLACE (DRAFT PICK #${pickHi} vs #${pickLo})`;
      } else if (isFirstWk) {
        const prefix = gIdx === 0 ? '🔝 UPPER RUNG' : (gIdx === 1 && wkGames.length >= 3 ? '⚖️ MIDDLE RUNG' : '🪜 LOWER RUNG');
        rungLabel = `${prefix} (#${rankHi} vs #${rankLo})`;
      } else {
        rungLabel = gIdx === 0 ? '🔝 UPPER MATCHUP (PROMOTION)' : (gIdx === 1 && wkGames.length >= 3 ? '⚖️ MIDDLE MATCHUP' : '🪜 LOWER MATCHUP');
      }

      const homeCardHighlight = isCrt
        ? (isHomeWin ? 'font-bold text-emerald-300 bg-emerald-950/80 px-1 py-0.5 rounded border border-emerald-500 crt-glow' : (isUpcoming ? 'text-emerald-300 px-1' : 'text-emerald-600 px-1'))
        : (isHomeWin ? 'font-bold text-pink-700 bg-pink-50/80 px-1 py-0.5 rounded border border-pink-300 crt-glow-pink-pink' : (isUpcoming ? 'text-purple-900 px-1' : 'text-purple-800 px-1'));

      const awayCardHighlight = isCrt
        ? (isAwayWin ? 'font-bold text-emerald-300 bg-emerald-950/80 px-1 py-0.5 rounded border border-emerald-500 crt-glow' : (isUpcoming ? 'text-emerald-300 px-1' : 'text-emerald-600 px-1'))
        : (isAwayWin ? 'font-bold text-pink-700 bg-pink-50/80 px-1 py-0.5 rounded border border-pink-300 crt-glow-pink-pink' : (isUpcoming ? 'text-purple-900 px-1' : 'text-purple-800 px-1'));

      const safeHomeOwner = (m.homeOwner || '').replace(/'/g, "\\'");
      const safeAwayOwner = (m.awayOwner || '').replace(/'/g, "\\'");
      const consActionBadge = isUpcoming
        ? `<span class="text-[8px] px-1 py-0.5 rounded border ${isCrt ? 'border-amber-600/70 bg-amber-950/50 text-amber-300 font-mono' : 'border-amber-300 bg-amber-100 text-amber-900 font-bold'}">UPCOMING</span>`
        : `<span class="text-[8px] opacity-0 group-hover:opacity-100 transition-opacity ${isCrt ? 'text-amber-400 font-mono' : 'text-pink-600 font-bold'}">📋 Box ➔</span>`;
      const homeScoreDisplay = isUpcoming ? 'TBD' : (m.homeScore || 0).toFixed(2);
      const awayScoreDisplay = isUpcoming ? 'TBD' : (m.awayScore || 0).toFixed(2);

      wkListHtml += `
        <div class="${isCrt ? 'bg-black/95 border-emerald-900 hover:border-emerald-500' : 'bg-white/95 border-pink-200 hover:border-pink-400'} p-2.5 rounded-xl border shadow-sm text-xs space-y-1 cursor-pointer transition-all hover:scale-[1.01] group" onclick="window.jumpToMatchup(${season}, ${m.weekNumber || m.week}, '${safeHomeOwner}', '${safeAwayOwner}')" title="${isUpcoming ? 'Click to view upcoming consolation matchup preview' : 'Click to view consolation matchup & rosters'}">
          <div class="text-[9px] font-bold ${isCrt ? 'text-emerald-500 border-emerald-950' : 'text-purple-900/70 border-pink-100'} border-b pb-0.5 flex justify-between">
            <span>${rungLabel}</span>
            ${consActionBadge}
          </div>
          <div class="flex justify-between items-center ${homeCardHighlight}">
            <span class="truncate">#${m.homeSeed} ${m.homeTeam} <span class="text-[10px] ${isCrt ? 'text-emerald-700' : 'text-purple-700'} font-normal">[${m.homeOwner}]</span></span>
            <span class="${isCrt ? 'font-mono' : 'font-sans'} ml-2 font-bold">${homeScoreDisplay}</span>
          </div>
          <div class="flex justify-between items-center ${awayCardHighlight}">
            <span class="truncate">#${m.awaySeed} ${m.awayTeam} <span class="text-[10px] ${isCrt ? 'text-emerald-700' : 'text-purple-700'} font-normal">[${m.awayOwner}]</span></span>
            <span class="${isCrt ? 'font-mono' : 'font-sans'} ml-2 font-bold">${awayScoreDisplay}</span>
          </div>
        </div>
      `;
    });

    consGamesHtml += `
      <div class="${isCrt ? 'bg-emerald-950/20 border-emerald-800' : 'bg-pink-50/60 border-pink-200'} p-3 rounded-2xl border">
        <div class="text-[11px] font-bold ${isCrt ? 'text-emerald-400' : 'text-pink-700'} mb-2 uppercase flex items-center justify-between">
          <span>🪜 ${wkTitle}</span>
        </div>
        <div class="space-y-2">${wkListHtml}</div>
      </div>
    `;
  });

  return `
    <div class="crt-box p-4 rounded-2xl mb-6 ${isCrt ? 'border-emerald-700 bg-black/90' : 'border-2 border-pink-300 bg-white shadow-md'}">
      <h3 class="text-sm font-bold ${isCrt ? 'text-emerald-400 border-emerald-800' : 'text-pink-700 border-pink-200'} border-b pb-2 mb-3 flex flex-wrap items-center justify-between gap-2">
        <span class="${isCrt ? 'font-mono font-black' : 'font-fredoka text-base'}">🪜 CONSOLATION LADDER &amp; DRAFT ORDER TOURNAMENT</span>
        <span class="text-xs ${isCrt ? 'text-emerald-600' : 'text-purple-800/80'} font-normal">Ladder Format: Final week placement determines draft slots #1–#${maxDraftPick}</span>
      </h3>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <!-- Consolation Ladder Standings Table -->
        <div class="lg:col-span-1 ${isCrt ? 'bg-emerald-950/30 border-emerald-800' : 'bg-pink-50/40 border-pink-200'} p-3 rounded-2xl border">
          <div class="text-[11px] font-bold ${isCrt ? 'text-emerald-300' : 'text-pink-700'} mb-2 uppercase ${isCrt ? 'font-mono' : 'font-fredoka'}">💖 FINAL LADDER PLACEMENT</div>
          <table class="w-full text-left">
            <thead>
              <tr class="border-b ${isCrt ? 'border-emerald-800 text-emerald-500' : 'border-pink-200 text-purple-900'} text-[10px] uppercase font-bold">
                <th class="p-1.5">SLOT</th>
                <th class="p-1.5">TEAM</th>
                <th class="p-1.5">FINISH</th>
                <th class="p-1.5 text-center">REC</th>
                <th class="p-1.5 text-right">PF</th>
              </tr>
            </thead>
            <tbody>${consTableRows}</tbody>
          </table>
        </div>

        <!-- Consolation Ladder Games by Week -->
        <div class="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
          ${consGamesHtml}
        </div>
      </div>
    </div>
  `;
}

/**
 * Builds HTML for Championship Playoff Bracket, Podium, and Consolation Ladder
 */
export function buildPlayoffBracketHtml({ season, playoffMatchups = [], championship = null, standings = [], theme = CRT_THEME }) {
  const isCrt = theme.name === 'crt';
  const isPride = Boolean(theme && theme.name === 'pride');

  const champStageOrder = ['Wild Card', 'Semi-Finals', 'Championship Final', 'Nebuchadnezzar Cup', '3rd Place Game', '5th Place Game'];
  const champStages = champStageOrder.filter(stg => playoffMatchups.some(m => m.stage === stg));

  const consolationMatchups = playoffMatchups.filter(m =>
    m.stage === 'Consolation Round Robin' ||
    m.stage === 'Consolation Matchup' ||
    m.stage === 'Consolation Ladder' ||
    (m.rawTier && m.rawTier.includes('LOSERS'))
  );

  if (champStages.length === 0 && !championship && consolationMatchups.length === 0) {
    return isCrt ? `
      <div class="crt-box rounded p-8 text-center">
        <div class="text-xs text-emerald-500 font-mono mb-1">&gt;_ NO_POSTSEASON_DATA</div>
        <p class="text-sm text-emerald-300 font-bold">Postseason brackets for ${season} have not yet commenced.</p>
        <p class="text-xs text-emerald-600 mt-2">Select a completed season (e.g. 2017–2025) from the selector above to view historical playoff brackets.</p>
      </div>
    ` : `
      <div class="cute-card rounded-2xl p-8 text-center">
        <div class="text-3xl mb-2">🏆✨</div>
        <h3 class="font-fredoka text-lg font-bold text-purple-900 mb-1">${season} Postseason Coming Soon!</h3>
        <p class="text-xs text-purple-600">Tournament brackets for ${season} will populate once the regular season concludes.</p>
        <p class="text-xs text-pink-500 font-bold mt-2">Select 2017–2025 from the season selector above to view previous brackets &amp; champions! 🌈</p>
      </div>
    `;
  }

  let pCardsHtml = '';
  champStages.forEach(stg => {
    const stgMatchups = playoffMatchups.filter(m => m.stage === stg);
    let mListHtml = '';

    stgMatchups.forEach(m => {
      const isUpcoming = (Number(m.homeScore || 0) === 0 && Number(m.awayScore || 0) === 0) || m.winner === 'TBD';
      const isHomeWinner = !isUpcoming && m.homeScore > m.awayScore;
      const isAwayWinner = !isUpcoming && m.awayScore > m.homeScore;

      let cardBorder = isCrt ? 'border-emerald-800' : 'border-pink-200';
      if (stg === 'Nebuchadnezzar Cup' || stg === 'Championship Final') {
        cardBorder = isCrt ? 'border-2 border-amber-500 bg-amber-950/20' : 'border-2 border-amber-500 bg-amber-50/80';
      } else if (stg === '3rd Place Game') {
        cardBorder = isCrt ? 'border-2 border-amber-700/60 bg-amber-950/10' : 'border-2 border-amber-600/70 bg-amber-50/80';
      } else if (stg === '5th Place Game') {
        cardBorder = isCrt ? 'border-2 border-emerald-700 bg-emerald-950/10' : 'border-2 border-purple-200 bg-pink-50/20';
      }

      const homeWinnerClass = isCrt
        ? (isHomeWinner ? 'bg-emerald-950/80 border border-emerald-500 font-bold' : '')
        : (isHomeWinner ? 'bg-pink-50/80 border border-pink-400 font-bold' : '');

      const awayWinnerClass = isCrt
        ? (isAwayWinner ? 'bg-emerald-950/80 border border-emerald-500 font-bold' : '')
        : (isAwayWinner ? 'bg-pink-50/80 border border-pink-400 font-bold' : '');

      const homeTextClass = isCrt
        ? (isUpcoming ? 'text-emerald-300' : (isHomeWinner ? 'text-emerald-300 crt-glow' : 'text-emerald-600'))
        : (isUpcoming ? 'text-purple-900' : (isHomeWinner ? 'text-pink-700 crt-glow-pink-pink' : 'text-purple-700'));

      const awayTextClass = isCrt
        ? (isUpcoming ? 'text-emerald-300' : (isAwayWinner ? 'text-emerald-300 crt-glow' : 'text-emerald-600'))
        : (isUpcoming ? 'text-purple-900' : (isAwayWinner ? 'text-pink-700 crt-glow-pink-pink' : 'text-purple-700'));

      const seedBadge = isCrt
        ? 'bg-emerald-900 text-emerald-300 border border-emerald-700'
        : 'bg-pink-100/90 text-pink-700 border border-purple-200';

      const wkLabel = formatPlayoffWeek(season, m.weekNumber || m.week, m.stage, isPride);
      const safeHomeOwner = (m.homeOwner || '').replace(/'/g, "\\'");
      const safeAwayOwner = (m.awayOwner || '').replace(/'/g, "\\'");
      const actionBadge = isUpcoming
        ? `<span class="text-[9px] px-1.5 py-0.5 rounded border ${isCrt ? 'border-amber-600/70 bg-amber-950/50 text-amber-300 font-mono' : 'border-amber-300 bg-amber-100 text-amber-900 font-bold'}">UPCOMING</span>`
        : `<span class="text-[9px] opacity-0 group-hover:opacity-100 transition-opacity ${isCrt ? 'text-amber-400 font-mono font-bold' : 'text-pink-600 font-bold'}">📋 Box ➔</span>`;
      const homeScoreDisplay = isUpcoming ? 'TBD' : (m.homeScore || 0).toFixed(2);
      const awayScoreDisplay = isUpcoming ? 'TBD' : (m.awayScore || 0).toFixed(2);

      mListHtml += `
        <div class="${isCrt ? 'bg-black/90 hover:border-emerald-400' : 'bg-white/90 hover:border-pink-400'} p-3 rounded border ${cardBorder} cursor-pointer transition-all hover:scale-[1.01] group" onclick="window.jumpToMatchup(${season}, ${m.weekNumber || m.week}, '${safeHomeOwner}', '${safeAwayOwner}')" title="${isUpcoming ? 'Click to view upcoming playoff matchup preview' : 'Click to view playoff box score & rosters'}">
          <div class="text-[10px] font-bold tracking-wider ${isCrt ? 'text-emerald-500' : 'text-pink-600'} mb-2 flex justify-between uppercase">
            <span>[${m.stage}]</span>
            <span class="flex items-center gap-1">${wkLabel} ${actionBadge}</span>
          </div>
          <div class="space-y-1.5 text-xs">
            <div class="flex justify-between items-center p-1.5 rounded ${homeWinnerClass}">
              <div class="flex items-center gap-1.5">
                <span class="px-1.5 py-0.5 rounded text-[10px] font-black ${seedBadge}">#${m.homeSeed || 1}</span>
                <span class="${homeTextClass}">${m.homeTeam || m.homeOwner}</span>
                <span class="text-[10px] ${isCrt ? 'text-emerald-700' : 'text-purple-800/60'} font-normal">[${m.homeOwner}]</span>
              </div>
              <span class="${isCrt ? 'font-mono' : 'font-sans'} font-bold ${homeTextClass}">${homeScoreDisplay}</span>
            </div>

            <div class="flex justify-between items-center p-1.5 rounded ${awayWinnerClass}">
              <div class="flex items-center gap-1.5">
                <span class="px-1.5 py-0.5 rounded text-[10px] font-black ${seedBadge}">#${m.awaySeed || 2}</span>
                <span class="${awayTextClass}">${m.awayTeam || m.awayOwner}</span>
                <span class="text-[10px] ${isCrt ? 'text-emerald-700' : 'text-purple-800/60'} font-normal">[${m.awayOwner}]</span>
              </div>
              <span class="${isCrt ? 'font-mono' : 'font-sans'} font-bold ${awayTextClass}">${awayScoreDisplay}</span>
            </div>
          </div>
        </div>
      `;
    });

    let headerTitle = (stg === 'Nebuchadnezzar Cup' || stg === 'Championship Final')
      ? (isCrt ? '🏆 NEBUCHADNEZZAR CUP' : '🏆 CHAMPIONSHIP FINAL')
      : stg.toUpperCase();

    let headerColor = isCrt ? 'text-emerald-300' : 'text-pink-700';
    if (stg === 'Nebuchadnezzar Cup' || stg === 'Championship Final') {
      headerColor = isCrt ? 'text-amber-400 crt-glow-amber font-black' : 'text-amber-400 crt-glow-pink-pink-amber font-black';
    } else if (stg === '3rd Place Game') {
      headerColor = 'text-amber-500 font-bold';
    } else if (stg === '5th Place Game') {
      headerColor = isCrt ? 'text-emerald-400 font-bold' : 'text-pink-600 font-bold';
    }

    const firstWk = stgMatchups[0] ? (stgMatchups[0].weekNumber || stgMatchups[0].week) : '';
    const stgWkLabel = formatPlayoffWeek(season, firstWk, stg, isPride);

    pCardsHtml += `
      <div class="crt-box rounded p-4">
        <h3 class="text-sm font-bold ${headerColor} border-b ${isCrt ? 'border-emerald-800' : 'border-pink-200'} pb-2 mb-3 flex items-center justify-between">
          <span>${headerTitle}</span>
          <span class="text-xs font-normal ${isCrt ? 'text-emerald-600' : 'text-purple-700'}">${stgWkLabel}</span>
        </h3>
        <div class="space-y-3">
          ${mListHtml}
        </div>
      </div>
    `;
  });

  let podiumHtml = '';
  if (championship) {
    const firstTitle = isCrt ? '🏆 1st (Nebuchadnezzar Cup Winner)' : '🏆 1st (The Pride Cup Winner)';
    podiumHtml = `
      <div class="crt-box p-4 rounded mb-6 ${isCrt ? 'border-amber-500 bg-black' : 'border-2 border-amber-400 bg-amber-50/90'}">
        <h3 class="text-sm font-black text-center ${isCrt ? 'text-amber-400 crt-glow-amber' : 'text-amber-800'} mb-3">
          🏆 ${season} PLAYOFF PODIUM FINISHERS
        </h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
          <div class="${isCrt ? 'bg-amber-950/40 border border-amber-500' : 'bg-white p-3 rounded-xl border border-amber-300'} p-3 rounded">
            <span class="text-[10px] uppercase font-bold text-amber-500 block">${firstTitle}</span>
            <span class="text-base font-black ${isCrt ? 'text-white' : 'text-purple-950'} block mt-1">${championship.firstTeam}</span>
            <span class="text-xs ${isCrt ? 'text-amber-300' : 'text-pink-600 font-bold'} block">[${championship.firstOwner}]</span>
          </div>
          <div class="${isCrt ? 'bg-emerald-950/40 border border-emerald-700' : 'bg-white p-3 rounded-xl border border-slate-300'} p-3 rounded">
            <span class="text-[10px] uppercase font-bold ${isCrt ? 'text-emerald-400' : 'text-slate-700'} block">🥈 2nd Place Runner-Up</span>
            <span class="text-base font-black ${isCrt ? 'text-emerald-200' : 'text-purple-950'} block mt-1">${championship.secondTeam}</span>
            <span class="text-xs ${isCrt ? 'text-emerald-400' : 'text-slate-600'} block">[${championship.secondOwner}]</span>
          </div>
          <div class="${isCrt ? 'bg-amber-950/20 border border-amber-700' : 'bg-white p-3 rounded-xl border border-amber-200'} p-3 rounded">
            <span class="text-[10px] uppercase font-bold text-amber-600 block">🥉 3rd Place Winner</span>
            <span class="text-base font-black ${isCrt ? 'text-emerald-200' : 'text-purple-950'} block mt-1">${championship.thirdTeam}</span>
            <span class="text-xs ${isCrt ? 'text-amber-500' : 'text-amber-700'} block">[${championship.thirdOwner}]</span>
          </div>
        </div>
      </div>
    `;
  }

  const consolationHtml = buildConsolationLadderHtml({
    season,
    consolationMatchups,
    standings,
    theme
  });

  return `
    ${podiumHtml}
    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
      ${pCardsHtml}
    </div>
    ${consolationHtml}
  `;
}
