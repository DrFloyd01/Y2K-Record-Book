/**
 * Franchise & Manager Profile Component Renderers
 */
import { CRT_THEME, pickTheme, resolveThemeMode } from '../theme/theme.js';

/**
 * Builds HTML for a manager's career franchise profile
/**
 * Format finish rank with medals/ordinals
 */
export function formatFinishRank(r) {
  if (r === undefined || r === null || r === '-' || r === '') return '-';
  const num = parseInt(r, 10);
  if (isNaN(num)) return r;
  if (num === 1) return '🥇 1st';
  if (num === 2) return '🥈 2nd';
  if (num === 3) return '🥉 3rd';
  const lastDigit = num % 10;
  const lastTwo = num % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${num}th`;
  if (lastDigit === 1) return `${num}st`;
  if (lastDigit === 2) return `${num}nd`;
  if (lastDigit === 3) return `${num}rd`;
  return `${num}th`;
}

/**
 * Determines whether a season has concluded (games played, playoffs complete, champion crowned)
 */
export function isConcludedSeason(yr, seasonData = {}, championships = []) {
  if (parseInt(yr, 10) >= 2026) {
    const sData = seasonData ? (seasonData[yr] || seasonData[String(yr)]) : null;
    const champ = (championships || []).find(c => String(c.seasonYear) === String(yr));
    const hasChamp = Boolean(champ && (champ.firstOwner || champ.firstTeam));
    const hasGames = Boolean(sData && sData.standings && sData.standings.some(s => (s.wins || 0) + (s.losses || 0) > 0));
    const hasPlayoffs = Boolean(sData && sData.playoffMatchups && sData.playoffMatchups.length > 0);
    return Boolean(hasChamp && hasGames && hasPlayoffs);
  }
  return true;
}

/**
 * Checks if a matchup owner matches a target manager (handling aliases like Javier)
 */
export function matchesOwner(matchupOwner, targetOwner) {
  if (!matchupOwner || !targetOwner) return false;
  if (matchupOwner === targetOwner) return true;
  if (targetOwner === 'Javier' && (matchupOwner === 'The Big Dongler' || matchupOwner === 'Javier Benjamin')) return true;
  return false;
}

/**
 * Checks if an owner made the playoffs in a given season
 */
export function hasMadePlayoffs(entry) {
  if (!entry) return false;
  if (entry.playoffRecord && entry.playoffRecord !== '0-0' && entry.playoffRecord !== '-') return true;
  if ((entry.playoffWins || 0) + (entry.playoffLosses || 0) > 0) return true;
  return false;
}

/**
 * /**
 * Computes manager regular season form (WLWL...) across all active and concluded seasons
 * Sorted in reverse chronological order (newest to oldest)
 */
export function computeManagerSeasonForm({
  owner,
  seasons = [],
  seasonData = {},
  allMatchups = [],
  championships = [],
  allTimeStandings = []
}) {
  if (!owner) return [];
  const st = (allTimeStandings || []).find(s => s.ownerName === owner);
  const sortedYears = [...seasons].map(Number).sort((a, b) => b - a);
  const results = [];

  sortedYears.forEach(yrNum => {
    const yrMatchups = (allMatchups || []).filter(m => {
      const mYr = Number(m.seasonYear || m.year);
      const isReg = !m.isPlayoff;
      const isOwner = matchesOwner(m.homeOwner, owner) || matchesOwner(m.awayOwner, owner);
      return mYr === yrNum && isReg && isOwner;
    }).sort((a, b) => Number(a.weekNumber || a.week) - Number(b.weekNumber || b.week));

    if (yrMatchups.length === 0) return;

    let w = 0, l = 0, t = 0;
    const games = [];

    yrMatchups.forEach(m => {
      const isHome = matchesOwner(m.homeOwner, owner);
      const myScore = parseFloat(isHome ? m.homeScore : m.awayScore) || 0;
      const oppScore = parseFloat(isHome ? m.awayScore : m.homeScore) || 0;
      const oppOwner = isHome ? m.awayOwner : m.homeOwner;
      const oppTeam = isHome ? m.awayTeam : m.homeTeam;
      const wk = Number(m.weekNumber || m.week);

      // Only count completed matchups where both scores > 0 and winner is not TBD
      if (myScore <= 0 || oppScore <= 0 || m.winner === 'TBD') return;

      let res = 'T';
      if (myScore > oppScore) { res = 'W'; w++; }
      else if (myScore < oppScore) { res = 'L'; l++; }
      else { t++; }

      games.push({
        week: wk,
        oppOwner,
        oppTeam,
        score: myScore,
        oppScore,
        result: res,
        margin: parseFloat((myScore - oppScore).toFixed(2))
      });
    });

    if (games.length === 0) return;

    const isCurrent = !isConcludedSeason(yrNum, seasonData, championships);
    const sData = seasonData ? (seasonData[yrNum] || seasonData[String(yrNum)]) : null;
    let finalRank = null;
    let isChampion = false;

    if (sData && sData.standings) {
      const entry = sData.standings.find(s => s.ownerName === owner || (owner === 'Javier' && (s.ownerName === 'The Big Dongler' || s.ownerName === 'Javier Benjamin')));
      if (entry) {
        finalRank = entry.rank;
        if (st && st.finishes) {
          for (const bin of Object.values(st.finishes)) {
            if (Array.isArray(bin)) {
              const found = bin.find(f => Number(f.year) === yrNum);
              if (found && found.rank !== undefined) {
                finalRank = found.rank;
                break;
              }
            }
          }
        }
        const champObj = (championships || []).find(c => Number(c.seasonYear) === yrNum);
        isChampion = Boolean(finalRank === 1 || (champObj && (champObj.firstOwner === owner || (owner === 'Javier' && champObj.firstOwner === 'The Big Dongler'))));
      }
    }

    results.push({
      year: yrNum,
      isCurrent,
      wins: w,
      losses: l,
      ties: t,
      record: `${w}-${l}${t > 0 ? `-${t}` : ''}`,
      finalRank,
      isChampion,
      formStr: games.map(g => g.result).join(''),
      games
    });
  });

  return results;
}

/**
 * Builds HTML for the stacked single-column regular season form history
 */
export function buildSeasonFormHistoryHtml(seasonForms = [], theme = CRT_THEME, owner = '') {
  if (!seasonForms || seasonForms.length === 0) return '';
  const mode = resolveThemeMode(theme);
  const isCrt = mode === 'crt';
  const isPride = mode === 'pride';
  const safeOwner = (owner || '').replace(/'/g, "\\'");

  const actBadgeCls = pickTheme(theme, {
    crt: 'bg-cyan-950 text-cyan-300 border-cyan-500',
    pride: 'bg-sky-100 text-sky-800 border-sky-300',
    ftlm: 'bg-ftlm-greenTint text-ftlm-green border-ftlm-greenRule'
  });
  const yrBadgeCls = pickTheme(theme, {
    crt: 'bg-black text-emerald-300 border-emerald-800 font-mono',
    pride: 'bg-pink-50 text-pink-700 border-pink-200 font-fredoka',
    ftlm: 'bg-ftlm-cotton text-ftlm-ink border-ftlm-rule font-mono'
  });
  const champBadgeCls = pickTheme(theme, {
    crt: 'bg-amber-950 border-amber-500 text-amber-300',
    pride: 'bg-amber-100 border-amber-300 text-amber-800',
    ftlm: 'bg-ftlm-brassTint border-ftlm-brassRule text-ftlm-brass'
  });
  const rankSpanCls = pickTheme(theme, {
    crt: 'text-emerald-400 font-mono',
    pride: 'text-purple-700 font-sans',
    ftlm: 'text-ftlm-slate font-mono'
  });
  const actSpanCls = pickTheme(theme, { crt: 'text-cyan-400', pride: 'text-sky-600', ftlm: 'text-ftlm-green' });
  const popWrapCls = pickTheme(theme, {
    crt: 'bg-black text-sky-300 border-emerald-500 font-mono',
    pride: 'bg-white text-purple-950 border-sky-400 font-sans',
    ftlm: 'bg-ftlm-cotton text-ftlm-ink border-2 border-ftlm-green font-mono'
  });
  const popHeadCls = pickTheme(theme, {
    crt: 'border-emerald-900 text-emerald-400',
    pride: 'border-pink-200 text-pink-700',
    ftlm: 'border-ftlm-rule text-ftlm-green'
  });
  const popJumpCls = pickTheme(theme, { crt: 'text-amber-400', pride: 'text-pink-600', ftlm: 'text-ftlm-green' });
  const rowBg = pickTheme(theme, {
    crt: 'bg-black/75 border-emerald-900/80 hover:border-emerald-700',
    pride: 'bg-pink-50/40 border-pink-200 hover:border-pink-300',
    ftlm: 'bg-ftlm-cotton border-ftlm-rule hover:border-ftlm-green'
  });
  const recCls = pickTheme(theme, {
    crt: 'text-emerald-300 font-mono',
    pride: 'text-purple-950 font-sans',
    ftlm: 'text-ftlm-ink font-mono'
  });

  const rowsHtml = seasonForms.map((s, seasonIdx) => {
    const isCurrent = s.isCurrent;
    const yearBadge = isCurrent
      ? `<span class="px-2 py-0.5 rounded text-[10px] font-black border ${actBadgeCls} tracking-wider uppercase">2026 ACTIVE</span>`
      : `<span class="px-2 py-0.5 rounded text-[10px] font-black border ${yrBadgeCls}">${s.year}</span>`;

    let rankBadge = '';
    if (s.isChampion) {
      rankBadge = `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold border ${champBadgeCls}">🏆 1st</span>`;
    } else if (s.finalRank) {
      const formatted = formatFinishRank(s.finalRank);
      rankBadge = `<span class="text-xs font-bold ${rankSpanCls}">${formatted}</span>`;
    } else if (isCurrent) {
      rankBadge = `<span class="text-[10px] font-bold ${actSpanCls}">⚡ Active</span>`;
    }

    const totalGames = s.games.length;
    const badgesHtml = s.games.map((g, gIdx) => {
      const isWin = g.result === 'W';
      const isLoss = g.result === 'L';
      const diffStr = g.margin > 0 ? `+${g.margin.toFixed(1)}` : `${g.margin.toFixed(1)}`;
      const safeOpp = (g.oppOwner || '').replace(/'/g, "\\'");

      const badgeColor = isCrt
        ? (isWin ? 'bg-emerald-950 text-emerald-300 border-emerald-500 hover:bg-emerald-900' : (isLoss ? 'bg-rose-950 text-rose-300 border-rose-700 hover:bg-rose-900' : 'bg-amber-950 text-amber-300 border-amber-600 hover:bg-amber-900'))
        : (isPride
            ? (isWin ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200' : (isLoss ? 'bg-rose-100 text-rose-700 border-rose-300 hover:bg-rose-200' : 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200'))
            : (isWin ? 'bg-ftlm-greenTint text-ftlm-green border-ftlm-greenRule hover:bg-ftlm-greenSoft' : (isLoss ? 'bg-ftlm-crimsonTint text-ftlm-crimson border-ftlm-crimsonRule hover:bg-red-100' : 'bg-ftlm-brassTint text-ftlm-brass border-ftlm-brassRule hover:bg-amber-100')));

      const posClass = gIdx < 3 ? ' tooltip-content-left' : (gIdx >= totalGames - 3 ? ' tooltip-content-right' : '');
      const vertClass = seasonIdx < 2 ? ' tooltip-content-bottom' : '';

      return `
        <div class="tooltip-trigger inline-block relative">
          <button type="button" onclick="event.stopPropagation(); window.jumpToMatchup && window.jumpToMatchup(${s.year}, ${g.week}, '${safeOwner}', '${safeOpp}')" class="w-6 h-6 rounded text-[10px] font-bold flex items-center justify-center border transition-all hover:scale-110 cursor-pointer shadow-sm ${badgeColor}" title="${s.year} Week ${g.week}: ${g.result} vs ${g.oppOwner} (${g.score.toFixed(1)} - ${g.oppScore.toFixed(1)}, ${diffStr}) - Click for box score">
            ${g.result}
          </button>
          <div class="tooltip-content${posClass}${vertClass} p-2 ${popWrapCls} rounded border text-xs shadow-2xl min-w-[200px] text-left z-50 pointer-events-none">
            <div class="font-bold flex items-center justify-between border-b ${popHeadCls} pb-1 mb-1">
              <span>Week ${g.week} • ${g.result === 'W' ? 'Win' : (g.result === 'L' ? 'Loss' : 'Tie')}</span>
              <span class="font-mono text-[10px]">${diffStr}</span>
            </div>
            <div class="text-[11px]">vs <span class="font-semibold">${g.oppOwner}</span> <span class="text-[9px] opacity-75">(${g.oppTeam || ''})</span></div>
            <div class="text-[10px] opacity-80 font-mono mt-0.5">${g.score.toFixed(1)} – ${g.oppScore.toFixed(1)}</div>
            <div class="mt-1 text-[9px] ${popJumpCls} font-bold">➔ Click for box score</div>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="p-2.5 rounded border transition-all ${rowBg} flex flex-col md:flex-row md:items-center justify-between gap-2.5">
        <div class="flex items-center gap-2.5 shrink-0 min-w-[210px]">
          ${yearBadge}
          <span class="font-extrabold text-sm ${recCls}">${s.record}</span>
          ${rankBadge}
        </div>
        <div class="flex items-center gap-1 sm:gap-1.5 flex-wrap">
          ${badgesHtml}
        </div>
      </div>
    `;
  }).join('');

  const boxWrapCls = pickTheme(theme, {
    crt: 'bg-black/90 border-emerald-500 font-mono shadow-lg',
    pride: 'bg-white border-pink-300 font-sans shadow-md',
    ftlm: 'bg-ftlm-sheet border-ftlm-rule font-mono shadow-sm'
  });
  const hdrDivCls = pickTheme(theme, { crt: 'border-emerald-800', pride: 'border-pink-200', ftlm: 'border-ftlm-rule' });
  const hdrKickerCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-pink-600', ftlm: 'text-ftlm-brass' });
  const hdrTitleCls = pickTheme(theme, { crt: 'text-emerald-300 crt-glow', pride: 'text-pink-700 font-fredoka', ftlm: 'text-ftlm-ink font-editorial' });
  const hdrHintCls = pickTheme(theme, { crt: 'text-emerald-400 font-mono', pride: 'text-purple-600 font-sans', ftlm: 'text-ftlm-muted font-mono' });

  return `
    <div class="crt-box rounded p-4 mb-6 ${boxWrapCls}">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b ${hdrDivCls} pb-2.5 mb-3">
        <div>
          <span class="text-[10px] ${hdrKickerCls} font-bold uppercase tracking-widest block">${pickTheme(theme, { crt: '&gt;_ SEASON_FORM_HISTORY // REGULAR_SEASON_GAME_LOG', pride: 'SEASON_FORM_HISTORY // REGULAR_SEASON_GAME_LOG', ftlm: 'SEASON FORM HISTORY // REGULAR SEASON GAME LOG' })}</span>
          <h3 class="text-base font-black ${hdrTitleCls} mt-0.5">Regular Season Form &amp; Weekly Matchup Log</h3>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-[10px] opacity-75 ${hdrHintCls}">Hover for scores &amp; margins • Click to jump</span>
        </div>
      </div>

      <div class="space-y-2">
        ${rowsHtml}
      </div>
    </div>
  `;
}

/**
 * Builds HTML for a manager's career franchise profile
 */
export function buildFranchiseProfileHtml({
  owner,
  allTimeStandings = [],
  seasons = [],
  seasonData = {},
  draftProfiles = {},
  championships = [],
  theme = CRT_THEME,
  allMatchups = []
}) {
  if (!owner) return '';
  const mode = resolveThemeMode(theme);
  const isCrt = mode === 'crt';
  const isPride = mode === 'pride';
  const isFtlm = mode === 'ftlm';

  const st = allTimeStandings.find(s => s.ownerName === owner);
  if (!st) return '';

  const seasonForms = computeManagerSeasonForm({
    owner,
    seasons,
    seasonData,
    allMatchups,
    championships,
    allTimeStandings
  });
  const seasonFormHistoryHtml = buildSeasonFormHistoryHtml(seasonForms, theme, owner);

  const scCount = st.championships ? (st.championships.scoringTitles || 0) : 0;
  const c = st.championships || {};

  let teamNames = [];
  seasons.forEach(yr => {
    if (!isConcludedSeason(yr, seasonData, championships)) return;
    const sData = seasonData[yr];
    if (sData && sData.standings) {
      const entry = sData.standings.find(s => s.ownerName === owner || (owner === 'Javier' && (s.ownerName === 'The Big Dongler' || s.ownerName === 'Javier Benjamin')));
      if (entry) {
        // Resolve true finish rank from allTimeStandings.finishes as ultimate source of truth
        let finishRank = entry.rank;
        if (st && st.finishes) {
          for (const bin of Object.values(st.finishes)) {
            if (Array.isArray(bin)) {
              const found = bin.find(f => String(f.year) === String(yr));
              if (found && found.rank !== undefined) {
                finishRank = found.rank;
                break;
              }
            }
          }
        }

        const pRec = entry.playoffRecord || (entry.playoffWins !== undefined ? `${entry.playoffWins}-${entry.playoffLosses}` : '-');

        // Accolades calculations for season yr
        const standings = sData.standings;
        const champObj = (championships || []).find(c => String(c.seasonYear) === String(yr));

        const maxPF = Math.max(...standings.map(s => s.pointsFor || 0), 0);
        const maxWW = Math.max(...standings.map(s => s.weeklyWins || 0), 0);
        const maxLW = Math.max(...standings.map(s => s.luckiestWins || 0), 0);
        const maxHB = Math.max(...standings.map(s => s.heartbreaks || 0), 0);
        const maxTL = Math.max(...standings.map(s => s.toughestLosses || 0), 0);

        const getDO = s => (s.dOhs !== undefined && s.dOhs !== null ? s.dOhs : (s.dOhDetails ? s.dOhDetails.length : 0));
        const maxDO = Math.max(...standings.map(getDO), 0);
        const entryDO = getDO(entry);

        const getEff = s => ((s.coachingEfficiency !== undefined && s.coachingEfficiency !== null) ? parseFloat(s.coachingEfficiency) : 0);
        const maxEff = Math.max(...standings.map(getEff), 0);
        const entryEff = getEff(entry);

        const isChampion = Boolean(
          finishRank === 1 ||
          (champObj && (champObj.firstOwner === owner || (owner === 'Javier' && champObj.firstOwner === 'The Big Dongler')))
        );

        const isScoringChamp = Boolean(
          entry.isScoringChamp ||
          (champObj && (champObj.scoringChampOwner === owner || (owner === 'Javier' && champObj.scoringChampOwner === 'The Big Dongler'))) ||
          (maxPF > 0 && entry.pointsFor === maxPF)
        );

        const hasMostWW = maxWW > 0 && entry.weeklyWins === maxWW;
        const hasMostLW = maxLW > 0 && entry.luckiestWins === maxLW;
        const hasMostHB = maxHB > 0 && entry.heartbreaks === maxHB;
        const hasMostTL = maxTL > 0 && entry.toughestLosses === maxTL;
        const hasMostDO = maxDO > 0 && entryDO === maxDO;
        const hasTopEff = maxEff > 0 && Math.abs(entryEff - maxEff) < 0.05;

        teamNames.push({
          yr: yr,
          name: entry.teamName,
          rank: finishRank,
          rec: `${entry.wins}-${entry.losses}`,
          pRec: pRec,
          pf: entry.pointsFor,
          isChampion,
          isScoringChamp,
          hasMostWW,
          wwCount: entry.weeklyWins || 0,
          hasMostLW,
          lwCount: entry.luckiestWins || 0,
          hasMostHB,
          hbCount: entry.heartbreaks || 0,
          hasMostTL,
          tlCount: entry.toughestLosses || 0,
          hasMostDO,
          doCount: entryDO,
          hasTopEff,
          effVal: entryEff,
          coachingEfficiency: entry.coachingEfficiency,
          dOhs: entryDO,
          dOhDetails: entry.dOhDetails || []
        });
      }
    }
  });

  let historyRows = '';
  const histChampBadge = pickTheme(theme, {
    crt: `<span class="px-1.5 py-0.5 bg-amber-950/80 border border-amber-500 text-amber-300 font-bold text-[10px] whitespace-nowrap rounded" title="League Champion">🏆 Champion</span>`,
    pride: `<span class="px-1.5 py-0.5 bg-amber-100 border border-amber-300 text-amber-800 font-bold text-[10px] whitespace-nowrap rounded-md" title="League Champion">🏆 Champion</span>`,
    ftlm: `<span class="px-1.5 py-0.5 bg-ftlm-brassTint border border-ftlm-brassRule text-ftlm-brass font-bold text-[10px] whitespace-nowrap rounded" title="League Champion">🏆 Champion</span>`
  });
  const histHoverCls = pickTheme(theme, { crt: 'hover:bg-white/10', pride: 'hover:bg-white/10', ftlm: 'hover:bg-ftlm-greenTint' });
  const histBoxLinkCls = pickTheme(theme, { crt: 'text-amber-400 font-mono', pride: 'text-pink-600 font-sans', ftlm: 'text-ftlm-green font-mono' });
  const histDOhBtnCls = pickTheme(theme, { crt: 'bg-red-950 text-red-400 border-red-700', pride: 'bg-red-100 text-red-700 border-red-300', ftlm: 'bg-ftlm-crimsonTint text-ftlm-crimson border-ftlm-crimsonRule' });
  const histDOhPopCls = pickTheme(theme, { crt: 'bg-black text-sky-300 border-red-600', pride: 'bg-white text-purple-950 border-sky-500', ftlm: 'bg-ftlm-cotton text-ftlm-ink border-2 border-ftlm-crimsonRule' });
  const histDOhPopHdrCls = pickTheme(theme, { crt: 'text-red-400 border-red-900', pride: 'text-sky-700 border-sky-200', ftlm: 'text-ftlm-crimson border-ftlm-rowRule' });
  const histRowBorder = pickTheme(theme, { crt: 'border-emerald-950 hover:bg-emerald-950/30', pride: 'border-pink-100 hover:bg-pink-50/50', ftlm: 'border-ftlm-rowRule hover:bg-ftlm-hover/70' });
  const histYrCls = pickTheme(theme, { crt: 'text-emerald-400 font-mono', pride: 'text-pink-600 font-sans', ftlm: 'text-ftlm-green font-mono' });
  const histTmCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-purple-950', ftlm: 'text-ftlm-ink font-editorial' });
  const histRnkCls = pickTheme(theme, { crt: 'font-mono text-emerald-400', pride: 'text-pink-600', ftlm: 'font-mono text-ftlm-brass' });
  const histRecCls = pickTheme(theme, { crt: 'font-mono text-emerald-200', pride: 'text-purple-900', ftlm: 'font-mono text-ftlm-ink' });
  const histPRecCls = pickTheme(theme, { crt: 'text-emerald-400 font-mono', pride: 'text-pink-600', ftlm: 'text-ftlm-green font-mono' });
  const histPfCls = pickTheme(theme, { crt: 'font-mono text-emerald-300', pride: 'text-purple-900', ftlm: 'font-mono text-ftlm-slate' });
  const histEffCls = pickTheme(theme, { crt: 'font-mono text-emerald-400', pride: 'text-purple-900', ftlm: 'font-mono text-ftlm-green' });

  teamNames.forEach((tn, rIdx) => {
    const badges = [];

    if (tn.isChampion) {
      badges.push(histChampBadge);
    }

    if (tn.isScoringChamp) {
      badges.push(pickTheme(theme, {
        crt: `<span class="px-1.5 py-0.5 bg-emerald-950 border border-emerald-500 text-emerald-300 font-bold text-[10px] whitespace-nowrap rounded" title="League Scoring Champion (${(tn.pf || 0).toFixed(1)} PF)">🎯 Scoring Champ</span>`,
        pride: `<span class="px-1.5 py-0.5 bg-pink-100 border border-pink-300 text-pink-700 font-bold text-[10px] whitespace-nowrap rounded-md" title="League Scoring Champion (${(tn.pf || 0).toFixed(1)} PF)">🎯 Scoring Champ</span>`,
        ftlm: `<span class="px-1.5 py-0.5 bg-ftlm-greenTint border border-ftlm-greenRule text-ftlm-green font-bold text-[10px] whitespace-nowrap rounded" title="League Scoring Champion (${(tn.pf || 0).toFixed(1)} PF)">🎯 Scoring Champ</span>`
      }));
    }

    if (tn.hasMostWW) {
      badges.push(pickTheme(theme, {
        crt: `<span class="px-1.5 py-0.5 bg-amber-950/60 border border-amber-600 text-amber-400 font-bold text-[10px] whitespace-nowrap rounded" title="Most Weekly Wins in League (${tn.wwCount})">⚡ Most WWs (${tn.wwCount})</span>`,
        pride: `<span class="px-1.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-700 font-bold text-[10px] whitespace-nowrap rounded-md" title="Most Weekly Wins in League (${tn.wwCount})">⚡ Most WWs (${tn.wwCount})</span>`,
        ftlm: `<span class="px-1.5 py-0.5 bg-ftlm-brassTint border border-ftlm-brassRule text-ftlm-brass font-bold text-[10px] whitespace-nowrap rounded" title="Most Weekly Wins in League (${tn.wwCount})">⚡ Most WWs (${tn.wwCount})</span>`
      }));
    }

    if (tn.hasMostLW) {
      badges.push(pickTheme(theme, {
        crt: `<span class="px-1.5 py-0.5 bg-teal-950 border border-teal-500 text-teal-300 font-bold text-[10px] whitespace-nowrap rounded" title="Most Luckiest Wins in League (${tn.lwCount})">🍀 Most LWs (${tn.lwCount})</span>`,
        pride: `<span class="px-1.5 py-0.5 bg-emerald-50 border border-emerald-300 text-emerald-700 font-bold text-[10px] whitespace-nowrap rounded-md" title="Most Luckiest Wins in League (${tn.lwCount})">🍀 Most LWs (${tn.lwCount})</span>`,
        ftlm: `<span class="px-1.5 py-0.5 bg-ftlm-greenTint border border-ftlm-greenRule text-ftlm-green font-bold text-[10px] whitespace-nowrap rounded" title="Most Luckiest Wins in League (${tn.lwCount})">🍀 Most LWs (${tn.lwCount})</span>`
      }));
    }

    if (tn.hasMostHB) {
      badges.push(pickTheme(theme, {
        crt: `<span class="px-1.5 py-0.5 bg-rose-950 border border-rose-600 text-rose-300 font-bold text-[10px] whitespace-nowrap rounded" title="Most Heartbreak Losses (${tn.hbCount})">💔 Most HBs (${tn.hbCount})</span>`,
        pride: `<span class="px-1.5 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[10px] whitespace-nowrap rounded-md" title="Most Heartbreak Losses (${tn.hbCount})">💔 Most HBs (${tn.hbCount})</span>`,
        ftlm: `<span class="px-1.5 py-0.5 bg-ftlm-crimsonTint border border-ftlm-crimsonRule text-ftlm-crimson font-bold text-[10px] whitespace-nowrap rounded" title="Most Heartbreak Losses (${tn.hbCount})">💔 Most HBs (${tn.hbCount})</span>`
      }));
    }

    if (tn.hasMostTL) {
      badges.push(pickTheme(theme, {
        crt: `<span class="px-1.5 py-0.5 bg-orange-950 border border-orange-600 text-orange-300 font-bold text-[10px] whitespace-nowrap rounded" title="Most Toughest Losses (${tn.tlCount})">😤 Most TLs (${tn.tlCount})</span>`,
        pride: `<span class="px-1.5 py-0.5 bg-orange-50 border border-orange-200 text-orange-800 font-bold text-[10px] whitespace-nowrap rounded-md" title="Most Toughest Losses (${tn.tlCount})">😤 Most TLs (${tn.tlCount})</span>`,
        ftlm: `<span class="px-1.5 py-0.5 bg-[#f4e7db] border border-[#c99c72] text-[#7d4a1e] font-bold text-[10px] whitespace-nowrap rounded" title="Most Toughest Losses (${tn.tlCount})">😤 Most TLs (${tn.tlCount})</span>`
      }));
    }

    if (tn.hasMostDO) {
      badges.push(pickTheme(theme, {
        crt: `<span class="px-1.5 py-0.5 bg-red-950 border border-red-600 text-red-300 font-bold text-[10px] whitespace-nowrap rounded" title="Most D'Oh! Blunders (${tn.doCount})">🤦‍♂️ Most DOs (${tn.doCount})</span>`,
        pride: `<span class="px-1.5 py-0.5 bg-red-100 border border-red-300 text-red-700 font-bold text-[10px] whitespace-nowrap rounded-md" title="Most D'Oh! Blunders (${tn.doCount})">🤦‍♂️ Most DOs (${tn.doCount})</span>`,
        ftlm: `<span class="px-1.5 py-0.5 bg-ftlm-crimsonTint border border-ftlm-crimsonRule text-ftlm-crimson font-bold text-[10px] whitespace-nowrap rounded" title="Most D'Oh! Blunders (${tn.doCount})">🤦‍♂️ Most DOs (${tn.doCount})</span>`
      }));
    }

    if (tn.hasTopEff) {
      badges.push(pickTheme(theme, {
        crt: `<span class="px-1.5 py-0.5 bg-cyan-950 border border-cyan-500 text-cyan-300 font-bold text-[10px] whitespace-nowrap rounded" title="Top Coaching Efficiency (${tn.effVal.toFixed(1)}%)">🧠 Top EFF% (${tn.effVal.toFixed(1)}%)</span>`,
        pride: `<span class="px-1.5 py-0.5 bg-purple-100 border border-purple-300 text-purple-800 font-bold text-[10px] whitespace-nowrap rounded-md" title="Top Coaching Efficiency (${tn.effVal.toFixed(1)}%)">🧠 Top EFF% (${tn.effVal.toFixed(1)}%)</span>`,
        ftlm: `<span class="px-1.5 py-0.5 bg-ftlm-greenTint border border-ftlm-greenRule text-ftlm-green font-bold text-[10px] whitespace-nowrap rounded" title="Top Coaching Efficiency (${tn.effVal.toFixed(1)}%)">🧠 Top EFF% (${tn.effVal.toFixed(1)}%)</span>`
      }));
    }

    const accoladesCell = badges.length > 0
      ? `<div class="flex flex-wrap items-center justify-center gap-1">${badges.join('')}</div>`
      : pickTheme(theme, { crt: '<span class="text-emerald-900">-</span>', pride: '<span class="text-purple-300">-</span>', ftlm: '<span class="text-ftlm-muted">-</span>' });

    const rowPopDir = rIdx < 3 ? ' tooltip-content-bottom' : '';
    let dOhCell = '<span class="opacity-40">-</span>';
    if (tn.dOhs > 0) {
      const benchSpanCls = pickTheme(theme, { crt: 'text-sky-300', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
      const startSpanCls = pickTheme(theme, { crt: 'text-red-400', pride: 'text-purple-600', ftlm: 'text-ftlm-crimson' });
      const gainSpanCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-amber-600', ftlm: 'text-ftlm-brass' });
      let tooltipList = (tn.dOhDetails || []).map(d => {
        const swapStr = d.benchPlayer && d.starter
          ? `Benched <span class="${benchSpanCls} font-bold">${d.benchPlayer}</span> (${d.benchPoints} pts) for <span class="${startSpanCls} font-bold">${d.starter}</span> (${d.starterPoints} pts) ➔ <span class="${gainSpanCls} font-bold">+${d.netGain} PF</span> (Win by +${d.winMargin} pts)`
          : `Benched winning player for starter`;
        const safeOwner = (owner || '').replace(/'/g, "\\'");
        return `
          <div class="py-1 px-1.5 rounded ${histHoverCls} transition-colors flex items-center justify-between cursor-pointer group" onclick="event.stopPropagation(); window.jumpToMatchup(${tn.yr}, ${d.week}, '${safeOwner}')" title="Click to view ${tn.yr} Week ${d.week} Matchup Box Score">
            <div class="text-xs text-left">• Week ${d.week}: ${swapStr}</div>
            <span class="text-[9px] opacity-0 group-hover:opacity-100 transition-opacity ml-1.5 shrink-0 font-bold ${histBoxLinkCls}">➔ Box</span>
          </div>
        `;
      }).join('');

      dOhCell = `
        <div class="tooltip-trigger inline-block cursor-pointer">
          <span class="px-2 py-0.5 ${histDOhBtnCls} font-bold border rounded text-xs shadow-sm">🤦‍♂️ ${tn.dOhs}</span>
          <div class="tooltip-content tooltip-content-right${rowPopDir} p-2.5 ${histDOhPopCls} rounded border text-xs shadow-2xl min-w-[280px] text-left z-50">
            <div class="font-bold ${histDOhPopHdrCls} border-b pb-1 mb-1">🤦‍♂️ ${tn.yr} D'Oh! Blunders (${tn.dOhs})</div>
            ${tooltipList || '<div>1-swap losses</div>'}
          </div>
        </div>
      `;
    }

    historyRows += `
      <tr class="border-b ${histRowBorder}">
        <td class="p-2 text-center font-bold ${histYrCls}">${tn.yr}</td>
        <td class="p-2 font-bold ${histTmCls}">${tn.name}</td>
        <td class="p-2 text-center font-bold ${histRnkCls}">${formatFinishRank(tn.rank)}</td>
        <td class="p-2 text-center ${histRecCls}">${tn.rec}</td>
        <td class="p-2 text-center font-bold ${histPRecCls}">${tn.pRec}</td>
        <td class="p-2 text-center ${histPfCls} text-xs">${(tn.pf || 0).toFixed(1)}</td>
        <td class="p-2 text-center">${accoladesCell}</td>
        <td class="p-2 text-center font-bold ${histEffCls}">${tn.coachingEfficiency ? `${tn.coachingEfficiency}%` : '-'}</td>
        <td class="p-2 text-center">${dOhCell}</td>
      </tr>
    `;
  });

  const dp = draftProfiles[owner];
  let draftProfileSection = '';
  if (dp) {
    const firstPosAvg = dp.firstPosAvg || { RB: '-', WR: '-', QB: '-', TE: '-', DEF: '-' };
    draftProfileSection = `
      <div class="crt-box rounded p-4 mb-6 ${isCrt ? 'bg-black/90 border-emerald-500 font-mono' : (isFtlm ? 'bg-ftlm-sheet border-ftlm-rule font-mono' : 'bg-white border-pink-300 font-sans')} shadow-lg">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b ${isCrt ? 'border-emerald-800' : (isFtlm ? 'border-ftlm-rule' : 'border-pink-200')} pb-2.5 mb-3">
          <div>
            <span class="text-[10px] ${isCrt ? 'text-emerald-400' : (isFtlm ? 'text-ftlm-brass' : 'text-pink-600')} font-bold uppercase tracking-widest block">&gt;_ DRAFT_PROFILE &amp; SCOUTING_REPORT</span>
            <h3 class="text-base font-black ${isCrt ? 'text-emerald-300 crt-glow' : (isFtlm ? 'text-ftlm-ink font-editorial' : 'text-pink-700 font-fredoka')} mt-0.5">${dp.archetype || 'Tactical Drafter'}</h3>
          </div>
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-1 rounded text-xs font-bold border ${dp.reachColor || 'border-emerald-700'} shadow-sm">${dp.reachRating || 'Neutral'} (${dp.avgReach > 0 ? '+' : ''}${dp.avgReach || 0} picks)</span>
            <span class="text-xs ${isCrt ? 'text-emerald-500 font-mono bg-black border-emerald-900' : (isFtlm ? 'text-ftlm-muted font-mono bg-ftlm-cotton border-ftlm-rule' : 'text-purple-700 bg-pink-50 border-purple-200')} font-bold px-2 py-0.5 rounded border">${dp.yearsSample || ''}</span>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3 text-center text-xs">
          <div class="${isCrt ? 'bg-black/60 border-emerald-900' : (isFtlm ? 'bg-ftlm-cotton border-ftlm-rule' : 'bg-pink-50/50 border-pink-200')} border p-2.5 rounded">
            <span class="text-[10px] uppercase font-bold ${isCrt ? 'text-emerald-600' : (isFtlm ? 'text-ftlm-muted' : 'text-purple-700')} block">R1 TENDENCY</span>
            <span class="font-black ${isCrt ? 'text-emerald-300' : (isFtlm ? 'text-ftlm-green' : 'text-pink-700')} block mt-1 text-sm">${dp.r1Tendency || '-'}</span>
            <span class="text-[10px] ${isCrt ? 'text-emerald-500' : (isFtlm ? 'text-ftlm-slate' : 'text-purple-600')} block mt-0.5">${dp.r1Detail || ''}</span>
          </div>
          <div class="${isCrt ? 'bg-black/60 border-emerald-900' : (isFtlm ? 'bg-ftlm-cotton border-ftlm-rule' : 'bg-pink-50/50 border-pink-200')} border p-2.5 rounded">
            <span class="text-[10px] uppercase font-bold ${isCrt ? 'text-emerald-600' : (isFtlm ? 'text-ftlm-muted' : 'text-purple-700')} block">AVG REACH / VALUE</span>
            <span class="font-black ${isCrt ? 'text-emerald-300' : (isFtlm ? 'text-ftlm-green' : 'text-pink-700')} block mt-1 text-sm">${dp.avgReach > 0 ? `+${dp.avgReach} ahead` : (dp.avgReach < 0 ? `${dp.avgReach} after` : '±0.0 vs ADP')}</span>
            <span class="text-[10px] ${isCrt ? 'text-emerald-500' : (isFtlm ? 'text-ftlm-slate' : 'text-purple-600')} block mt-0.5">${dp.reachRating || 'Mean per pick'}</span>
          </div>
          <div class="${isCrt ? 'bg-black/60 border-emerald-900' : (isFtlm ? 'bg-ftlm-cotton border-ftlm-rule' : 'bg-pink-50/50 border-pink-200')} border p-2.5 rounded">
            <span class="text-[10px] uppercase font-bold ${isCrt ? 'text-emerald-600' : (isFtlm ? 'text-ftlm-muted' : 'text-purple-700')} block">TOP REACH POSITION</span>
            <span class="font-bold ${isCrt ? 'text-amber-400' : (isFtlm ? 'text-ftlm-brass' : 'text-amber-600')} block mt-1 text-xs">${dp.topReachPos || '-'}</span>
            <span class="text-[10px] ${isCrt ? 'text-emerald-500' : (isFtlm ? 'text-ftlm-slate' : 'text-purple-600')} block mt-0.5">Avg ahead consensus</span>
          </div>
          <div class="${isCrt ? 'bg-black/60 border-emerald-900' : (isFtlm ? 'bg-ftlm-cotton border-ftlm-rule' : 'bg-pink-50/50 border-pink-200')} border p-2.5 rounded">
            <span class="text-[10px] uppercase font-bold ${isCrt ? 'text-emerald-600' : (isFtlm ? 'text-ftlm-muted' : 'text-purple-700')} block">TOP VALUE POSITION</span>
            <span class="font-bold ${isCrt ? 'text-emerald-300' : (isFtlm ? 'text-ftlm-green' : 'text-pink-700')} block mt-1 text-xs">${dp.topValuePos || '-'}</span>
            <span class="text-[10px] ${isCrt ? 'text-emerald-500' : (isFtlm ? 'text-ftlm-slate' : 'text-purple-600')} block mt-0.5">Avg after consensus</span>
          </div>
        </div>

        <div class="${isCrt ? 'bg-[#052611] border-emerald-700' : (isFtlm ? 'bg-ftlm-greenTint border-ftlm-greenRule' : 'bg-pink-50/80 border-pink-300')} border rounded p-3 mb-3">
          <span class="text-[11px] uppercase font-bold ${isCrt ? 'text-emerald-300' : (isFtlm ? 'text-ftlm-green' : 'text-pink-700')} block mb-2">&gt;_ 1ST_POSITION_DRAFTED_AVERAGES (ENTRY TIMING)</span>
          <div class="grid grid-cols-5 gap-2 text-center text-xs ${isPride ? 'font-sans' : 'font-mono'}">
            ${['RB', 'WR', 'QB', 'TE', 'DEF'].map(pos => `
              <div class="${isCrt ? 'bg-black/80 border-emerald-900' : (isFtlm ? 'bg-ftlm-cotton border-ftlm-rule' : 'bg-white border-pink-200')} p-2 rounded border">
                <span class="text-[10px] font-bold ${isCrt ? 'text-emerald-500' : (isFtlm ? 'text-ftlm-muted' : 'text-purple-700')} block">1ST ${pos}</span>
                <span class="font-black ${isCrt ? 'text-emerald-300' : (isFtlm ? 'text-ftlm-green' : 'text-pink-700')} text-sm">${firstPosAvg[pos] || '-'}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="${isCrt ? 'bg-black/60 border-emerald-900 text-emerald-200 font-mono' : (isFtlm ? 'bg-ftlm-cotton border-ftlm-rule text-ftlm-slate font-mono' : 'bg-pink-50/40 border-pink-200 text-purple-900 font-sans')} p-3 rounded border text-xs leading-relaxed">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1 border-b ${isCrt ? 'border-emerald-900/60' : (isFtlm ? 'border-ftlm-rowRule' : 'border-pink-200')} pb-1"><span><span class="font-bold ${isCrt ? 'text-emerald-400' : (isFtlm ? 'text-ftlm-green' : 'text-pink-700')}">&gt; SIGNATURE_PICK:</span> ${dp.favoritePlayer || '-'} <span class="text-[10px] opacity-75">${dp.favoritePlayerDrafted || ''}</span></span><span><span class="font-bold ${isCrt ? 'text-emerald-400' : (isFtlm ? 'text-ftlm-green' : 'text-pink-700')}">&gt; POS_FOCUS:</span> ${dp.posDistribution || '-'}</span></div><div><span class="font-bold ${isCrt ? 'text-emerald-400' : (isFtlm ? 'text-ftlm-green' : 'text-pink-700')}">&gt; SCOUTING_REPORT:</span> ${dp.scoutingReport || ''}</div>
        </div>
      </div>
    `;
  }

  // Build Draft History By Year buttons
  let availableDraftYears = [];
  seasons.forEach(yr => {
    if (!isConcludedSeason(yr, seasonData, championships)) return;
    const sData = seasonData[yr];
    if (sData && sData.draftPicks && sData.draftPicks.some(p => p.ownerName === owner && p.player && p.player !== 'Empty / Bye')) {
      availableDraftYears.push(yr);
    }
  });
  availableDraftYears.sort((a, b) => b - a);

  let franchiseDraftHistorySection = '';
  if (availableDraftYears.length > 0) {
    const defaultYear = availableDraftYears[0];
    const yearButtons = availableDraftYears.map(yr => {
      const isActive = yr === defaultYear;
      const activeClass = isCrt
        ? 'bg-emerald-950 border-emerald-400 text-emerald-300 font-extrabold shadow-[0_0_6px_rgba(0,255,102,0.3)]'
        : (isFtlm ? 'bg-ftlm-green border-ftlm-green text-ftlm-sheet font-extrabold shadow-sm' : 'bg-pink-500 border-pink-500 text-white font-extrabold shadow-sm');
      const inactiveClass = isCrt
        ? 'bg-black border-emerald-900 text-emerald-600 hover:border-emerald-700 hover:text-emerald-400 font-bold'
        : (isFtlm ? 'bg-ftlm-cotton border-ftlm-rule text-ftlm-slate hover:border-ftlm-green hover:text-ftlm-green font-bold' : 'bg-white border-pink-200 text-purple-700 hover:border-pink-300 hover:text-pink-700 font-bold');
      return `<button type="button" id="btn-franchise-draft-${yr}" onclick="window.renderFranchiseDraftYear('${owner}', ${yr})" class="franchise-draft-year-btn px-2.5 py-1 text-xs rounded border transition-all ${isActive ? activeClass : inactiveClass}">${yr}</button>`;
    }).join('');

    franchiseDraftHistorySection = `
      <div class="crt-box rounded overflow-visible mt-6 ${isCrt ? '' : (isFtlm ? '' : 'bg-white border-pink-300 shadow-md')}">
        <div class="${isCrt ? 'crt-box-header' : (isFtlm ? 'crt-box-header' : 'bg-pink-50 text-pink-700 border-b border-pink-200')} px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div class="font-bold text-xs ${isCrt || isFtlm ? 'font-mono' : 'font-fredoka text-sm'}">
            ${isFtlm ? 'FRANCHISE DRAFT HISTORY' : '&gt;_ FRANCHISE_DRAFT_HISTORY'}
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-[10px] uppercase font-bold ${isCrt ? 'text-emerald-500 font-mono' : (isFtlm ? 'text-ftlm-muted font-mono' : 'text-purple-700 font-sans')} mr-1">CLASS:</span>
            ${yearButtons}
          </div>
        </div>
        <div id="franchise-draft-picks-container" class="table-scroll-container">
          <!-- Rendered by window.renderFranchiseDraftYear -->
        </div>
      </div>
    `;
  }

  const avatarBorder = pickTheme(theme, {
    crt: 'border-2 border-emerald-500 text-emerald-300 crt-glow bg-black',
    pride: 'border-2 border-pink-400 text-pink-600 bg-pink-50 shadow-md',
    ftlm: 'border-2 border-ftlm-brassRule text-ftlm-sheet bg-ftlm-green shadow-sm'
  });
  const ownerTitle = pickTheme(theme, {
    crt: 'text-emerald-300 crt-glow font-mono',
    pride: 'text-purple-950 font-fredoka',
    ftlm: 'text-ftlm-ink font-editorial'
  });
  const subText = pickTheme(theme, {
    crt: 'text-emerald-500 font-mono',
    pride: 'text-purple-700 font-sans',
    ftlm: 'text-ftlm-muted font-mono'
  });
  const statBoxClass = pickTheme(theme, {
    crt: 'bg-black/60 border border-emerald-900 p-2 rounded',
    pride: 'bg-pink-50/50 border border-pink-200 p-2 rounded',
    ftlm: 'bg-ftlm-cotton border border-ftlm-rule p-2 rounded shadow-sm'
  });
  const cardOuterCls = pickTheme(theme, { crt: '', pride: 'bg-white border-pink-300 shadow-md', ftlm: '' });
  const kickerCls = pickTheme(theme, { crt: 'text-emerald-500 font-mono', pride: 'text-pink-600 font-sans', ftlm: 'text-ftlm-brass font-mono' });
  const statLblCls = pickTheme(theme, { crt: 'text-emerald-600', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });
  const statValCls = pickTheme(theme, { crt: 'text-emerald-300', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
  const statSubCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-pink-600', ftlm: 'text-ftlm-muted' });
  const statSubAltCls = pickTheme(theme, { crt: 'text-emerald-500', pride: 'text-purple-700', ftlm: 'text-ftlm-muted' });
  const champBoxLblCls = isFtlm ? 'text-ftlm-brass' : 'text-amber-500';
  const champBoxValCls = isFtlm ? 'text-ftlm-brass' : 'text-amber-400 crt-glow-amber';
  const champBoxSubCls = isFtlm ? 'text-ftlm-muted' : 'text-amber-600';
  const dohLblCls = isFtlm ? 'text-ftlm-crimson' : 'text-red-400';
  const dohSubLblCls = isFtlm ? 'text-ftlm-muted' : 'text-red-500';
  const careerDOhPopCls = pickTheme(theme, {
    crt: 'bg-black text-sky-300 border-2 border-red-600 font-mono',
    pride: 'bg-white text-purple-950 border-2 border-sky-400 font-sans',
    ftlm: 'bg-ftlm-cotton text-ftlm-ink border-2 border-ftlm-crimsonRule font-mono'
  });
  const careerDOhPopHdrCls = pickTheme(theme, {
    crt: 'text-red-400 border-red-900 font-mono',
    pride: 'text-sky-700 border-sky-200 font-fredoka',
    ftlm: 'text-ftlm-crimson border-ftlm-rowRule font-mono'
  });
  const histTableCardCls = pickTheme(theme, { crt: '', pride: 'bg-white border-pink-300 shadow-md', ftlm: '' });
  const histTableHdrCls = pickTheme(theme, { crt: 'crt-box-header font-mono', pride: 'bg-pink-50 text-pink-700 border-b border-pink-200 font-fredoka text-sm', ftlm: 'crt-box-header font-mono' });
  const histTheadCls = pickTheme(theme, {
    crt: 'bg-[#052611] text-emerald-300 border-b border-emerald-600',
    pride: 'bg-pink-50 text-pink-600 border-b border-pink-200',
    ftlm: 'bg-ftlm-header text-ftlm-green border-b border-ftlm-rule'
  });

  const totalGames = (st.wins + st.losses) || 1;

  return `
    <div class="crt-box rounded p-4 mb-6 ${cardOuterCls}">
      <div class="flex flex-col md:flex-row items-center gap-4">
        <div class="w-16 h-16 rounded-full ${avatarBorder} flex items-center justify-center font-black text-2xl shrink-0">
          ${owner.slice(0, 2).toUpperCase()}
        </div>
        <div class="text-center md:text-left grow">
          <span class="text-[10px] ${kickerCls} font-bold uppercase tracking-wider block">${isFtlm ? 'FRANCHISE DOSSIER' : '&gt;_ FRANCHISE_DOSSIER //'}</span><h2 class="text-2xl font-black ${ownerTitle}">${owner}</h2>
          <p class="${subText} font-bold text-xs mt-0.5">${st.teamName} • ${st.seasonsCount} Seasons Active</p>
          
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2 mt-3 text-center ${isPride ? 'font-sans' : 'font-mono'}">
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${statLblCls} block">REG SEASON</span>
              <span class="text-base font-extrabold ${statValCls}">${st.wins}-${st.losses}</span>
              <span class="text-[10px] ${statSubCls} block">${st.winPct || 0}%</span>
            </div>
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${statLblCls} block">PLAYOFFS</span>
              <span class="text-base font-extrabold ${statValCls}">${st.playoffRecord || '0-0'}</span>
              <span class="text-[10px] ${statSubCls} block">${st.playoffWinPct || 0}%</span>
            </div>
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${statLblCls} block">TOTAL RECORD</span>
              <span class="text-base font-extrabold ${statValCls}">${st.wins + (st.playoffWins || 0)}-${st.losses + (st.playoffLosses || 0)}</span>
              <span class="text-[10px] ${statSubAltCls} block">${st.playoffApps || 0}/${st.seasonsCount || 0} Playoffs</span>
            </div>
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${statLblCls} block">PF / G</span>
              <span class="text-base font-extrabold ${statValCls}">${((st.pointsFor || 0) / totalGames).toFixed(1)}</span>
              <span class="text-[10px] ${statSubCls} block">${(st.pointsFor || 0).toLocaleString()} PF</span>
            </div>
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${statLblCls} block">PA / G</span>
              <span class="text-base font-extrabold ${statValCls}">${((st.pointsAgainst || 0) / totalGames).toFixed(1)}</span>
              <span class="text-[10px] ${statSubCls} block">${(st.pointsAgainst || 0).toLocaleString()} PA</span>
            </div>
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${champBoxLblCls} block">CHAMPIONSHIPS</span>
              <span class="text-base font-extrabold ${champBoxValCls}">🏆 ${c['1st'] || 0}</span>
              <span class="text-[10px] ${champBoxSubCls} block">🥈 ${c['2nd'] || 0} | 🥉 ${c['3rd'] || 0}</span>
            </div>
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${statLblCls} block">FINISH BINS</span>
              <span class="text-xs font-bold ${statValCls} block mt-1">4th: ${c['4th'] || 0}</span>
              <span class="text-[10px] ${statSubAltCls} block">5-6: ${c['5th_6th'] || 0} | 7-12: ${c['7th_12th'] || 0}</span>
            </div>
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${isCrt ? 'text-emerald-400' : statLblCls} block">COACHING EFF</span>
              <span class="text-base font-extrabold ${statValCls}">${st.coachingEfficiency ? `${st.coachingEfficiency}%` : '-'}</span>
              <span class="text-[10px] ${statSubCls} block">Optimal PF Rate</span>
            </div>
            <div class="${statBoxClass}">
              <span class="text-[10px] uppercase font-bold ${dohLblCls} block">D'OH! BLUNDERS</span>
              ${st.dOhs > 0 ? `
                <div class="tooltip-trigger inline-block cursor-pointer">
                  <span class="text-base font-extrabold ${dohLblCls} hover:underline">🤦‍♂️ ${st.dOhs}</span>
                  <div class="tooltip-content tooltip-content-right p-3 ${careerDOhPopCls} text-xs shadow-2xl min-w-[280px] text-left z-50">
                    <div class="font-bold ${careerDOhPopHdrCls} border-b pb-1 mb-1">🤦‍♂️ ${owner}'s Career D'Oh! Blunders (${st.dOhs})</div>
                    ${(st.dOhDetails || []).map(d => {
                      const benchSpanCls = pickTheme(theme, { crt: 'text-sky-300', pride: 'text-pink-700', ftlm: 'text-ftlm-green' });
                      const startSpanCls = pickTheme(theme, { crt: 'text-red-400', pride: 'text-purple-600', ftlm: 'text-ftlm-crimson' });
                      const gainSpanCls = pickTheme(theme, { crt: 'text-emerald-400', pride: 'text-amber-600', ftlm: 'text-ftlm-brass' });
                      const swapStr = d.benchPlayer && d.starter
                        ? `Benched <span class="${benchSpanCls} font-bold">${d.benchPlayer}</span> (${d.benchPoints} pts) for <span class="${startSpanCls} font-bold">${d.starter}</span> (${d.starterPoints} pts) ➔ <span class="${gainSpanCls} font-bold">+${d.netGain} PF</span>`
                        : `Benched winning player for starter`;
                      return `<div class="py-0.5 text-xs text-left">• ${d.year ? `${d.year} ` : ''}W${d.week}: ${swapStr}</div>`;
                    }).join('') || '<div>1-swap losses</div>'}
                  </div>
                </div>
              ` : `
                <span class="text-base font-extrabold ${dohLblCls}">🤦‍♂️ 0</span>
              `}
              <span class="text-[10px] ${dohSubLblCls} block">1-Swap Losses</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    ${seasonFormHistoryHtml}

    <div class="crt-box rounded overflow-visible mb-6 ${histTableCardCls}">
      <div class="${histTableHdrCls} px-4 py-2 font-bold text-xs">
        ${isFtlm ? 'FRANCHISE HISTORY EVOLUTION' : '&gt;_ FRANCHISE_HISTORY_EVOLUTION'}
      </div>
      <div class="w-full overflow-visible">
        <table class="w-full min-w-0 text-xs text-left border-collapse ${isPride ? 'font-sans' : 'font-mono'}">
          <thead class="${histTheadCls} font-bold text-xs">
            <tr>
              <th class="p-2 text-center w-14">YEAR</th>
              <th class="p-2">TEAM NAME</th>
              <th class="p-2 text-center">FINISH RANK</th>
              <th class="p-2 text-center">REG RECORD</th>
              <th class="p-2 text-center">PLAYOFF RECORD</th>
              <th class="p-2 text-center">POINTS FOR</th>
              <th class="p-2 text-center">ACCOLADES</th>
              <th class="p-2 text-center">COACHING EFF</th>
              <th class="p-2 text-center">D'OHS 🤦‍♂️</th>
            </tr>
          </thead>
          <tbody>
            ${historyRows}
          </tbody>
        </table>
      </div>
    </div>

    ${draftProfileSection}

    ${franchiseDraftHistorySection}
  `;
}
