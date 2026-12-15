/**
 * Standings & Dynasty Leaderboard Component Renderers
 */
import { CRT_THEME, pickTheme } from '../theme/theme.js';

/**
 * Builds HTML table rows for the Dynasty Leaderboard
 */
export function buildDynastyLeaderboardRows({ leaderboard = [], championships = [], theme = CRT_THEME }) {
  const dTheme = theme.dynasty || CRT_THEME.dynasty;
  const rowHoverBg = pickTheme(theme, { ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-white/10', pride: 'hover:bg-white/10' });
  const boxHintCls = pickTheme(theme, { ftlm: 'text-ftlm-green', crt: 'text-amber-400', pride: 'text-amber-400' });

  return leaderboard.map((entry, idx) => {
    const owner = entry.ownerName;
    const c = entry.championships || {};
    const finishes = entry.finishes || {};
    const scTitles = c.scoringTitles || 0;
    const rowPopDir = idx < 6 ? ' tooltip-content-bottom' : '';

    function formatBinTooltip(title, binKey) {
      const binCfg = dTheme.bins[binKey] || { badge: '', border: '' };
      const list = finishes[binKey] || [];
      const count = list.length;
      if (count === 0) return `<span class="opacity-40 font-bold">0</span>`;

      const listStr = list.map(item => {
        const finalWk = item.year >= 2021 ? 17 : 16;
        const clickAttr = item.year ? `onclick="event.stopPropagation(); window.jumpToMatchup(${item.year}, ${finalWk}, '${(owner || '').replace(/'/g, "\\'")}')"` : '';
        return `
          <div class="py-0.5 cursor-pointer ${rowHoverBg} px-1 rounded transition-colors flex items-center justify-between group/bin" ${clickAttr} title="Jump to ${item.year} Playoff Matchup">
            <span>• ${item.year}: <span class="font-bold ${dTheme.accentText}">${item.teamName || owner}</span> <span class="text-[10px] opacity-75">(${item.rank}${item.rank === 1 ? 'st' : (item.rank === 2 ? 'nd' : (item.rank === 3 ? 'rd' : 'th'))} Place)</span></span>
            <span class="text-[9px] opacity-0 group-hover/bin:opacity-100 transition-opacity font-mono font-bold ${boxHintCls} ml-1">📋 Box ➔</span>
          </div>
        `;
      }).join('');

      return `
        <div class="tooltip-trigger inline-block cursor-pointer">
          <span class="px-2 py-0.5 ${binCfg.badge} font-extrabold border ${binCfg.border} rounded text-xs shadow-sm">${count}</span>
          <div class="tooltip-content${rowPopDir} p-3 ${dTheme.scoringTitles.container} text-xs shadow-2xl text-left min-w-[220px] z-50">
            <div class="font-bold ${dTheme.accentText} border-b border-current/20 pb-1 mb-1 font-mono">${title} (${count})</div>
            ${listStr}
          </div>
        </div>
      `;
    }

    const firstsHtml = formatBinTooltip('🏆 1st Place Championships', '1st');
    const secondsHtml = formatBinTooltip('🥈 2nd Place Runner-Up', '2nd');
    const thirdsHtml = formatBinTooltip('🥉 3rd Place Finishes', '3rd');
    const fourthsHtml = formatBinTooltip('🏅 4th Place Finishes', '4th');
    const fifthSixthHtml = formatBinTooltip('⭐ 5th/6th Place Finishes', '5th_6th');
    const seventhTwelfthHtml = formatBinTooltip('📉 7th-12th Place (Consolation/Drought)', '7th_12th');

    let scHtml = `<span class="opacity-40 font-bold">0</span>`;
    if (scTitles > 0) {
      const scChamps = championships.filter(ch => ch.scoringChampOwner === owner);
      const listStr = scChamps.map(ch => {
        const clickAttr = `onclick="event.stopPropagation(); window.jumpToMatchup(${ch.seasonYear}, 1, '${(owner || '').replace(/'/g, "\\'")}')"`;
        return `
          <div class="py-0.5 cursor-pointer ${rowHoverBg} px-1 rounded transition-colors flex items-center justify-between group/sc" ${clickAttr} title="Jump to ${ch.seasonYear} Season">
            <span>• ${ch.seasonYear}: <span class="font-bold ${dTheme.accentText}">${ch.scoringChampTeam}</span> (${ch.scoringChampPF ? ch.scoringChampPF.toFixed(1) : ''} PF)</span>
            <span class="text-[9px] opacity-0 group-hover/sc:opacity-100 transition-opacity font-mono font-bold ${boxHintCls} ml-1">📋 Box ➔</span>
          </div>
        `;
      }).join('');
      scHtml = `
        <div class="tooltip-trigger inline-block cursor-pointer">
          <span class="px-2 py-0.5 ${dTheme.scoringTitles.badge}">🎯 ${scTitles}</span>
          <div class="tooltip-content tooltip-content-right${rowPopDir} p-3 ${dTheme.scoringTitles.container} text-xs shadow-2xl text-left min-w-[220px] z-50">
            <div class="font-bold ${dTheme.accentText} border-b border-current/20 pb-1 mb-1 font-mono">🎯 ${owner}'s Scoring Titles (${scTitles})</div>
            ${listStr}
          </div>
        </div>
      `;
    }

    let playoffHtml = `<span class="font-bold ${dTheme.accentText}">${entry.playoffPct}%</span>`;
    if (entry.playoffYears && entry.playoffYears.length > 0) {
      const listStr = entry.playoffYears.map(yr => {
        const playWk = yr >= 2021 ? 15 : 14;
        const clickAttr = `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${playWk}, '${(owner || '').replace(/'/g, "\\'")}')"`;
        return `
          <div class="py-0.5 text-xs text-left cursor-pointer ${rowHoverBg} px-1 rounded transition-colors flex items-center justify-between group/po" ${clickAttr} title="Jump to ${yr} Playoffs">
            <span>• ${yr} Playoff Qualifier</span>
            <span class="text-[9px] opacity-0 group-hover/po:opacity-100 transition-opacity font-mono font-bold ${boxHintCls} ml-1">📋 Box ➔</span>
          </div>
        `;
      }).join('');
      playoffHtml = `
        <div class="tooltip-trigger inline-block cursor-pointer">
          <span class="px-2 py-0.5 ${dTheme.playoffApps.badge}">${entry.playoffPct}%</span>
          <div class="tooltip-content${rowPopDir} p-3 ${dTheme.playoffApps.container} text-xs shadow-2xl z-50">
            <div class="font-bold ${dTheme.accentText} border-b border-current/20 pb-1 mb-1 font-mono">🏈 ${owner}'s Playoff Apps (${entry.playoffApps}/${entry.seasonsCount})</div>
            ${listStr}
          </div>
        </div>
      `;
    }

    let dOhHtml = `<span class="opacity-40 font-bold">0</span>`;
    const dOhCount = entry.dOhs || 0;
    if (dOhCount > 0) {
      const details = entry.dOhDetails || [];
      const badgeCls = pickTheme(theme, {
        pride: 'px-2 py-0.5 bg-red-100 text-red-700 border border-red-300 font-extrabold rounded-lg text-xs shadow-sm hover:bg-red-200 transition-all',
        ftlm: 'px-2 py-0.5 bg-ftlm-crimsonTint text-ftlm-crimson border border-ftlm-crimsonRule font-extrabold rounded text-xs shadow-sm hover:bg-red-100 transition-all',
        crt: 'px-2 py-0.5 bg-red-950 text-red-400 border border-red-700 font-extrabold rounded text-xs shadow-sm hover:bg-red-900 transition-all'
      });

      const listStr = details.map(d => {
        const benchCls = pickTheme(theme, { pride: 'font-bold text-pink-700', ftlm: 'font-bold text-ftlm-green', crt: 'font-bold text-emerald-400' });
        const startCls = pickTheme(theme, { pride: 'text-red-600', ftlm: 'text-ftlm-crimson', crt: 'text-red-400' });
        const gainCls = pickTheme(theme, { pride: 'text-amber-700 font-bold', ftlm: 'text-ftlm-brass font-bold', crt: 'text-amber-400 font-bold' });
        const dOhLinkCls = pickTheme(theme, { pride: 'text-pink-600', ftlm: 'text-ftlm-green font-mono', crt: 'text-amber-400 font-mono' });
        const targetYr = d.year || (typeof currentSeason !== 'undefined' ? currentSeason : '');
        const safeOwner = (owner || '').replace(/'/g, "\\'");
        const clickAttr = `onclick="event.stopPropagation(); window.jumpToMatchup(${targetYr || 'window.currentMatchupSeason'}, ${d.week}, '${safeOwner}')"`;
        return `
          <div class="py-1 px-1.5 rounded ${rowHoverBg} transition-all flex items-center justify-between cursor-pointer group" ${clickAttr} title="Click to view Week ${d.week} Matchup & Box Score">
            <div class="text-left">• ${d.year ? `${d.year} ` : ''}W${d.week}: Benched <span class="${benchCls}">${d.benchPlayer}</span> (${d.benchPoints} pts) for <span class="${startCls}">${d.starter}</span> (${d.starterPoints} pts) ➔ <span class="${gainCls}">+${d.netGain} PF</span></div>
            <span class="text-[9px] opacity-0 group-hover:opacity-100 transition-opacity ml-1.5 shrink-0 font-bold ${dOhLinkCls}">➔ Box</span>
          </div>
        `;
      }).join('');

      const dOhHeadCls = pickTheme(theme, { ftlm: 'text-ftlm-crimson', crt: 'text-red-500', pride: 'text-red-500' });
      const dOhFootCls = pickTheme(theme, { ftlm: 'text-ftlm-brass', crt: 'text-amber-500', pride: 'text-amber-500' });

      dOhHtml = `
        <div class="tooltip-trigger inline-block cursor-pointer">
          <span class="${badgeCls}">🤦‍♂️ ${dOhCount}</span>
          <div class="tooltip-content tooltip-content-right${rowPopDir} p-3 ${dTheme.scoringTitles.container} text-xs shadow-2xl text-left min-w-[280px] z-50">
            <div class="font-bold ${dOhHeadCls} border-b border-current/20 pb-1 mb-1 font-mono">🤦‍♂️ ${owner}'s D'Oh! Blunders (${dOhCount})</div>
            ${listStr || '<div class="text-xs opacity-75">1-player swap win opportunities missed</div>'}
            <div class="text-[10px] ${dOhFootCls} font-bold pt-1 mt-1 border-t border-current/20 text-center">
              💡 Click any blunder to view full matchup box score
            </div>
          </div>
        </div>
      `;
    }

    const coachingEff = (entry.coachingEfficiency !== null && entry.coachingEfficiency !== undefined) ? `${parseFloat(entry.coachingEfficiency).toFixed(1)}%` : '-';

    const pWlStr = entry.playoffRecord || `${entry.playoffWins || 0}-${entry.playoffLosses || 0}`;
    const pWinPct = entry.playoffWinPct || 0;

    return `
      <tr class="${dTheme.rowClass}">
        <td class="p-2 text-center font-bold ${dTheme.rankClass}">${idx + 1}</td>
        <td class="p-2 font-bold ${dTheme.ownerClass} cursor-pointer hover:underline" data-owner="${encodeURIComponent(owner)}" onclick="selectManagerProfile(decodeURIComponent(this.getAttribute('data-owner')))">${entry.ownerName}</td>
        <td class="p-2 text-center text-xs ${dTheme.rankClass}">${entry.seasonsCount} Yrs</td>
        <td class="p-2 text-center font-bold ${dTheme.ownerClass}">${pWlStr} <span class="text-[10px] opacity-75 font-normal block">${pWinPct}%</span></td>
        <td class="p-2 text-center">${playoffHtml}</td>
        <td class="p-2 text-center">${firstsHtml}</td>
        <td class="p-2 text-center">${secondsHtml}</td>
        <td class="p-2 text-center">${thirdsHtml}</td>
        <td class="p-2 text-center">${fourthsHtml}</td>
        <td class="p-2 text-center">${fifthSixthHtml}</td>
        <td class="p-2 text-center">${seventhTwelfthHtml}</td>
        <td class="p-2 text-center">${scHtml}</td>
        <td class="p-2 text-center font-bold ${theme.fontFamily || 'font-mono'} ${dTheme.accentText}">${coachingEff}</td>
        <td class="p-2 text-center">${dOhHtml}</td>
      </tr>
    `;
  }).join('');
}

/**
 * Maps a clicked standings column to its effective target field
 */
export function getStandingsTargetField(field, currentSeason) {
  let targetField = field;
  if (targetField === 'teamName') targetField = 'wins';
  if (currentSeason === 'allTime') {
    if (targetField === 'wins' || targetField === 'winPct') targetField = 'winPct';
    if (targetField === 'ovrRecord' || targetField === 'ovrWinPct') targetField = 'ovrWinPct';
  }
  return targetField;
}

/**
 * Determines default sort direction (rank is ascending 1..12, others descending)
 */
export function getStandingsDefaultSortAsc(targetField) {
  return targetField === 'rank';
}

/**
 * Checks whether the current sort is based on Win-Loss / standing rank
 */
export function isStandingsWLSort(sortField) {
  return sortField === 'rank' || sortField === 'wins' || sortField === 'winPct';
}

/**
 * Extracts numerical overall record metrics (winPct, wins, losses)
 */
export function getOvrSortMetrics(entry) {
  let wins = 0;
  let losses = 0;
  let winPct = 0;

  if (typeof entry.ovrWins === 'number' && !isNaN(entry.ovrWins)) {
    wins = entry.ovrWins;
    losses = typeof entry.ovrLosses === 'number' && !isNaN(entry.ovrLosses) ? entry.ovrLosses : 0;
    winPct = entry.ovrWinPct !== undefined && !isNaN(entry.ovrWinPct)
      ? Number(entry.ovrWinPct)
      : (wins + losses > 0 ? (wins / (wins + losses)) * 100 : 0);
  } else if (typeof entry.ovrRecord === 'string' && entry.ovrRecord.includes('-')) {
    const parts = entry.ovrRecord.split('-').map(s => parseFloat(s.trim()));
    wins = !isNaN(parts[0]) ? parts[0] : 0;
    losses = !isNaN(parts[1]) ? parts[1] : 0;
    winPct = entry.ovrWinPct !== undefined && !isNaN(entry.ovrWinPct)
      ? Number(entry.ovrWinPct)
      : (wins + losses > 0 ? (wins / (wins + losses)) * 100 : 0);
  } else if (typeof entry.ovrWinPct === 'number' && !isNaN(entry.ovrWinPct)) {
    winPct = entry.ovrWinPct;
  }

  return { wins, losses, winPct };
}

/**
 * Sorts a standings array with robust numerical and tiebreaking rules
 */
export function sortStandingsList(list, { sortField, sortAsc, currentSeason }) {
  return list.sort((a, b) => {
    let field = sortField;
    if (currentSeason === 'allTime') {
      if (field === 'wins') field = 'winPct';
      if (field === 'ovrRecord') field = 'ovrWinPct';
      if (field === 'pointsFor') field = 'pfg';
      if (field === 'optimalPointsFor' || field === 'optimalPF') field = 'optPfg';
      if (field === 'pointsAgainst') field = 'pag';
    }

    if (field === 'rank') {
      const rA = a.rank !== undefined ? a.rank : 999;
      const rB = b.rank !== undefined ? b.rank : 999;
      return sortAsc ? rA - rB : rB - rA;
    }

    if (field === 'wins') {
      const wA = a.wins !== undefined ? a.wins : 0;
      const wB = b.wins !== undefined ? b.wins : 0;
      if (wA !== wB) return sortAsc ? wA - wB : wB - wA;
      const pfA = a.pointsFor !== undefined ? a.pointsFor : 0;
      const pfB = b.pointsFor !== undefined ? b.pointsFor : 0;
      if (pfA !== pfB) return sortAsc ? pfA - pfB : pfB - pfA;
      return sortAsc ? (b.rank || 0) - (a.rank || 0) : (a.rank || 0) - (b.rank || 0);
    }

    if (field === 'winPct') {
      const pA = a.winPct !== undefined ? a.winPct : 0;
      const pB = b.winPct !== undefined ? b.winPct : 0;
      if (pA !== pB) return sortAsc ? pA - pB : pB - pA;
      const wA = a.wins !== undefined ? a.wins : 0;
      const wB = b.wins !== undefined ? b.wins : 0;
      if (wA !== wB) return sortAsc ? wA - wB : wB - wA;
      const pfA = a.pointsFor !== undefined ? a.pointsFor : 0;
      const pfB = b.pointsFor !== undefined ? b.pointsFor : 0;
      if (pfA !== pfB) return sortAsc ? pfA - pfB : pfB - pfA;
      return sortAsc ? (b.rank || 0) - (a.rank || 0) : (a.rank || 0) - (b.rank || 0);
    }

    if (field === 'ovrRecord' || field === 'ovrWinPct') {
      const ovrA = getOvrSortMetrics(a);
      const ovrB = getOvrSortMetrics(b);
      if (ovrA.winPct !== ovrB.winPct) {
        return sortAsc ? ovrA.winPct - ovrB.winPct : ovrB.winPct - ovrA.winPct;
      }
      if (ovrA.wins !== ovrB.wins) {
        return sortAsc ? ovrA.wins - ovrB.wins : ovrB.wins - ovrA.wins;
      }
      const pfA = a.pointsFor !== undefined ? a.pointsFor : 0;
      const pfB = b.pointsFor !== undefined ? b.pointsFor : 0;
      if (pfA !== pfB) return sortAsc ? pfA - pfB : pfB - pfA;
      return sortAsc ? (b.rank || 0) - (a.rank || 0) : (a.rank || 0) - (b.rank || 0);
    }

    let vA = a[field];
    let vB = b[field];
    if (vA === null || vA === undefined) vA = sortAsc ? Infinity : -Infinity;
    if (vB === null || vB === undefined) vB = sortAsc ? Infinity : -Infinity;
    if (typeof vA === 'string') vA = vA.toLowerCase();
    if (typeof vB === 'string') vB = vB.toLowerCase();
    if (vA < vB) return sortAsc ? -1 : 1;
    if (vA > vB) return sortAsc ? 1 : -1;
    return (a.rank || 0) - (b.rank || 0);
  });
}
