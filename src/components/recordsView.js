/**
 * Stat Records Showcase & Top 100 Accolade Detail Explorer Component
 * Features Scope Switching (Season / All-Time Regular / All-Time Playoffs / Reg + Playoffs),
 * 🏅 Podium (Top 3), and an interactive sortable/filterable Top 10–100 Detail Explorer.
 */

import {
  getStatCardLeaderboard,
  queryRecordLeaderboard,
  RECORD_CATEGORY_METADATA
} from '../analytics/statRecords.js';
import { CRT_THEME, pickTheme, resolveThemeMode } from '../theme/theme.js';
import { escapeHtml } from '../core/sanitizer.js';

export const RECORD_KEYS = [
  'juggernaut',
  'featherweight',
  'cakewalk',
  'nailbiter',
  'gutpunch',
  'criminal',
  'victoryLap',
  'dumpsterFire'
];

export const DEPTH_OPTIONS = [10, 25, 50, 100];

function isCombinedScope(season) {
  return season === 'combined' || season === 'allGames';
}

function getCategoryCopy(catKey, season) {
  const meta = RECORD_CATEGORY_METADATA[catKey] || {
    key: catKey,
    title: String(catKey || '').toUpperCase(),
    playoffTitle: String(catKey || '').toUpperCase(),
    icon: '📊',
    badge: 'Record',
    description: 'League stat record holders.',
    higherIsBetter: true
  };

  const isPlayoffs = season === 'playoffs';
  const combined = isCombinedScope(season);
  const title = isPlayoffs ? (meta.playoffTitle || meta.title) : meta.title;
  let badge = meta.badge;
  let description = meta.description;

  if (isPlayoffs && catKey === 'victoryLap') {
    badge = 'Playoff Appearance Streak';
    description = 'Longest consecutive seasons reaching the playoffs.';
  } else if (isPlayoffs && catKey === 'dumpsterFire') {
    badge = 'Playoff Drought Streak';
    description = 'Longest consecutive seasons missing the playoffs.';
  } else if (combined && catKey === 'victoryLap') {
    badge = 'Longest Winning Streak';
    description = 'Longest consecutive game winning streaks across regular season and playoffs.';
  } else if (combined && catKey === 'dumpsterFire') {
    badge = 'Longest Losing Streak';
    description = 'Longest consecutive game losing skids across regular season and playoffs.';
  } else if (isPlayoffs) {
    description = `${meta.description.replace(/\.$/, '')} — Playoffs only.`;
  } else if (combined) {
    description = `${meta.description.replace(/\.$/, '')} — Regular season & playoffs combined.`;
  }

  return { meta, title, badge, description };
}

function getScopeBadgeText(season, isModernEra = false) {
  if (season === 'allTime') {
    return isModernEra ? 'MODERN ERA (2022+)' : 'ALL-TIME';
  }
  if (season === 'playoffs') {
    return isModernEra ? 'MODERN PLAYOFFS' : 'ALL-TIME PLAYOFFS';
  }
  if (isCombinedScope(season)) {
    return isModernEra ? 'MODERN REG + PLAYOFFS' : 'REG + PLAYOFFS';
  }
  return `${season} SEASON`;
}

function buildStageBadgeHtml(item, theme) {
  const stage = item?.stage || (item?.isPlayoff ? 'Playoffs' : 'Regular Season');
  const isPO = Boolean(item?.isPlayoff);
  const mode = resolveThemeMode(theme);

  if (isPO) {
    const cls = mode === 'pride'
      ? 'bg-amber-100 text-amber-900 border border-amber-300'
      : mode === 'ftlm'
        ? 'bg-ftlm-brassTint text-ftlm-brass border border-ftlm-brassRule'
        : 'bg-amber-950/80 text-amber-300 border border-amber-600/80';
    return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${cls}">🏆 ${escapeHtml(stage)}</span>`;
  }

  const cls = mode === 'pride'
    ? 'bg-purple-50 text-purple-800 border border-purple-200'
    : mode === 'ftlm'
      ? 'bg-ftlm-cotton text-ftlm-slate border border-ftlm-rule'
      : 'bg-emerald-950/70 text-emerald-500 border border-emerald-800/80';
  return `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap ${cls}">${escapeHtml(stage)}</span>`;
}

/**
 * Builds the scope switcher bar (Current Season / All-Time Reg / All-Time Playoffs / Reg + Playoffs)
 */
export function buildRecordsScopeBarHtml({
  season = 'allTime',
  currentSeasonYear = null,
  isModernEra = false,
  theme = CRT_THEME
} = {}) {
  const mode = resolveThemeMode(theme);
  const numericYear = Number.isFinite(Number(currentSeasonYear)) && currentSeasonYear !== null
    ? Number(currentSeasonYear)
    : (typeof season === 'number' || /^\d{4}$/.test(String(season)) ? Number(season) : null);

  const scopes = [];
  if (numericYear) {
    scopes.push({ key: 'season', label: `${numericYear} REG SEASON`, active: String(season) === String(numericYear) });
  }
  scopes.push({
    key: 'allTime',
    label: isModernEra ? '2022+ REG' : 'ALL-TIME REG',
    active: season === 'allTime'
  });
  scopes.push({
    key: 'playoffs',
    label: isModernEra ? '🏆 2022+ PLAYOFFS' : '🏆 ALL-TIME PLAYOFFS',
    active: season === 'playoffs'
  });
  scopes.push({
    key: 'combined',
    label: '🔥 REG + PLAYOFFS',
    active: isCombinedScope(season)
  });

  const activeCls = pickTheme(theme, {
    crt: 'bg-amber-400 text-black border-amber-300 font-black shadow-sm',
    pride: 'bg-gradient-to-r from-pink-500 to-purple-500 text-white border-pink-500 font-black shadow-sm',
    ftlm: 'bg-ftlm-green text-ftlm-sheet border-ftlm-green font-black shadow-sm'
  });
  const inactiveCls = pickTheme(theme, {
    crt: 'bg-black/80 hover:bg-emerald-950 text-emerald-400 border-emerald-800 hover:border-emerald-500 font-bold',
    pride: 'bg-white hover:bg-pink-50 text-purple-800 border-pink-200 hover:border-pink-400 font-bold',
    ftlm: 'bg-ftlm-cotton hover:bg-ftlm-greenTint text-ftlm-ink border-ftlm-rule hover:border-ftlm-green font-bold'
  });
  const labelCls = mode === 'pride'
    ? 'text-purple-700 font-fredoka'
    : mode === 'ftlm'
      ? 'text-ftlm-slate font-mono'
      : 'text-emerald-500 font-mono';
  const dividerCls = mode === 'pride' ? 'border-pink-200' : mode === 'ftlm' ? 'border-ftlm-rule' : 'border-emerald-800/60';

  const buttonsHtml = scopes.map(s => `
    <button
      type="button"
      data-record-scope="${s.key}"
      onclick="window.selectRecordScope && window.selectRecordScope('${s.key}')"
      class="px-2.5 py-1 rounded text-[11px] uppercase tracking-wide border transition-all cursor-pointer whitespace-nowrap ${s.active ? activeCls : inactiveCls}"
    >${escapeHtml(s.label)}</button>
  `).join('');

  return `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${dividerCls}">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="text-[10px] font-bold uppercase tracking-widest mr-1 ${labelCls}">${mode === 'crt' ? '&gt; SCOPE:' : 'SCOPE:'}</span>
        ${buttonsHtml}
      </div>
    </div>
  `;
}

/**
 * Builds the horizontal category switcher pills
 */
export function buildRecordsCategoryPillsHtml({ selectedCategory = 'all', season = 'allTime', theme = CRT_THEME }) {
  const mode = resolveThemeMode(theme);
  const isPlayoffs = season === 'playoffs';

  const pills = [
    { key: 'all', icon: '🏆', label: 'ALL CATEGORIES' }
  ];

  RECORD_KEYS.forEach(k => {
    const meta = RECORD_CATEGORY_METADATA[k];
    if (meta) {
      const label = isPlayoffs ? meta.playoffTitle : meta.title;
      pills.push({ key: k, icon: meta.icon, label });
    }
  });

  const buttonsHtml = pills.map(p => {
    const isActive = selectedCategory === p.key;
    const activeClass = isActive
      ? pickTheme(theme, {
          crt: 'bg-emerald-500 text-black border-emerald-400 font-black shadow-md',
          pride: 'bg-pink-500 text-white border-pink-600 font-black shadow-md',
          ftlm: 'bg-ftlm-green text-ftlm-sheet border-ftlm-green font-black shadow-sm'
        })
      : pickTheme(theme, {
          crt: 'bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-400 border border-emerald-800/80 font-bold',
          pride: 'bg-white hover:bg-pink-50 text-purple-900 border border-pink-200 font-bold',
          ftlm: 'bg-ftlm-cotton hover:bg-ftlm-greenTint text-ftlm-slate hover:text-ftlm-green border border-ftlm-rule font-bold'
        });

    return `
      <button
        type="button"
        onclick="window.selectRecordCategory && window.selectRecordCategory('${p.key}')"
        class="px-2.5 py-1 rounded text-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap border ${activeClass}"
        title="View ${escapeHtml(p.label)} Records"
      >
        <span>${p.icon}</span>
        <span>${escapeHtml(p.label)}</span>
      </button>
    `;
  }).join('');

  const dividerCls = mode === 'pride' ? 'border-pink-200' : (mode === 'ftlm' ? 'border-ftlm-rule' : 'border-emerald-800/60');
  return `
    <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 pb-2 border-b ${dividerCls}">
      ${buttonsHtml}
    </div>
  `;
}

/**
 * Builds the Detail Explorer controls (Top 10/25/50/100 depth, count badge, Manager/Season/Stage/Sort/Search)
 */
export function buildExplorerControlsHtml({
  catKey,
  season = 'allTime',
  limit = 10,
  manager = 'all',
  seasonFilter = 'all',
  stageFilter = 'all',
  search = '',
  sortBy = 'rank',
  sortDir = 'asc',
  queryResult = null,
  theme = CRT_THEME
} = {}) {
  const mode = resolveThemeMode(theme);
  const res = queryResult || {
    items: [],
    totalUnfiltered: 0,
    totalMatched: 0,
    availableManagers: [],
    availableYears: [],
    availableStages: [],
    isFiltered: false,
    isDefaultSort: true
  };

  const isStreak = catKey === 'victoryLap' || catKey === 'dumpsterFire';
  const showYearFilter = res.availableYears.length > 1;
  const showStageFilter = res.availableStages.length > 1 || isCombinedScope(season);

  const boxCls = pickTheme(theme, {
    crt: 'rounded border border-emerald-800/80 bg-emerald-950/20 p-3 space-y-2.5 font-mono',
    pride: 'rounded-xl border border-pink-200 bg-pink-50/40 p-3 space-y-2.5 font-sans',
    ftlm: 'rounded border border-ftlm-rule bg-ftlm-cotton/70 p-3 space-y-2.5 font-mono'
  });

  const depthActiveCls = pickTheme(theme, {
    crt: 'bg-emerald-500 text-black border-emerald-400 font-black',
    pride: 'bg-pink-500 text-white border-pink-600 font-black',
    ftlm: 'bg-ftlm-green text-ftlm-sheet border-ftlm-green font-black'
  });
  const depthInactiveCls = pickTheme(theme, {
    crt: 'bg-black text-emerald-400 border-emerald-800 hover:border-emerald-500 font-bold',
    pride: 'bg-white text-purple-900 border-pink-200 hover:border-pink-400 font-bold',
    ftlm: 'bg-ftlm-sheet text-ftlm-slate border-ftlm-rule hover:border-ftlm-green font-bold'
  });

  const inputCls = pickTheme(theme, {
    crt: 'w-full bg-black border border-emerald-800 focus:border-emerald-400 text-emerald-200 placeholder-emerald-700 rounded px-2 py-1.5 text-xs font-mono outline-none',
    pride: 'w-full bg-white border border-pink-200 focus:border-pink-500 text-purple-950 placeholder-purple-300 rounded-lg px-2 py-1.5 text-xs font-sans outline-none',
    ftlm: 'w-full bg-ftlm-sheet border border-ftlm-rule focus:border-ftlm-green text-ftlm-ink placeholder-ftlm-slate/60 rounded px-2 py-1.5 text-xs font-mono outline-none'
  });

  const labelCls = pickTheme(theme, {
    crt: 'block text-[10px] font-bold uppercase tracking-wider text-emerald-500 mb-0.5',
    pride: 'block text-[10px] font-bold uppercase tracking-wider text-pink-700 mb-0.5',
    ftlm: 'block text-[10px] font-bold uppercase tracking-wider text-ftlm-slate mb-0.5'
  });

  const resetBtnCls = pickTheme(theme, {
    crt: 'px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wide border border-amber-500/70 bg-amber-950/60 hover:bg-amber-900 text-amber-300 cursor-pointer whitespace-nowrap',
    pride: 'px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide border border-purple-300 bg-white hover:bg-purple-50 text-purple-800 cursor-pointer whitespace-nowrap',
    ftlm: 'px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wide border border-ftlm-brassRule bg-ftlm-brassTint hover:bg-ftlm-green hover:text-ftlm-sheet text-ftlm-brass cursor-pointer whitespace-nowrap'
  });

  const countBadgeCls = pickTheme(theme, {
    crt: 'text-[10px] font-bold text-emerald-400 bg-black/80 border border-emerald-900 rounded px-2 py-0.5',
    pride: 'text-[10px] font-bold text-purple-800 bg-white border border-pink-200 rounded-full px-2.5 py-0.5',
    ftlm: 'text-[10px] font-bold text-ftlm-slate bg-ftlm-sheet border border-ftlm-rule rounded px-2 py-0.5'
  });

  const depthButtons = DEPTH_OPTIONS.map(n => {
    const isActive = Number(limit) === n;
    return `
      <button
        type="button"
        data-depth="${n}"
        onclick="window.updateRecordExplorer && window.updateRecordExplorer({ limit: ${n} })"
        class="px-2 py-0.5 rounded text-[11px] border transition-all cursor-pointer whitespace-nowrap ${isActive ? depthActiveCls : depthInactiveCls}"
      >Top ${n}</button>
    `;
  }).join('');

  const shownCount = res.items.length;
  const countText = res.isFiltered
    ? `Showing ${shownCount} of ${res.totalMatched} filtered (${res.totalUnfiltered} total)`
    : `Showing ${shownCount} of ${res.totalUnfiltered} records`;

  const resetBtnHtml = (res.isFiltered || !res.isDefaultSort)
    ? `<button type="button" onclick="window.resetRecordExplorerFilters && window.resetRecordExplorerFilters()" class="${resetBtnCls}">↺ Reset Filters</button>`
    : '';

  const managerOptions = res.availableManagers.map(m =>
    `<option value="${escapeHtml(m)}"${m === manager ? ' selected' : ''}>${escapeHtml(m)}</option>`
  ).join('');

  const yearOptions = res.availableYears.map(y =>
    `<option value="${y}"${String(y) === String(seasonFilter) ? ' selected' : ''}>${y}</option>`
  ).join('');

  const stageShortcuts = isCombinedScope(season)
    ? `
      <option value="__regular__"${stageFilter === '__regular__' ? ' selected' : ''}>All Regular Season</option>
      <option value="__playoffs__"${stageFilter === '__playoffs__' ? ' selected' : ''}>All Playoffs</option>
    `
    : '';

  const stageOptions = res.availableStages.map(st =>
    `<option value="${escapeHtml(st)}"${st === stageFilter ? ' selected' : ''}>${escapeHtml(st)}</option>`
  ).join('');

  const currentSortKey = `${sortBy}:${sortDir}`;
  const sortOptions = [
    { val: 'rank:asc', label: 'Record Rank (#1 First)' },
    { val: 'rank:desc', label: 'Record Rank (Reverse)' },
    { val: 'year:desc', label: 'Season / Week (Newest)' },
    { val: 'year:asc', label: 'Season / Week (Oldest)' },
    { val: 'owner:asc', label: 'Manager (A–Z)' },
    { val: 'owner:desc', label: 'Manager (Z–A)' }
  ];
  if (!isStreak) {
    sortOptions.push(
      { val: 'margin:asc', label: 'Margin (Closest First)' },
      { val: 'margin:desc', label: 'Margin (Biggest Blowout)' }
    );
  }
  const sortOptionsHtml = sortOptions.map(o =>
    `<option value="${o.val}"${o.val === currentSortKey ? ' selected' : ''}>${o.label}</option>`
  ).join('');

  const filterColCount = 3 + (showYearFilter ? 1 : 0) + (showStageFilter ? 1 : 0);
  const gridColsCls = filterColCount >= 5
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
    : filterColCount === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-3';

  return `
    <div class="${boxCls}" id="record-explorer-controls">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[10px] font-bold uppercase tracking-widest ${mode === 'pride' ? 'text-purple-700' : mode === 'ftlm' ? 'text-ftlm-slate' : 'text-emerald-500'} mr-1">Depth:</span>
          ${depthButtons}
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="${countBadgeCls}">${escapeHtml(countText)}</span>
          ${resetBtnHtml}
        </div>
      </div>

      <div class="grid ${gridColsCls} gap-2">
        <div>
          <label for="record-filter-manager" class="${labelCls}">Manager</label>
          <select id="record-filter-manager" class="${inputCls}" onchange="window.updateRecordExplorer && window.updateRecordExplorer({ manager: this.value })">
            <option value="all"${manager === 'all' ? ' selected' : ''}>All Managers</option>
            ${managerOptions}
          </select>
        </div>

        ${showYearFilter ? `
        <div>
          <label for="record-filter-year" class="${labelCls}">Season</label>
          <select id="record-filter-year" class="${inputCls}" onchange="window.updateRecordExplorer && window.updateRecordExplorer({ seasonFilter: this.value })">
            <option value="all"${seasonFilter === 'all' ? ' selected' : ''}>All Seasons</option>
            ${yearOptions}
          </select>
        </div>
        ` : ''}

        ${showStageFilter ? `
        <div>
          <label for="record-filter-stage" class="${labelCls}">Round / Stage</label>
          <select id="record-filter-stage" class="${inputCls}" onchange="window.updateRecordExplorer && window.updateRecordExplorer({ stageFilter: this.value })">
            <option value="all"${stageFilter === 'all' ? ' selected' : ''}>All Rounds</option>
            ${stageShortcuts}
            ${stageOptions}
          </select>
        </div>
        ` : ''}

        <div>
          <label for="record-sort-select" class="${labelCls}">Sort By</label>
          <select id="record-sort-select" class="${inputCls}" onchange="window.setRecordExplorerSortSelect && window.setRecordExplorerSortSelect(this.value)">
            ${sortOptionsHtml}
          </select>
        </div>

        <div>
          <label for="record-filter-search" class="${labelCls}">Search</label>
          <input
            id="record-filter-search"
            type="search"
            value="${escapeHtml(search || '')}"
            placeholder="Manager, team, opponent..."
            oninput="window.updateRecordExplorerSearch && window.updateRecordExplorerSearch(this.value)"
            class="${inputCls}"
          />
        </div>
      </div>
    </div>
  `;
}

/**
 * Builds an individual podium card (1st Gold, 2nd Silver, 3rd Bronze)
 */
export function buildPodiumCardHtml({ rank, item, theme = CRT_THEME }) {
  if (!item) return '';
  const mode = resolveThemeMode(theme);

  const safeHome = (item.homeOwner || item.owner || '').replace(/'/g, "\\'");
  const safeAway = (item.awayOwner || item.oppOwner || '').replace(/'/g, "\\'");
  const hasMatchup = Boolean(item.year && item.week);
  const clickAttr = hasMatchup
    ? `onclick="event.stopPropagation(); window.jumpToMatchup && window.jumpToMatchup(${item.year}, ${item.week}, '${safeHome}', '${safeAway}')"`
    : '';

  let rankBadge = '';
  let containerStyle = '';
  let valColor = '';
  let orderClass = '';
  let boxBtnStyle = '';

  if (rank === 1) {
    orderClass = 'order-1 md:order-2 md:-mt-2';
    if (mode === 'crt') {
      rankBadge = `<span class="bg-gradient-to-r from-amber-400 to-yellow-300 text-black font-black px-2.5 py-0.5 rounded text-[11px] uppercase tracking-wider inline-flex items-center gap-1 shadow">🥇 1ST PLACE</span>`;
      containerStyle = 'border-2 border-amber-400/90 bg-gradient-to-b from-amber-950/40 via-black/90 to-black rounded p-3.5 text-center relative overflow-hidden shadow-[0_0_18px_rgba(245,158,11,0.25)] hover:border-amber-300 transition-all flex flex-col justify-between min-h-[195px]';
      valColor = 'text-2xl font-black text-amber-300 tracking-wide font-mono mt-2 crt-glow';
      boxBtnStyle = 'bg-amber-950/80 hover:bg-amber-900 border border-amber-500/80 text-amber-300';
    } else if (mode === 'ftlm') {
      rankBadge = `<span class="bg-ftlm-brassTint text-ftlm-brass border border-ftlm-brassRule font-black px-2.5 py-0.5 rounded text-[11px] uppercase tracking-wider inline-flex items-center gap-1 shadow-sm">🥇 1ST PLACE</span>`;
      containerStyle = 'border-2 border-ftlm-brassRule bg-ftlm-brassTint/60 rounded p-3.5 text-center relative overflow-hidden shadow-sm hover:border-ftlm-green transition-all flex flex-col justify-between min-h-[195px]';
      valColor = 'text-2xl font-black text-ftlm-brass tracking-tight font-mono mt-2';
      boxBtnStyle = 'bg-ftlm-cotton hover:bg-ftlm-green hover:text-ftlm-sheet border border-ftlm-brassRule text-ftlm-brass';
    } else {
      rankBadge = `<span class="bg-gradient-to-r from-amber-400 to-yellow-300 text-amber-950 font-black px-3 py-0.5 rounded-full text-[11px] uppercase tracking-wider inline-flex items-center gap-1 shadow">🥇 1ST PLACE</span>`;
      containerStyle = 'border-2 border-amber-400 bg-gradient-to-b from-amber-50/90 via-white to-white rounded-2xl p-4 text-center relative overflow-hidden shadow-md hover:border-amber-500 transition-all flex flex-col justify-between min-h-[195px]';
      valColor = 'text-2xl font-black text-amber-800 tracking-wide font-sans mt-2';
      boxBtnStyle = 'bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 rounded-xl';
    }
  } else if (rank === 2) {
    orderClass = 'order-2 md:order-1';
    if (mode === 'crt') {
      rankBadge = `<span class="bg-slate-300 text-slate-950 font-black px-2 py-0.5 rounded text-[10px] uppercase tracking-wider inline-flex items-center gap-1 shadow-sm">🥈 2ND PLACE</span>`;
      containerStyle = 'border border-slate-400/80 bg-gradient-to-b from-slate-900/40 via-black/90 to-black rounded p-3 text-center relative overflow-hidden shadow-sm hover:border-slate-300 transition-all flex flex-col justify-between min-h-[180px]';
      valColor = 'text-xl font-black text-slate-200 tracking-wide font-mono mt-2';
      boxBtnStyle = 'bg-slate-900/80 hover:bg-slate-800 border border-slate-500 text-slate-300';
    } else if (mode === 'ftlm') {
      rankBadge = `<span class="bg-ftlm-cotton text-ftlm-ink border border-ftlm-ruleStrong font-black px-2 py-0.5 rounded text-[10px] uppercase tracking-wider inline-flex items-center gap-1 shadow-sm">🥈 2ND PLACE</span>`;
      containerStyle = 'border border-ftlm-ruleStrong bg-ftlm-sheet rounded p-3 text-center relative overflow-hidden shadow-sm hover:border-ftlm-green transition-all flex flex-col justify-between min-h-[180px]';
      valColor = 'text-xl font-black text-ftlm-ink tracking-tight font-mono mt-2';
      boxBtnStyle = 'bg-ftlm-cotton hover:bg-ftlm-green hover:text-ftlm-sheet border border-ftlm-ruleStrong text-ftlm-ink';
    } else {
      rankBadge = `<span class="bg-slate-200 text-slate-800 font-black px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-wider inline-flex items-center gap-1 shadow-sm">🥈 2ND PLACE</span>`;
      containerStyle = 'border border-slate-300 bg-gradient-to-b from-slate-50/80 via-white to-white rounded-2xl p-3.5 text-center relative overflow-hidden shadow-sm hover:border-slate-400 transition-all flex flex-col justify-between min-h-[180px]';
      valColor = 'text-xl font-black text-slate-700 tracking-wide font-sans mt-2';
      boxBtnStyle = 'bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 rounded-xl';
    }
  } else {
    orderClass = 'order-3 md:order-3';
    if (mode === 'crt') {
      rankBadge = `<span class="bg-amber-700 text-amber-100 font-black px-2 py-0.5 rounded text-[10px] uppercase tracking-wider inline-flex items-center gap-1 shadow-sm">🥉 3RD PLACE</span>`;
      containerStyle = 'border border-amber-700/80 bg-gradient-to-b from-amber-950/25 via-black/90 to-black rounded p-3 text-center relative overflow-hidden shadow-sm hover:border-amber-600 transition-all flex flex-col justify-between min-h-[180px]';
      valColor = 'text-xl font-black text-amber-400 tracking-wide font-mono mt-2';
      boxBtnStyle = 'bg-amber-950/60 hover:bg-amber-900 border border-amber-700 text-amber-400';
    } else if (mode === 'ftlm') {
      rankBadge = `<span class="bg-ftlm-cotton text-ftlm-brass border border-ftlm-brassRule font-black px-2 py-0.5 rounded text-[10px] uppercase tracking-wider inline-flex items-center gap-1 shadow-sm">🥉 3RD PLACE</span>`;
      containerStyle = 'border border-ftlm-rule bg-ftlm-sheet rounded p-3 text-center relative overflow-hidden shadow-sm hover:border-ftlm-green transition-all flex flex-col justify-between min-h-[180px]';
      valColor = 'text-xl font-black text-ftlm-green tracking-tight font-mono mt-2';
      boxBtnStyle = 'bg-ftlm-cotton hover:bg-ftlm-green hover:text-ftlm-sheet border border-ftlm-rule text-ftlm-green';
    } else {
      rankBadge = `<span class="bg-amber-100 text-amber-900 font-black px-2.5 py-0.5 rounded-full text-[10px] uppercase tracking-wider inline-flex items-center gap-1 shadow-sm">🥉 3RD PLACE</span>`;
      containerStyle = 'border border-amber-300 bg-gradient-to-b from-amber-50/50 via-white to-white rounded-2xl p-3.5 text-center relative overflow-hidden shadow-sm hover:border-amber-400 transition-all flex flex-col justify-between min-h-[180px]';
      valColor = 'text-xl font-black text-amber-700 tracking-wide font-sans mt-2';
      boxBtnStyle = 'bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-xl';
    }
  }

  const ownerCls = pickTheme(theme, {
    crt: 'text-emerald-200',
    pride: 'text-purple-950',
    ftlm: 'text-ftlm-ink'
  });
  const teamCls = pickTheme(theme, {
    crt: 'text-emerald-400/80 font-mono',
    pride: 'text-pink-600 font-medium',
    ftlm: 'text-ftlm-slate font-mono'
  });
  const subCls = pickTheme(theme, {
    crt: 'text-emerald-400/90 font-mono',
    pride: 'text-purple-700/90',
    ftlm: 'text-ftlm-slate font-mono'
  });

  const jumpButton = hasMatchup
    ? `
      <button
        type="button"
        ${clickAttr}
        class="mt-2.5 w-full py-1 px-2 rounded text-[10px] font-bold tracking-wider uppercase transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm ${boxBtnStyle}"
        title="Jump to ${item.year} Week ${item.week} Matchup Box Score"
      >
        <span>📋 Box Score ➔</span>
      </button>
    `
    : '';

  return `
    <div class="${containerStyle} ${orderClass}">
      <div>
        <div>${rankBadge}</div>
        <div class="${valColor}">${escapeHtml(item.valStr || '')}</div>
        <div class="mt-1">
          <span class="text-sm font-bold ${ownerCls}">${escapeHtml(item.owner || '-')}</span>
          <span class="text-xs ${teamCls} truncate block">${escapeHtml(item.team || item.owner || '-')}</span>
        </div>
        <div class="text-[11px] ${subCls} mt-1 italic">${escapeHtml(item.sub || '')}</div>
      </div>
      <div>
        ${jumpButton}
      </div>
    </div>
  `;
}

/**
 * Builds the Leaderboard Table (Overview Ranks 4–10 or interactive Top 10–100 Detail Explorer)
 */
export function buildLeaderboardTableHtml({
  items = [],
  theme = CRT_THEME,
  startIndex = 4,
  interactive = false,
  sortBy = 'rank',
  sortDir = 'asc',
  headingLabel = null,
  emptyMessage = null,
  showStageColumn = false,
  scrollable = false
}) {
  const mode = resolveThemeMode(theme);

  if (!items || items.length === 0) {
    if (!interactive) return '';
    const emptyCls = pickTheme(theme, {
      crt: 'border border-emerald-900/70 bg-black/50 text-emerald-500 rounded p-6 text-center text-xs font-mono space-y-2',
      pride: 'border border-pink-200 bg-white text-purple-700 rounded-xl p-6 text-center text-xs font-sans space-y-2',
      ftlm: 'border border-ftlm-rule bg-ftlm-sheet text-ftlm-slate rounded p-6 text-center text-xs font-mono space-y-2'
    });
    const resetCls = pickTheme(theme, {
      crt: 'px-3 py-1 rounded text-[11px] font-bold border border-emerald-600 bg-emerald-950 text-emerald-300 hover:bg-emerald-900 cursor-pointer',
      pride: 'px-3 py-1 rounded-full text-[11px] font-bold border border-pink-300 bg-pink-50 text-pink-700 hover:bg-pink-100 cursor-pointer',
      ftlm: 'px-3 py-1 rounded text-[11px] font-bold border border-ftlm-green bg-ftlm-greenTint text-ftlm-green hover:bg-ftlm-green hover:text-ftlm-sheet cursor-pointer'
    });
    return `
      <div class="${emptyCls}">
        <div class="italic">${escapeHtml(emptyMessage || 'No records match your current filters.')}</div>
        <button type="button" onclick="window.resetRecordExplorerFilters && window.resetRecordExplorerFilters()" class="${resetCls}">↺ Reset Filters</button>
      </div>
    `;
  }

  const rowClass = pickTheme(theme, {
    crt: 'border-b border-emerald-950/80 hover:bg-emerald-950/50 group cursor-pointer transition-colors text-xs font-mono',
    pride: 'border-b border-pink-100 hover:bg-pink-50/80 group cursor-pointer transition-colors text-xs font-sans',
    ftlm: 'border-b border-ftlm-rule/70 hover:bg-ftlm-greenTint/60 group cursor-pointer transition-colors text-xs font-mono'
  });

  const valColor = pickTheme(theme, {
    crt: 'text-emerald-300 font-extrabold font-mono',
    pride: 'text-pink-600 font-black font-fredoka',
    ftlm: 'text-ftlm-green font-extrabold font-mono'
  });
  const ownerColor = pickTheme(theme, {
    crt: 'text-emerald-200 font-bold',
    pride: 'text-purple-950 font-bold',
    ftlm: 'text-ftlm-ink font-bold'
  });
  const teamColor = pickTheme(theme, {
    crt: 'text-emerald-500 text-[11px]',
    pride: 'text-purple-600 text-[11px]',
    ftlm: 'text-ftlm-slate text-[11px]'
  });
  const subColor = pickTheme(theme, {
    crt: 'text-emerald-400/90 italic text-[11px] font-mono',
    pride: 'text-purple-700/90 italic text-[11px] font-sans',
    ftlm: 'text-ftlm-slate italic text-[11px] font-mono'
  });
  const actionBtnCls = pickTheme(theme, {
    crt: 'bg-emerald-900/80 group-hover:bg-emerald-800 text-emerald-300 border border-emerald-700',
    pride: 'bg-pink-100 group-hover:bg-pink-200 text-pink-800 border border-pink-300',
    ftlm: 'bg-ftlm-cotton group-hover:bg-ftlm-green group-hover:text-ftlm-sheet text-ftlm-ink border border-ftlm-rule'
  });

  const rowsHtml = items.map((item, idx) => {
    const rank = item.rank !== undefined && item.rank !== null ? item.rank : (startIndex + idx);
    const safeHome = (item.homeOwner || item.owner || '').replace(/'/g, "\\'");
    const safeAway = (item.awayOwner || item.oppOwner || '').replace(/'/g, "\\'");
    const hasMatchup = Boolean(item.year && item.week);
    const clickAttr = hasMatchup
      ? `onclick="event.stopPropagation(); window.jumpToMatchup && window.jumpToMatchup(${item.year}, ${item.week}, '${safeHome}', '${safeAway}')"`
      : '';

    let rankContent = `#${rank}`;
    let rankBadgeClass = pickTheme(theme, {
      crt: 'bg-emerald-950 text-emerald-400 border border-emerald-800',
      pride: 'bg-pink-50 text-pink-700 border border-pink-200',
      ftlm: 'bg-ftlm-cotton text-ftlm-slate border border-ftlm-rule'
    });
    if (rank === 1) {
      rankContent = `🥇 #1`;
      rankBadgeClass = mode === 'pride'
        ? 'bg-amber-200 text-amber-950 border border-amber-400'
        : mode === 'ftlm'
          ? 'bg-ftlm-brassTint text-ftlm-brass border border-ftlm-brassRule'
          : 'bg-amber-950 text-amber-300 border border-amber-400';
    } else if (rank === 2) {
      rankContent = `🥈 #2`;
      rankBadgeClass = mode === 'pride'
        ? 'bg-slate-200 text-slate-900 border border-slate-300'
        : mode === 'ftlm'
          ? 'bg-ftlm-cotton text-ftlm-ink border border-ftlm-ruleStrong'
          : 'bg-slate-900 text-slate-200 border border-slate-400';
    } else if (rank === 3) {
      rankContent = `🥉 #3`;
      rankBadgeClass = mode === 'pride'
        ? 'bg-amber-100 text-amber-900 border border-amber-300'
        : mode === 'ftlm'
          ? 'bg-ftlm-cotton text-ftlm-brass border border-ftlm-brassRule'
          : 'bg-amber-950/70 text-amber-400 border border-amber-700';
    }

    const actionCell = hasMatchup
      ? `
        <button
          type="button"
          ${clickAttr}
          class="py-0.5 px-2 rounded text-[10px] font-bold tracking-wider uppercase transition-all shadow-sm whitespace-nowrap ${actionBtnCls}"
        >
          📋 Box ➔
        </button>
      `
      : '<span class="text-[11px] opacity-40">-</span>';

    return `
      <tr class="${rowClass}" ${clickAttr} title="${hasMatchup ? `Click to jump to ${item.year} Week ${item.week} Matchup` : ''}">
        <td class="py-1.5 px-3 whitespace-nowrap">
          <span class="px-1.5 py-0.5 rounded font-bold text-[11px] ${rankBadgeClass}">${rankContent}</span>
        </td>
        <td class="py-1.5 px-3 whitespace-nowrap ${valColor}">
          ${escapeHtml(item.valStr || '')}
        </td>
        <td class="py-1.5 px-3">
          <span class="${ownerColor}">${escapeHtml(item.owner || '-')}</span>
          <span class="${teamColor}">(${escapeHtml(item.team || item.owner || '-')})</span>
        </td>
        ${showStageColumn ? `<td class="py-1.5 px-3 whitespace-nowrap">${buildStageBadgeHtml(item, theme)}</td>` : ''}
        <td class="py-1.5 px-3 ${subColor}">
          ${escapeHtml(item.sub || '')}
        </td>
        <td class="py-1.5 px-3 text-right whitespace-nowrap">
          ${actionCell}
        </td>
      </tr>
    `;
  }).join('');

  const headRowCls = pickTheme(theme, {
    crt: 'bg-emerald-950/95 text-emerald-400 border-b border-emerald-900',
    pride: 'bg-pink-100/95 text-purple-900 border-b border-pink-200',
    ftlm: 'bg-ftlm-cotton text-ftlm-ink border-b border-ftlm-ruleStrong'
  });
  const wrapperCls = pickTheme(theme, {
    crt: 'border-emerald-900/60 bg-black/60',
    pride: 'border-pink-200 bg-white',
    ftlm: 'border-ftlm-rule bg-ftlm-sheet'
  });
  const headingColorCls = pickTheme(theme, {
    crt: 'text-emerald-500',
    pride: 'text-pink-600',
    ftlm: 'text-ftlm-slate'
  });

  const renderHeaderCell = (label, colKey = null, extraCls = '') => {
    if (!interactive || !colKey) {
      return `<th class="py-1.5 px-3 ${extraCls}">${label}</th>`;
    }
    const isSorted = sortBy === colKey;
    const arrow = isSorted ? (sortDir === 'desc' ? ' ▼' : ' ▲') : ' ↕';
    const activeArrowCls = isSorted ? 'opacity-100' : 'opacity-40';
    return `
      <th class="py-1.5 px-3 ${extraCls}">
        <button
          type="button"
          onclick="window.toggleRecordExplorerSort && window.toggleRecordExplorerSort('${colKey}')"
          class="inline-flex items-center gap-0.5 uppercase tracking-wider font-bold cursor-pointer hover:underline whitespace-nowrap"
          title="Sort by ${escapeHtml(label)}"
        >
          <span>${label}</span>
          <span class="text-[9px] ${activeArrowCls}">${arrow}</span>
        </button>
      </th>
    `;
  };

  const titleText = headingLabel || `&gt; RANKS ${startIndex}–${startIndex + items.length - 1}:`;
  const hintText = interactive
    ? 'Click headers to sort • Click row for box score'
    : (mode === 'pride' ? 'Click row to view box score' : 'Click row to jump to matchup');
  const scrollCls = scrollable ? 'max-h-[640px] overflow-y-auto overflow-x-auto' : 'overflow-x-auto';
  const stickyTheadCls = scrollable ? 'sticky top-0 z-10' : '';

  return `
    <div class="mt-3 space-y-1.5">
      <div class="flex flex-wrap items-center justify-between gap-1 text-[11px] font-bold ${headingColorCls} uppercase tracking-wider px-1">
        <span>${titleText}</span>
        <span class="text-[10px] font-normal opacity-75">${hintText}</span>
      </div>
      <div class="${scrollCls} rounded border ${wrapperCls} shadow-sm">
        <table class="w-full min-w-[580px] text-left border-collapse text-xs">
          <thead class="${stickyTheadCls}">
            <tr class="${headRowCls} text-[10px] font-bold uppercase tracking-wider">
              ${renderHeaderCell('Rank', 'rank', 'whitespace-nowrap')}
              ${renderHeaderCell('Record Value', 'value', 'whitespace-nowrap')}
              ${renderHeaderCell('Manager & Team', 'owner')}
              ${showStageColumn ? '<th class="py-1.5 px-3 whitespace-nowrap">Round / Stage</th>' : ''}
              ${renderHeaderCell('Matchup Context', 'year')}
              <th class="py-1.5 px-3 text-right whitespace-nowrap">Box Score</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

/**
 * Builds the complete showcase block for a single category (Overview card or full Detail Explorer)
 */
export function buildSingleCategoryShowcaseHtml({
  catKey,
  leagueData,
  season = 'allTime',
  isModernEra = false,
  isDetailMode = false,
  explorerState = {},
  theme = CRT_THEME
}) {
  const mode = resolveThemeMode(theme);
  const { meta, title, badge, description } = getCategoryCopy(catKey, season);
  const scopeBadge = getScopeBadgeText(season, isModernEra);
  const showStageColumn = season === 'playoffs' || isCombinedScope(season);

  const containerClass = pickTheme(theme, {
    crt: 'crt-box rounded p-4 border border-emerald-800/80 bg-black/40 space-y-4',
    pride: 'rounded-2xl p-4 sm:p-5 border border-pink-200 bg-white shadow-sm space-y-4',
    ftlm: 'rounded p-4 border border-ftlm-rule bg-ftlm-sheet shadow-sm space-y-4'
  });
  const headerBorderCls = pickTheme(theme, {
    crt: 'border-emerald-900/80',
    pride: 'border-pink-100',
    ftlm: 'border-ftlm-rule'
  });
  const titleCls = pickTheme(theme, {
    crt: 'text-emerald-300 font-mono',
    pride: 'text-purple-950 font-fredoka',
    ftlm: 'text-ftlm-ink font-display'
  });
  const badgeCls = pickTheme(theme, {
    crt: 'bg-emerald-950 text-emerald-400 border border-emerald-800',
    pride: 'bg-pink-100 text-pink-800 border border-pink-200',
    ftlm: 'bg-ftlm-cotton text-ftlm-green border border-ftlm-rule'
  });
  const descCls = pickTheme(theme, {
    crt: 'text-emerald-400/80 font-mono',
    pride: 'text-purple-700/80 font-sans',
    ftlm: 'text-ftlm-slate font-sans'
  });
  const scopeCls = pickTheme(theme, {
    crt: 'font-mono bg-emerald-950/90 text-emerald-400 border border-emerald-700/80',
    pride: 'font-fredoka bg-purple-100 text-purple-800 border border-purple-200',
    ftlm: 'font-mono bg-ftlm-greenTint text-ftlm-green border border-ftlm-green/40'
  });
  const expandBtnCls = pickTheme(theme, {
    crt: 'px-2.5 py-1 rounded text-[10px] font-bold font-mono uppercase tracking-wider border border-emerald-600/80 bg-emerald-950/70 hover:bg-emerald-800 text-emerald-200 cursor-pointer whitespace-nowrap transition-colors',
    pride: 'px-2.5 py-1 rounded-full text-[10px] font-bold font-fredoka uppercase tracking-wider border border-pink-300 bg-pink-50 hover:bg-pink-100 text-pink-700 cursor-pointer whitespace-nowrap transition-colors',
    ftlm: 'px-2.5 py-1 rounded text-[10px] font-bold font-mono uppercase tracking-wider border border-ftlm-green bg-ftlm-cotton hover:bg-ftlm-green hover:text-ftlm-sheet text-ftlm-green cursor-pointer whitespace-nowrap transition-colors'
  });

  if (!isDetailMode) {
    const query = queryRecordLeaderboard({
      leagueData,
      metricKey: catKey,
      season,
      limit: 10
    });
    const top3 = query.items.slice(0, 3);
    const ranks4to10 = query.items.slice(3, 10);
    const totalCount = query.totalUnfiltered;
    const targetDepth = Math.min(100, totalCount || 100);

    let podiumHtml = '';
    if (top3.length === 0) {
      podiumHtml = `<div class="py-4 text-center text-xs ${mode === 'pride' ? 'text-purple-600' : mode === 'ftlm' ? 'text-ftlm-slate' : 'text-emerald-600'} italic">No records logged yet for this category</div>`;
    } else {
      const card1 = top3[0] ? buildPodiumCardHtml({ rank: 1, item: top3[0], theme }) : '';
      const card2 = top3[1] ? buildPodiumCardHtml({ rank: 2, item: top3[1], theme }) : '';
      const card3 = top3[2] ? buildPodiumCardHtml({ rank: 3, item: top3[2], theme }) : '';
      podiumHtml = `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end pt-2">
          ${card2}
          ${card1}
          ${card3}
        </div>
      `;
    }

    const tableHtml = buildLeaderboardTableHtml({
      items: ranks4to10,
      theme,
      startIndex: 4,
      showStageColumn
    });

    const footerCtaHtml = totalCount > 3
      ? `
        <div class="flex justify-center pt-1">
          <button
            type="button"
            onclick="window.openRecordExplorer && window.openRecordExplorer('${catKey}', '${escapeHtml(String(season))}', 100)"
            class="${expandBtnCls}"
          >
            🔍 Explore Top ${targetDepth} with Filter &amp; Sort (${totalCount} total) ➔
          </button>
        </div>
      `
      : '';

    return `
      <div class="${containerClass}" id="record-category-${catKey}">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b ${headerBorderCls} pb-2.5">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xl sm:text-2xl">${meta.icon}</span>
              <h3 class="text-base sm:text-lg font-black ${titleCls} uppercase tracking-wide">${mode === 'crt' ? '&gt; ' : ''}${escapeHtml(title)}</h3>
              <span class="px-2 py-0.5 rounded text-[10px] font-bold ${badgeCls}">${escapeHtml(badge)}</span>
            </div>
            <p class="text-xs ${descCls} mt-1 italic">${escapeHtml(description)}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
            <span class="text-[10px] px-2 py-0.5 rounded font-bold ${scopeCls}">${escapeHtml(scopeBadge)}</span>
            <button
              type="button"
              onclick="window.openRecordExplorer && window.openRecordExplorer('${catKey}', '${escapeHtml(String(season))}', 100)"
              class="${expandBtnCls}"
              title="Open Top 100 Detail Explorer for ${escapeHtml(title)}"
            >
              🔍 Top 100 Explorer ➔
            </button>
          </div>
        </div>

        ${podiumHtml}
        ${tableHtml}
        ${footerCtaHtml}
      </div>
    `;
  }

  // Detail Explorer Mode
  const effectiveLimit = explorerState.limit !== undefined ? Number(explorerState.limit) : 10;
  const manager = explorerState.manager || 'all';
  const seasonFilter = explorerState.seasonFilter || 'all';
  const stageFilter = explorerState.stageFilter || 'all';
  const search = explorerState.search || '';
  const sortBy = explorerState.sortBy || 'rank';
  const sortDir = explorerState.sortDir || 'asc';

  const query = queryRecordLeaderboard({
    leagueData,
    metricKey: catKey,
    season,
    manager,
    seasonFilter,
    stageFilter,
    search,
    sortBy,
    sortDir,
    limit: effectiveLimit
  });

  const controlsHtml = buildExplorerControlsHtml({
    catKey,
    season,
    limit: effectiveLimit,
    manager,
    seasonFilter,
    stageFilter,
    search,
    sortBy,
    sortDir,
    queryResult: query,
    theme
  });

  const showPodium = !query.isFiltered && query.isDefaultSort;
  let podiumHtml = '';
  let tableItems = query.items;
  let tableHeading = '';

  if (showPodium) {
    const top3 = query.items.slice(0, 3);
    tableItems = query.items.slice(3);
    const maxShownRank = Math.min(query.items.length, query.totalMatched);
    tableHeading = `&gt; RANKS 4–${maxShownRank} (TOP ${Math.min(effectiveLimit, query.totalMatched)}):`;

    if (top3.length === 0) {
      podiumHtml = `<div class="py-4 text-center text-xs ${mode === 'pride' ? 'text-purple-600' : mode === 'ftlm' ? 'text-ftlm-slate' : 'text-emerald-600'} italic">No records logged yet for this category</div>`;
    } else {
      const card1 = top3[0] ? buildPodiumCardHtml({ rank: 1, item: top3[0], theme }) : '';
      const card2 = top3[1] ? buildPodiumCardHtml({ rank: 2, item: top3[1], theme }) : '';
      const card3 = top3[2] ? buildPodiumCardHtml({ rank: 3, item: top3[2], theme }) : '';
      podiumHtml = `
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end pt-2">
          ${card2}
          ${card1}
          ${card3}
        </div>
      `;
    }
  } else {
    const noticeCls = pickTheme(theme, {
      crt: 'px-3 py-1.5 rounded border border-amber-600/60 bg-amber-950/30 text-amber-300 text-[11px] font-mono',
      pride: 'px-3 py-1.5 rounded-xl border border-purple-200 bg-purple-50 text-purple-800 text-[11px] font-sans',
      ftlm: 'px-3 py-1.5 rounded border border-ftlm-brassRule bg-ftlm-brassTint/60 text-ftlm-brass text-[11px] font-mono'
    });
    podiumHtml = `
      <div class="${noticeCls}">
        Showing filtered/sorted results — true all-time <strong>#rank</strong> preserved on every row.
      </div>
    `;
    tableHeading = `&gt; MATCHED RECORDS (${query.items.length} OF ${query.totalMatched}):`;
  }

  const tableHtml = buildLeaderboardTableHtml({
    items: tableItems,
    theme,
    startIndex: showPodium ? 4 : 1,
    interactive: true,
    sortBy,
    sortDir,
    headingLabel: tableHeading,
    showStageColumn,
    scrollable: tableItems.length > 15
  });

  const backBtnCls = pickTheme(theme, {
    crt: 'px-2 py-0.5 rounded text-[10px] font-bold font-mono border border-emerald-800 bg-black hover:bg-emerald-950 text-emerald-400 cursor-pointer whitespace-nowrap',
    pride: 'px-2.5 py-0.5 rounded-full text-[10px] font-bold font-fredoka border border-pink-200 bg-white hover:bg-pink-50 text-purple-800 cursor-pointer whitespace-nowrap',
    ftlm: 'px-2 py-0.5 rounded text-[10px] font-bold font-mono border border-ftlm-rule bg-ftlm-cotton hover:bg-ftlm-greenTint text-ftlm-ink cursor-pointer whitespace-nowrap'
  });

  return `
    <div class="${containerClass}" id="record-category-${catKey}">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b ${headerBorderCls} pb-2.5">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onclick="window.selectRecordCategory && window.selectRecordCategory('all')"
              class="${backBtnCls}"
            >← All Categories</button>
            <span class="text-xl sm:text-2xl">${meta.icon}</span>
            <h3 class="text-base sm:text-lg font-black ${titleCls} uppercase tracking-wide">${mode === 'crt' ? '&gt; ' : ''}${escapeHtml(title)}</h3>
            <span class="px-2 py-0.5 rounded text-[10px] font-bold ${badgeCls}">${escapeHtml(badge)}</span>
          </div>
          <p class="text-xs ${descCls} mt-1 italic">${escapeHtml(description)}</p>
        </div>
        <div class="flex items-center gap-1.5 self-start sm:self-auto">
          <span class="text-[10px] px-2 py-0.5 rounded font-bold ${scopeCls}">${escapeHtml(scopeBadge)}</span>
        </div>
      </div>

      ${controlsHtml}
      ${podiumHtml}
      ${tableHtml}
    </div>
  `;
}

/**
 * Builds the complete Records Showcase including Scope Switcher, Category Pills, and Overview/Detail Explorer.
 */
export function buildRecordsShowcaseHtml({
  leagueData,
  season = 'allTime',
  currentSeasonYear = null,
  selectedCategory = 'all',
  isModernEra = false,
  explorerState = {},
  theme = CRT_THEME
}) {
  const scopeBarHtml = buildRecordsScopeBarHtml({ season, currentSeasonYear, isModernEra, theme });
  const pillsHtml = buildRecordsCategoryPillsHtml({ selectedCategory, season, theme });

  const isDetailMode = Boolean(selectedCategory && selectedCategory !== 'all' && RECORD_KEYS.includes(selectedCategory));
  const categoriesToRender = isDetailMode ? [selectedCategory] : RECORD_KEYS;

  const categoryBlocksHtml = categoriesToRender.map(catKey => {
    return buildSingleCategoryShowcaseHtml({
      catKey,
      leagueData,
      season,
      isModernEra,
      isDetailMode,
      explorerState,
      theme
    });
  }).join('');

  return `
    <div class="space-y-4">
      ${scopeBarHtml}
      ${pillsHtml}
      <div class="space-y-6 mt-2">
        ${categoryBlocksHtml}
      </div>
    </div>
  `;
}
