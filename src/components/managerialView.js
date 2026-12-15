/**
 * Managerial Prowess & Lineup Viewport Component
 *
 * Renders:
 * 1. Season & All-Time Selector Filter
 * 2. The "D'Oh!" Hall of Agony & Blunder Counter 🤦‍♂️
 * 3. Coaching Efficiency & Optimal Lineup Leaderboard
 * 4. Preseason Placeholders for 2026 (when no lineups exist yet)
 * 5. Side-by-side Roster & Box Score Lineup Card
 */
import { CRT_THEME, pickTheme, resolveThemeMode } from '../theme/theme.js';
import { computeOptimalLineup } from '../analytics/managerial.js';

/**
 * Builds HTML for The "D'Oh!" Hall of Agony & Managerial Efficiency Portal
 */
export function buildManagerialProwessHtml({
  leaderboard = [],
  theme = CRT_THEME,
  selectedSeason = 'allTime',
  seasons = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018]
}) {
  const mode = resolveThemeMode(theme);
  const isCrt = mode === 'crt';
  const isPride = mode === 'pride';
  const is2026 = selectedSeason === 2026 || selectedSeason === '2026';

  // Build Season Selector Options
  let seasonOptionsHtml = `<option value="allTime" ${selectedSeason === 'allTime' ? 'selected' : ''}>🌟 ALL-TIME CAREER TOTALS</option>`;
  seasons.forEach(yr => {
    const suffix = yr === 2026 && (!leaderboard || leaderboard.length === 0) ? '(UPCOMING)' : '';
    seasonOptionsHtml += `<option value="${yr}" ${String(selectedSeason) === String(yr) ? 'selected' : ''}>${yr} SEASON ${suffix}</option>`;
  });

  const barWrapCls = pickTheme(theme, {
    crt: 'border-emerald-800 bg-black/80 font-mono',
    pride: 'border-pink-200 bg-white font-sans',
    ftlm: 'border-ftlm-rule bg-ftlm-sheet font-mono'
  });
  const barTagCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-pink-600', ftlm: 'text-ftlm-green' });
  const barTitleCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-purple-950', ftlm: 'text-ftlm-ink' });
  const barLabelCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-purple-700', ftlm: 'text-ftlm-green' });
  const barSelectCls = pickTheme(theme, {
    crt: 'bg-black border border-emerald-600 text-emerald-300',
    pride: 'bg-white border border-pink-300 text-purple-950',
    ftlm: 'bg-ftlm-cotton border border-ftlm-rule text-ftlm-ink'
  });

  const selectorBarHtml = `
    <div class="crt-box rounded p-3 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${barWrapCls}">
      <div class="flex items-center gap-2">
        <span class="text-xl">🧠</span>
        <div>
          <span class="text-[10px] uppercase font-bold ${barTagCls} block">${isCrt ? '&gt;_ MANAGERIAL_ANALYSIS_SCOPE' : 'MANAGERIAL ANALYSIS SCOPE'}</span>
          <span class="text-xs font-bold ${barTitleCls}">Filter Coaching Efficiency &amp; D'Ohs by Season</span>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <label class="text-xs font-bold uppercase ${barLabelCls}">${isCrt ? '&gt; ' : ''}SCOPE:</label>
        <select id="managerial-season-select" onchange="window.onManagerialSeasonChange(this.value)"
          class="${barSelectCls} text-xs p-1.5 rounded font-bold font-mono">
          ${seasonOptionsHtml}
        </select>
      </div>
    </div>
  `;

  // Preseason Mode for 2026 (when no lineups logged yet)
  if (is2026 && (!leaderboard || leaderboard.length === 0)) {
    const preWrapCls = pickTheme(theme, {
      crt: 'border-emerald-700 bg-black/90 font-mono',
      pride: 'cute-card font-sans',
      ftlm: 'border-ftlm-rule bg-ftlm-sheet font-mono'
    });
    const preTagCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-pink-600', ftlm: 'text-ftlm-brass' });
    const preHeadCls = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-purple-950', ftlm: 'text-ftlm-ink font-editorial' });
    const preBodyCls = pickTheme(theme, { crt: 'text-emerald-200/90', pride: 'text-purple-700', ftlm: 'text-ftlm-slate font-broadsheet' });
    const preHintCls = pickTheme(theme, { crt: 'text-amber-400', pride: 'text-pink-600 font-bold', ftlm: 'text-ftlm-green font-bold' });

    return `
      ${selectorBarHtml}
      <div class="crt-box rounded-2xl p-8 text-center ${preWrapCls} mb-6">
        <div class="text-3xl mb-2">🏈⏱️</div>
        <div class="text-xs ${preTagCls} font-bold uppercase tracking-widest mb-1">${isCrt ? '&gt;_ 2026_PRESEASON_MODE' : '2026 PRESEASON MODE'}</div>
        <h3 class="text-lg font-black ${preHeadCls}">2026 Regular Season Kicks Off Week 1!</h3>
        <p class="text-xs ${preBodyCls} mt-1 max-w-xl mx-auto leading-relaxed">
          Weekly player box scores, starter vs bench optimization, Coaching Efficiency ratings, and live D'Oh! blunder tracking will populate automatically as soon as Week 1 games conclude.
        </p>
        <p class="text-xs ${preHintCls} mt-3">
          💡 Select a completed season (e.g. 2024, 2025) or ALL-TIME from the selector above to explore historical manager IQ records!
        </p>
      </div>
    `;
  }

  if (!leaderboard || leaderboard.length === 0) {
    const emptyTagCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-purple-600', ftlm: 'text-ftlm-muted' });
    const emptyMsgCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-purple-950', ftlm: 'text-ftlm-ink' });
    return `
      ${selectorBarHtml}
      <div class="crt-box rounded p-8 text-center ${isPride ? 'font-sans' : 'font-mono'}">
        <div class="text-xs ${emptyTagCls} mb-1">${isCrt ? '&gt;_ NO_LINEUP_DATA_FOUND' : 'NO LINEUP DATA FOUND'}</div>
        <p class="text-sm ${emptyMsgCls} font-bold">No weekly lineup records found for this scope.</p>
      </div>
    `;
  }

  // Find the top D'Oh! blunder of the season
  const allDOhMoments = leaderboard
    .filter(m => m.mostPainfulDOh)
    .map(m => ({ ownerName: m.ownerName, ...m.mostPainfulDOh }))
    .sort((a, b) => b.netGain - a.netGain);

  const topDOh = allDOhMoments.length > 0 ? allDOhMoments[0] : null;

  let dOhSpotlightHtml = '';
  if (topDOh) {
    const yrLabel = topDOh.year ? `${topDOh.year} ` : '';
    const safeTopDOhOwner = (topDOh.ownerName || '').replace(/'/g, "\\'");
    const spotWrap = pickTheme(theme, {
      crt: 'border-2 border-red-500 bg-red-950/20 font-mono',
      pride: 'border-2 border-pink-400 bg-pink-50 font-sans',
      ftlm: 'border-2 border-ftlm-crimsonRule bg-ftlm-crimsonTint/60 font-mono'
    });
    const spotDivider = pickTheme(theme, { crt: 'border-red-800', pride: 'border-pink-200', ftlm: 'border-ftlm-crimsonRule/60' });
    const spotLabel = pickTheme(theme, { crt: 'text-red-400', pride: 'text-pink-700', ftlm: 'text-ftlm-crimson' });
    const spotTitle = pickTheme(theme, { crt: 'text-red-300 crt-glow', pride: 'text-purple-950', ftlm: 'text-ftlm-ink font-editorial' });
    const spotPill = pickTheme(theme, {
      crt: 'bg-red-950 text-red-300 border border-red-500',
      pride: 'bg-red-100 text-red-700 border border-red-300',
      ftlm: 'bg-ftlm-cotton text-ftlm-crimson border border-ftlm-crimsonRule'
    });
    const spotPara = pickTheme(theme, { crt: 'text-emerald-200', pride: 'text-purple-900', ftlm: 'text-ftlm-slate font-broadsheet' });
    const spotBenchHi = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-pink-600', ftlm: 'text-ftlm-green' });
    const spotMarginHi = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-purple-950', ftlm: 'text-ftlm-ink' });
    const spotStartHi = mode === 'ftlm' ? 'text-ftlm-crimson' : 'text-red-500';
    const tileCls = pickTheme(theme, {
      crt: 'bg-black/80 border border-emerald-900',
      pride: 'bg-white border border-pink-200 rounded-xl',
      ftlm: 'bg-ftlm-cotton border border-ftlm-rule'
    });
    const tileRedCls = pickTheme(theme, {
      crt: 'bg-black/80 border border-red-900',
      pride: 'bg-white border border-red-200 rounded-xl',
      ftlm: 'bg-ftlm-cotton border border-ftlm-crimsonRule'
    });
    const tileLabel = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });
    const tileSub = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-purple-600', ftlm: 'text-ftlm-muted' });
    const tileVal = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
    const tileBtn = pickTheme(theme, {
      crt: 'bg-red-950 hover:bg-red-900 border border-red-600 text-red-200 font-mono',
      pride: 'bg-red-100 hover:bg-red-200 border border-red-300 text-red-800 font-sans',
      ftlm: 'bg-ftlm-crimsonTint hover:bg-red-100 border border-ftlm-crimsonRule text-ftlm-crimson font-mono'
    });

    dOhSpotlightHtml = `
      <div class="crt-box rounded p-4 mb-6 ${spotWrap}">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b ${spotDivider} pb-2 mb-3">
          <div class="flex items-center gap-2">
            <span class="text-2xl">🤦‍♂️</span>
            <div>
              <span class="text-[10px] uppercase font-black tracking-widest ${spotLabel} block">THE D'OH! OF THE SEASON SPOTLIGHT</span>
              <h3 class="text-base font-black ${spotTitle}">${topDOh.ownerName}'s ${yrLabel}Week ${topDOh.week} Heartbreaker</h3>
            </div>
          </div>
          <span class="px-2.5 py-1 ${spotPill} font-bold rounded text-xs shadow-sm">
            +${topDOh.netGain} Net PF Left on Bench
          </span>
        </div>

        <p class="text-xs ${spotPara} leading-relaxed mb-3">
          Starting <span class="font-bold ${spotStartHi}">${topDOh.starter} (${topDOh.starterPoints} pts)</span> instead of benched <span class="font-bold ${spotBenchHi}">${topDOh.benchPlayer} (${topDOh.benchPoints} pts)</span> cost ${topDOh.ownerName} the matchup. A simple 1-player swap would have flipped the loss into a <span class="font-bold ${spotMarginHi}">+${topDOh.winMargin} pt victory</span>!
        </p>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs ${isPride ? 'font-sans' : 'font-mono'}">
          <div class="${tileCls} p-2 rounded">
            <span class="text-[10px] uppercase font-bold ${tileLabel} block">BENCHED MVP</span>
            <span class="font-black ${tileVal}">${topDOh.benchPlayer}</span>
            <span class="text-[10px] ${tileSub} block">${topDOh.benchPoints} pts</span>
          </div>
          <div class="${tileRedCls} p-2 rounded">
            <span class="text-[10px] uppercase font-bold ${spotStartHi} block">STARTED INSTEAD</span>
            <span class="font-black ${mode === 'ftlm' ? 'text-ftlm-crimson' : 'text-red-400'}">${topDOh.starter}</span>
            <span class="text-[10px] ${spotStartHi} block">${topDOh.starterPoints} pts</span>
          </div>
          <div class="${tileCls} p-2 rounded">
            <span class="text-[10px] uppercase font-bold ${tileLabel} block">DEFICIT NEEDED</span>
            <span class="font-black ${mode === 'ftlm' ? 'text-ftlm-brass' : 'text-amber-500'}">${topDOh.deficitNeeded} pts</span>
            <span class="text-[10px] ${tileSub} block">To Tie/Win</span>
          </div>
          <div class="${tileCls} p-2 rounded">
            <span class="text-[10px] uppercase font-bold ${tileLabel} block">WIN MARGIN MISSED</span>
            <span class="font-black ${tileVal}">+${topDOh.winMargin} pts</span>
            <span class="text-[10px] ${tileSub} block">Net Win Margin</span>
          </div>
        </div>

        <div class="mt-3 text-center">
          <button type="button" onclick="window.jumpToMatchup(${topDOh.year || (selectedSeason !== 'allTime' ? selectedSeason : 2025)}, ${topDOh.week}, '${safeTopDOhOwner}')" class="w-full sm:w-auto px-4 py-1.5 ${tileBtn} font-bold text-xs rounded transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm">
            <span>🏈 JUMP TO WEEK ${topDOh.week} MATCHUP &amp; ROSTERS</span>
            <span>➔</span>
          </button>
        </div>
      </div>
    `;
  }

  // Generate Leaderboard Table Rows
  const rowBorder = pickTheme(theme, {
    crt: 'border-emerald-950 hover:bg-emerald-950/30',
    pride: 'border-pink-100 hover:bg-pink-50/50',
    ftlm: 'border-ftlm-rowRule hover:bg-ftlm-hover/70'
  });
  const rankCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-pink-700', ftlm: 'text-ftlm-muted' });
  const ownerCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-purple-950', ftlm: 'text-ftlm-ink' });
  const teamSubCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-purple-500', ftlm: 'text-ftlm-muted' });
  const effCls = pickTheme(theme, { crt: 'font-mono text-emerald-300', pride: 'text-pink-700', ftlm: 'font-mono text-ftlm-green' });
  const pfCls = pickTheme(theme, { crt: 'font-mono text-emerald-400', pride: 'font-sans text-purple-900', ftlm: 'font-mono text-ftlm-ink' });
  const benchCls = pickTheme(theme, { crt: 'font-mono text-amber-400', pride: 'font-sans text-amber-700', ftlm: 'font-mono text-ftlm-brass' });
  const dohPillCls = pickTheme(theme, {
    crt: 'bg-red-950 text-red-400 border border-red-700',
    pride: 'bg-red-100 text-red-700 border border-red-300',
    ftlm: 'bg-ftlm-crimsonTint text-ftlm-crimson border border-ftlm-crimsonRule'
  });
  const zeroCls = pickTheme(theme, { crt: 'text-emerald-700', pride: 'text-purple-400', ftlm: 'text-ftlm-muted' });

  const tableRowsHtml = (leaderboard || []).map((m, idx) => {
    return `
      <tr class="border-b ${rowBorder} transition-colors text-xs">
        <td class="p-2.5 text-center font-bold ${rankCls}">${idx + 1}</td>
        <td class="p-2.5 font-bold">
          <span class="${ownerCls}">${m.ownerName}</span>
          ${m.teamName ? `<span class="block text-[10px] ${teamSubCls} font-normal">${m.teamName}</span>` : ''}
        </td>
        <td class="p-2.5 text-center font-bold ${effCls}">${m.coachingEfficiency}%</td>
        <td class="p-2.5 text-center ${pfCls}">${m.actualPF}</td>
        <td class="p-2.5 text-center ${pfCls}">${m.optimalPF}</td>
        <td class="p-2.5 text-center ${benchCls}">${m.pointsLeftOnBench}</td>
        <td class="p-2.5 text-center">
          ${m.dOhs > 0 ? `
            <span class="px-2 py-0.5 rounded font-black text-[11px] ${dohPillCls}">
              🤦‍♂️ ${m.dOhs}
            </span>
          ` : `
            <span class="text-[10px] ${zeroCls}">0</span>
          `}
        </td>
      </tr>
    `;
  }).join('');

  const mainCardCls = pickTheme(theme, {
    crt: 'border-emerald-700 bg-black/80 font-mono text-emerald-300',
    pride: 'border-pink-300 bg-white font-sans text-purple-950',
    ftlm: 'border-ftlm-rule bg-ftlm-sheet font-mono text-ftlm-ink'
  });
  const headDivCls = pickTheme(theme, { crt: 'border-emerald-800', pride: 'border-pink-200', ftlm: 'border-ftlm-rule' });
  const headingCls = pickTheme(theme, {
    crt: 'text-amber-400 font-mono',
    pride: 'text-pink-700 font-fredoka',
    ftlm: 'text-ftlm-ink font-editorial'
  });
  const subTxtCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-purple-700', ftlm: 'text-ftlm-slate font-broadsheet' });
  const selLblCls = pickTheme(theme, { crt: 'text-emerald-400 font-mono', pride: 'text-pink-700 font-fredoka', ftlm: 'text-ftlm-green font-mono' });
  const selCls = pickTheme(theme, {
    crt: 'bg-emerald-950 text-emerald-300 border border-emerald-600 font-mono',
    pride: 'bg-pink-50 text-purple-950 border border-pink-300 font-fredoka',
    ftlm: 'bg-ftlm-cotton text-ftlm-ink border border-ftlm-rule font-mono'
  });

  const bestCard = pickTheme(theme, { crt: 'bg-emerald-950/40 border-emerald-800', pride: 'bg-pink-50 border-pink-200', ftlm: 'bg-ftlm-greenTint border-ftlm-greenRule' });
  const dohCard = pickTheme(theme, { crt: 'bg-emerald-950/40 border-emerald-800', pride: 'bg-purple-50 border-purple-200', ftlm: 'bg-ftlm-crimsonTint border-ftlm-crimsonRule' });
  const benchCard = pickTheme(theme, { crt: 'bg-emerald-950/40 border-emerald-800', pride: 'bg-cyan-50 border-cyan-200', ftlm: 'bg-ftlm-brassTint border-ftlm-brassRule' });
  const kpiValGreen = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-purple-950', ftlm: 'text-ftlm-green font-editorial' });
  const kpiSubGreen = pickTheme(theme, { crt: 'text-amber-400 font-mono', pride: 'text-pink-700', ftlm: 'text-ftlm-green font-mono' });
  const kpiValRed = pickTheme(theme, { crt: 'text-red-400 crt-glow', pride: 'text-purple-950', ftlm: 'text-ftlm-crimson font-editorial' });
  const kpiSubRed = mode === 'ftlm' ? 'text-ftlm-crimson font-mono' : 'text-red-500 font-mono';
  const kpiValCyan = pickTheme(theme, { crt: 'text-cyan-300 crt-glow', pride: 'text-purple-950', ftlm: 'text-ftlm-brass font-editorial' });
  const kpiSubCyan = pickTheme(theme, { crt: 'text-cyan-400 font-mono', pride: 'text-cyan-700', ftlm: 'text-ftlm-brass font-mono' });
  const theadCls = pickTheme(theme, {
    crt: 'border-emerald-800 bg-emerald-950/60 text-emerald-400 font-mono',
    pride: 'border-pink-200 bg-pink-100 text-pink-700 font-fredoka',
    ftlm: 'border-ftlm-rule bg-ftlm-header text-ftlm-green font-mono'
  });

  const bestLabel = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-pink-600', ftlm: 'text-ftlm-green' });
  const dohLabel = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-pink-600', ftlm: 'text-ftlm-crimson' });
  const benchLabel = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-cyan-700', ftlm: 'text-ftlm-brass' });

  const sortedDoh = [...leaderboard].sort((a, b) => b.dOhs - a.dOhs);
  const sortedBench = [...leaderboard].sort((a, b) => b.pointsLeftOnBench - a.pointsLeftOnBench);

  return `
    <div class="crt-box rounded-xl p-4 sm:p-6 border ${mainCardCls}">
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 border-b ${headDivCls} pb-4">
        <div>
          <h3 class="text-lg font-black ${headingCls} flex items-center gap-2">
            <span>🧠 ${isCrt ? 'MANAGERIAL_PROWESS &amp; BEST BALL LEADERBOARD' : 'MANAGERIAL PROWESS &amp; BEST BALL LEADERBOARD'}</span>
          </h3>
          <p class="text-xs ${subTxtCls} mt-0.5">
            Who sets the sharpest lineups vs who leaves wins on the bench.
          </p>
        </div>
        <div class="flex items-center gap-2 self-stretch sm:self-auto">
          <span class="text-xs font-bold ${selLblCls}">SEASON:</span>
          <select id="managerial-season-select" onchange="window.onManagerialSeasonChange(this.value)" class="px-3 py-1.5 rounded text-xs font-bold cursor-pointer ${selCls}">
            ${seasonOptionsHtml}
          </select>
        </div>
      </div>

      ${dOhSpotlightHtml}

      <!-- Top Summary Highlights -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        <div class="p-3 rounded-lg border ${bestCard}">
          <span class="text-[10px] font-bold uppercase ${bestLabel} block mb-1">🎯 BEST COACH</span>
          <div class="text-sm font-black ${kpiValGreen}">${leaderboard[0]?.ownerName || '-'}</div>
          <div class="text-xs font-bold ${kpiSubGreen}">${leaderboard[0]?.coachingEfficiency || 0}% Accuracy</div>
        </div>

        <div class="p-3 rounded-lg border ${dohCard}">
          <span class="text-[10px] font-bold uppercase ${dohLabel} block mb-1">🤦‍♂️ MOST D'OH! BLUNDERS</span>
          <div class="text-sm font-black ${kpiValRed}">
            ${sortedDoh[0]?.ownerName || '-'}
          </div>
          <div class="text-xs font-bold ${kpiSubRed}">
            ${sortedDoh[0]?.dOhs || 0} Costly Losses
          </div>
        </div>

        <div class="p-3 rounded-lg border ${benchCard}">
          <span class="text-[10px] font-bold uppercase ${benchLabel} block mb-1">💤 BENCHED POINTS LEADER</span>
          <div class="text-sm font-black ${kpiValCyan}">
            ${sortedBench[0]?.ownerName || '-'}
          </div>
          <div class="text-xs font-bold ${kpiSubCyan}">
            ${sortedBench[0]?.pointsLeftOnBench || 0} Pts Left on Bench
          </div>
        </div>
      </div>

      <!-- Leaderboard Table -->
      <div class="overflow-x-auto">
        <table class="w-full text-left border-collapse">
          <thead>
            <tr class="border-b ${theadCls} text-[11px]">
              <th class="p-2.5 text-center">#</th>
              <th class="p-2.5">MANAGER</th>
              <th class="p-2.5 text-center">🧠 EFFICIENCY</th>
              <th class="p-2.5 text-center">ACTUAL PF</th>
              <th class="p-2.5 text-center">OPTIMAL PF</th>
              <th class="p-2.5 text-center">BENCHED PTS</th>
              <th class="p-2.5 text-center">🤦‍♂️ D'OH!</th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/**
 * Rank weights for fantasy football roster slots
 */
function getStarterSlotRank(slot = '', pos = '') {
  const s = String(slot || '').toUpperCase().trim();
  const p = String(pos || '').toUpperCase().trim();

  if (s === 'QB' || p === 'QB') return 10;
  if (s.startsWith('RB') || (p === 'RB' && !s.includes('FLEX') && !s.includes('W/R'))) return 20;
  if (s.startsWith('WR') || (p === 'WR' && !s.includes('FLEX') && !s.includes('W/R'))) return 30;
  if (s.startsWith('TE') || (p === 'TE' && !s.includes('FLEX') && !s.includes('W/R'))) return 40;
  if (s.includes('FLEX') || s.includes('W/R/T') || s.includes('W/R') || s.includes('W/T') || s.includes('R/W/T') || s === 'FLX') return 50;
  if (s === 'K' || p === 'K' || s.startsWith('PK')) return 60;
  if (s.includes('DEF') || s.includes('D/ST') || s.includes('DST') || p.includes('DEF') || p.includes('DST')) return 70;
  return 80;
}

/**
 * Builds HTML for an expandable Matchup Lineup Card showing starters, bench, and optimal tags
 */
export function buildMatchupLineupCardHtml({ matchup, theme = CRT_THEME }) {
  if (!matchup) return '';
  const mode = resolveThemeMode(theme);
  const isPride = mode === 'pride';

  function renderTeamRoster(team) {
    if (!team) return '';
    // Compute optimal lineup from all available players on this team
    const allPlayers = [...(team.starters || []), ...(team.bench || [])];
    const { optimalStarters } = computeOptimalLineup(allPlayers);
    const optPlayerNames = new Set(optimalStarters.map(p => (p.player || p.playerName || '').trim().toLowerCase()));

    // Sort starters: QB, RBs, WRs, TEs, FLEXs, K, D/ST, then points desc
    const sortedStarters = [...(team.starters || [])].sort((a, b) => {
      const rA = getStarterSlotRank(a.slot, a.position || a.normPos);
      const rB = getStarterSlotRank(b.slot, b.position || b.normPos);
      if (rA !== rB) return rA - rB;
      return Number(b.points || 0) - Number(a.points || 0);
    });

    // Sort bench: Missed optimal players first, then points desc
    const sortedBench = [...(team.bench || [])].sort((a, b) => {
      const nameA = (a.player || a.playerName || '').trim().toLowerCase();
      const nameB = (b.player || b.playerName || '').trim().toLowerCase();
      const isMissedA = optPlayerNames.has(nameA) || a.isOptimal ? 1 : 0;
      const isMissedB = optPlayerNames.has(nameB) || b.isOptimal ? 1 : 0;
      if (isMissedA !== isMissedB) return isMissedB - isMissedA;
      return Number(b.points || 0) - Number(a.points || 0);
    });

    const rowStBorder = pickTheme(theme, { crt: 'border-emerald-950/60', pride: 'border-pink-100', ftlm: 'border-ftlm-rowRule' });
    const slotStCls = pickTheme(theme, { crt: 'bg-emerald-900 text-emerald-300', pride: 'bg-pink-100 text-pink-700', ftlm: 'bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule' });
    const nameStCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-purple-950', ftlm: 'text-ftlm-ink' });
    const nflStCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-purple-500', ftlm: 'text-ftlm-muted' });
    const optTagCls = pickTheme(theme, { crt: 'bg-emerald-950 text-emerald-300 border border-emerald-500', pride: 'bg-emerald-100 text-emerald-800 border border-emerald-300', ftlm: 'bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule' });
    const ptsStCls = pickTheme(theme, { crt: 'text-emerald-300 font-mono', pride: 'text-purple-900', ftlm: 'text-ftlm-green font-mono' });

    let startersHtml = '';
    sortedStarters.forEach(p => {
      const pName = p.player || p.playerName || 'Unknown Player';
      const isOpt = optPlayerNames.has(pName.trim().toLowerCase()) || p.isOptimal;
      startersHtml += `
        <div class="flex justify-between items-center py-1.5 border-b ${rowStBorder} text-xs">
          <div class="flex items-center gap-2 truncate">
            <span class="px-1.5 py-0.5 rounded text-[9px] font-bold ${slotStCls}">${p.slot || 'STARTER'}</span>
            <span class="font-bold ${nameStCls} truncate">${pName}</span>
            <span class="text-[10px] ${nflStCls}">${p.nflTeam || ''}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${isOpt ? `<span class="text-[9px] px-1.5 py-0.5 rounded font-black ${optTagCls}">⭐ OPT</span>` : ''}
            <span class="font-bold ${ptsStCls}">${Number(p.points || 0).toFixed(1)}</span>
          </div>
        </div>
      `;
    });

    const rowBnBorder = pickTheme(theme, { crt: 'border-emerald-950/40', pride: 'border-pink-50', ftlm: 'border-ftlm-rowRule' });
    const slotBnCls = pickTheme(theme, { crt: 'bg-black text-emerald-600 border border-emerald-900', pride: 'bg-slate-100 text-slate-700', ftlm: 'bg-ftlm-sheet text-ftlm-muted border border-ftlm-rule' });
    const nameBnCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-purple-800', ftlm: 'text-ftlm-slate' });
    const nflBnCls = pickTheme(theme, { crt: 'text-emerald-700', pride: 'text-purple-400', ftlm: 'text-ftlm-muted' });
    const missedCls = pickTheme(theme, { crt: 'bg-red-950 text-red-300 border border-red-500 animate-pulse', pride: 'bg-red-100 text-red-700 border border-red-300 font-bold', ftlm: 'bg-ftlm-crimsonTint text-ftlm-crimson border border-ftlm-crimsonRule font-bold' });
    const ptsBnCls = pickTheme(theme, { crt: 'text-emerald-500 font-mono', pride: 'text-purple-700', ftlm: 'text-ftlm-muted font-mono' });

    let benchHtml = '';
    sortedBench.forEach(p => {
      const pName = p.player || p.playerName || 'Unknown Player';
      const isMissed = optPlayerNames.has(pName.trim().toLowerCase()) || p.isOptimal;
      benchHtml += `
        <div class="flex justify-between items-center py-1.5 border-b ${rowBnBorder} text-xs opacity-90">
          <div class="flex items-center gap-2 truncate">
            <span class="px-1.5 py-0.5 rounded text-[9px] font-bold ${slotBnCls}">${p.slot || 'BN'}</span>
            <span class="${nameBnCls} truncate">${pName}</span>
            <span class="text-[10px] ${nflBnCls}">${p.nflTeam || ''}</span>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            ${isMissed ? `<span class="text-[9px] px-1.5 py-0.5 rounded font-black ${missedCls}">⚠️ MISSED</span>` : ''}
            <span class="font-bold ${ptsBnCls}">${Number(p.points || 0).toFixed(1)}</span>
          </div>
        </div>
      `;
    });

    const dOhBanCls = pickTheme(theme, {
      crt: 'bg-red-950/40 border-red-600 text-red-300',
      pride: 'bg-red-50 border-red-300 text-red-700',
      ftlm: 'bg-ftlm-crimsonTint border-ftlm-crimsonRule text-ftlm-crimson'
    });
    const dOhBanner = team.dOhOccurred && team.dOhDetails ? `
      <div class="p-2 mb-2 rounded border ${dOhBanCls} text-xs">
        🤦‍♂️ <span class="font-bold">D'OH! MOMENT:</span> Starting <b>${team.dOhDetails.starter} (${team.dOhDetails.starterPoints} pts)</b> over <b>${team.dOhDetails.benchPlayer} (${team.dOhDetails.benchPoints} pts)</b> cost this matchup!
      </div>
    ` : '';

    const rosterBoxCls = pickTheme(theme, { crt: 'bg-black/90 border border-emerald-800', pride: 'bg-white border border-pink-200', ftlm: 'bg-ftlm-cotton border border-ftlm-rule' });
    const rosterHdrBdr = pickTheme(theme, { crt: 'border-emerald-800', pride: 'border-pink-200', ftlm: 'border-ftlm-rule' });
    const rosterTmCls = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-purple-950', ftlm: 'text-ftlm-ink font-editorial' });
    const rosterOwnCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-pink-600', ftlm: 'text-ftlm-green' });
    const rosterScrCls = pickTheme(theme, { crt: 'text-emerald-300 font-mono', pride: 'text-pink-700', ftlm: 'text-ftlm-green font-mono' });
    const rosterOptCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-purple-600', ftlm: 'text-ftlm-muted font-mono' });
    const stSecCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-purple-700', ftlm: 'text-ftlm-green' });
    const bnSecCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-purple-500', ftlm: 'text-ftlm-muted' });

    return `
      <div class="${rosterBoxCls} p-3 rounded-xl shadow-sm">
        <div class="border-b ${rosterHdrBdr} pb-2 mb-2 flex justify-between items-center">
          <div>
            <h4 class="font-black text-sm ${rosterTmCls}">${team.teamName}</h4>
            <span class="text-[10px] ${rosterOwnCls} font-bold">${team.ownerName}</span>
          </div>
          <div class="text-right">
            <span class="text-lg font-black ${rosterScrCls}">${team.actualScore.toFixed(1)}</span>
            <span class="text-[10px] ${rosterOptCls} block">Optimal: ${team.optimalScore.toFixed(1)} (${team.coachingEfficiency}%)</span>
          </div>
        </div>

        ${dOhBanner}

        <div class="mb-3">
          <span class="text-[10px] font-bold uppercase ${stSecCls} block mb-1">STARTERS</span>
          ${startersHtml}
        </div>

        <div>
          <span class="text-[10px] font-bold uppercase ${bnSecCls} block mb-1">BENCH</span>
          ${benchHtml}
        </div>
      </div>
    `;
  }

  const cardWrapCls = pickTheme(theme, {
    crt: 'border-emerald-700 font-mono',
    pride: 'border-pink-300 font-sans',
    ftlm: 'border-ftlm-rule bg-ftlm-sheet font-mono'
  });
  const cardHdrCls = pickTheme(theme, { crt: 'border-emerald-800', pride: 'border-pink-200', ftlm: 'border-ftlm-rule' });
  const cardTitleCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
  const cardMarginCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });

  return `
    <div class="crt-box rounded p-4 mb-4 ${cardWrapCls}">
      <div class="flex justify-between items-center border-b ${cardHdrCls} pb-2 mb-3">
        <span class="font-bold text-xs ${cardTitleCls} uppercase">Week ${matchup.week} Lineup Box Score</span>
        <span class="text-xs ${cardMarginCls}">Margin: ${matchup.margin} pts</span>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${renderTeamRoster(matchup.homeTeam)}
        ${renderTeamRoster(matchup.awayTeam)}
      </div>
    </div>
  `;
}
