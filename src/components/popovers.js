/**
 * Shared Popover & Tooltip UI Builders
 */

import { getStatCardTop5, normalizeRecordMetricKey } from '../analytics/statRecords.js';
import { getPlayerRingInfo } from '../analytics/rings.js';
import { getPlayerLifetimeDraftHistory } from '../analytics/draft.js';
import { CRT_THEME, pickTheme, resolveThemeMode } from '../theme/theme.js';
import { escapeHtml } from '../core/sanitizer.js';

/**
 * Builds the Top 5 stat record breakdown popover.
 * @param {object} params 
 * @returns {string} HTML string
 */
export function buildStatCardTop5Popover({
  cardTitle,
  metricKey,
  season,
  rowPopDir = '',
  leagueData,
  theme = CRT_THEME
}) {
  const mode = resolveThemeMode(theme);
  const canonicalKey = normalizeRecordMetricKey(metricKey);
  const seasonLabel = season === 'allTime'
    ? 'ALL-TIME REGULAR'
    : (season === 'playoffs'
      ? 'ALL-TIME PLAYOFFS'
      : ((season === 'combined' || season === 'allGames') ? 'REG + PLAYOFFS' : `${season} SEASON`));
  const top5 = getStatCardTop5(leagueData, metricKey, season);
  const cfg = theme.statPopover;

  const rowsHtml = top5.map((item, i) => {
    const hasMatchup = item.year && item.week;
    const safeOwner = (item.owner || '').replace(/'/g, "\\'");
    const safeOppOwner = (item.oppOwner || '').replace(/'/g, "\\'");
    const clickAttr = hasMatchup
      ? `onclick="event.stopPropagation(); window.jumpToMatchup(${item.year}, ${item.week}, '${safeOwner}', '${safeOppOwner}')"`
      : '';
    const hoverClass = hasMatchup
      ? pickTheme(theme, {
          crt: 'cursor-pointer hover:bg-emerald-900/60 hover:scale-[1.01] transition-all group',
          pride: 'cursor-pointer hover:bg-pink-50 hover:scale-[1.01] transition-all group',
          ftlm: 'cursor-pointer hover:bg-ftlm-greenTint transition-all group'
        })
      : '';
    const jumpHint = hasMatchup
      ? `<span class="text-[9px] opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono ${mode === 'pride' ? 'text-pink-600' : (mode === 'ftlm' ? 'text-ftlm-green' : 'text-amber-400')} font-bold">➔ Jump</span>`
      : '';

    return `
      <div class="${cfg.rowClass} ${hoverClass}" ${clickAttr} title="${hasMatchup ? `Click to jump to ${item.year} Week ${item.week} Matchup` : ''}">
        <div>
          <span class="${cfg.ownerClass}">#${i + 1} ${escapeHtml(item.owner)}</span>
          <span class="${cfg.subClass}">${escapeHtml(item.sub)}</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="${cfg.valClass}">${escapeHtml(item.valStr)}</span>
          ${jumpHint}
        </div>
      </div>
    `;
  }).join('');

  const footerBorderCls = pickTheme(theme, {
    crt: 'border-emerald-800/80',
    pride: 'border-pink-200',
    ftlm: 'border-ftlm-rule'
  });
  const exploreBtnCls = pickTheme(theme, {
    crt: 'text-[10px] font-bold font-mono text-amber-300 hover:text-amber-200 cursor-pointer',
    pride: 'text-[10px] font-bold font-fredoka text-pink-600 hover:text-purple-700 cursor-pointer',
    ftlm: 'text-[10px] font-bold font-mono text-ftlm-green hover:underline cursor-pointer'
  });

  return `
    <div class="tooltip-content${rowPopDir} ${cfg.containerClass}">
      <div class="${cfg.headerClass}">&gt; TOP 5: ${escapeHtml(cardTitle)} (${seasonLabel})</div>
      ${rowsHtml || `<div class="${cfg.emptyClass}">No data records found</div>`}
      <div class="pt-1.5 mt-1 border-t ${footerBorderCls} flex justify-end">
        <button type="button" onclick="event.stopPropagation(); window.openRecordExplorer && window.openRecordExplorer('${escapeHtml(canonicalKey)}', '${escapeHtml(String(season))}', 100)" class="${exploreBtnCls}">
          🔍 Full Top 100 &amp; Filter ➔
        </button>
      </div>
    </div>
  `;
}

/**
 * Builds the lifetime draft history popover for a player.
 * @param {object} params 
 * @returns {string} HTML string
 */
export function getPlayerLifetimeDraftPopover({
  playerName,
  rowPopDir = '',
  leagueData,
  theme = CRT_THEME
}) {
  const history = getPlayerLifetimeDraftHistory(leagueData, playerName);
  if (history.length === 0) return '';
  const cfg = theme.draftPopover;

  const rowsHtml = history.map(h => `
    <div class="${cfg.rowClass}">
      <div>
        <span class="${cfg.yearRoundClass}">${h.year} Round ${h.round}</span>
        <span class="${cfg.pickSubClass}">Pick #${h.overallPick} (R${h.round}P${h.pickInRound})</span>
      </div>
      <div class="text-right">
        <span class="${cfg.ownerClass}">${h.ownerName}</span>
        <span class="${cfg.teamClass}">${h.teamName}</span>
      </div>
    </div>
  `).join('');

  return `
    <div class="tooltip-content${rowPopDir} ${cfg.containerClass}">
      <div class="${cfg.headerClass}">
        <span>🏈 ${playerName}</span>
        <span class="${cfg.countBadgeClass}">${history.length}x Drafted</span>
      </div>
      <div class="${cfg.subtitleClass}">Lifetime League Draft History:</div>
      ${rowsHtml}
    </div>
  `;
}

/**
 * Builds the championship ring badge & ceremony popover for a player.
 * @param {object} params 
 * @returns {string} HTML string
 */
export function getPlayerRingBadgeHtml({
  playerName,
  leagueData,
  theme = CRT_THEME
}) {
  const ringInfo = getPlayerRingInfo(leagueData, playerName);
  if (!ringInfo || ringInfo.ringsCount === 0) return '';
  const cfg = theme.ring;

  const ringsCount = ringInfo.ringsCount;
  const ringBadgeText = ringsCount > 1 ? `💍 x${ringsCount}` : `💍`;

  const isPride = theme.name === 'pride';
  const rowsHtml = ringInfo.rings.map(r => {
    const titleWk = r.year >= 2021 ? 17 : 16;
    const clickAttr = `onclick="event.stopPropagation(); window.jumpToMatchup(${r.year}, ${titleWk}, '${(r.owner || '').replace(/'/g, "\\'")}')"`;
    return `
      <div class="${cfg.rowClass} cursor-pointer ${isPride ? 'hover:bg-pink-50' : 'hover:bg-emerald-950/60'} px-1 py-1 rounded transition-colors group/ring" ${clickAttr} title="Jump to ${r.year} Title Matchup">
        <div>
          <span class="${cfg.titleClass}">🏆 ${r.year} Champion (Ring #${r.ringNumber})</span>
          <span class="${cfg.roleClass}">${r.role} • ${r.draftInfo || 'Championship Roster'}</span>
        </div>
        <div class="text-right flex flex-col items-end shrink-0 ml-2">
          <span class="${cfg.ownerClass}">${r.owner}</span>
          <span class="text-[9px] opacity-0 group-hover/ring:opacity-100 transition-opacity font-mono font-bold ${isPride ? 'text-pink-600' : 'text-amber-400'}">📋 Title Box ➔</span>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="tooltip-trigger inline-block ml-1 cursor-pointer">
      <span class="${cfg.badgeClass}">${ringBadgeText}</span>
      <div class="tooltip-content ${cfg.containerClass}">
        <div class="${cfg.headerClass}">
          <span>💍 ${ringInfo.player}</span>
          <span class="${cfg.countBadgeClass}">${ringsCount} Championship Ring${ringsCount > 1 ? 's' : ''}</span>
        </div>
        <div class="${cfg.subtitleClass}">Championship Ring History:</div>
        ${rowsHtml}
        <div class="text-[9px] ${isPride ? 'text-pink-600' : 'text-amber-400'} font-bold pt-1 mt-1 border-t border-current/20 text-center font-mono">
          💡 Click any ring to jump to title game
        </div>
      </div>
    </div>
  `;
}
