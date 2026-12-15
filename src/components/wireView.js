/**
 * The Wire — FTLM Commissioner's Broadsheet Email Archive Component
 *
 * Renders Paul's verbatim weekly emails (Matchup Previews, Weekly Recaps,
 * Alternate Universe Standings, Playoff Dispatches, and Commissioner Notes)
 * as searchable aged-newsprint broadsheet clippings, plus a compact quick-link
 * strip for embedding inside the Matchups tab.
 */

import { escapeHtml } from '../core/sanitizer.js';

export const WIRE_CATEGORY_META = {
  all: { label: 'All Dispatches', icon: '🗞️' },
  recap: { label: 'Weekly Recaps', icon: '📝' },
  matchup_preview: { label: 'Matchup Previews', icon: '⚔️' },
  alternate_universe: { label: 'Alternate Universe', icon: '🌌' },
  playoffs: { label: 'Playoffs', icon: '🏆' },
  season_stats: { label: 'Season Stats & Awards', icon: '📊' },
  all_time_ledger: { label: 'All-Time Records', icon: '🏛️' },
  draft: { label: 'Draft', icon: '📋' },
  commissioner_note: { label: 'Commish Notes', icon: '🎩' }
};

export function formatWireDate(dateIso) {
  if (!dateIso) return 'Undated Dispatch';
  const d = new Date(dateIso);
  if (Number.isNaN(d.getTime())) return 'Undated Dispatch';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

export function filterWireEntries(entries = [], filters = {}) {
  const {
    season = 'all',
    category = 'all',
    owner = 'all',
    query = ''
  } = filters;

  const q = String(query || '').trim().toLowerCase();

  return (entries || []).filter(e => {
    if (season !== 'all' && String(e.season) !== String(season)) return false;
    if (category === 'playoffs') {
      if (!e.isPlayoff && e.category !== 'playoffs') return false;
    } else if (category !== 'all' && e.category !== category) {
      return false;
    }
    if (owner !== 'all' && !(e.mentionedOwners || []).includes(owner)) return false;
    if (q) {
      const hay = [
        e.title,
        e.subject,
        e.body,
        ...(e.mentionedOwners || []),
        ...(e.mentionedTeams || [])
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function buildWireTributeBannerHtml(archive = null) {
  const total = archive?.stats?.totalEntries || 0;
  const seasons = archive?.seasons || [];
  const seasonSpan = seasons.length > 1
    ? `${Math.min(...seasons)}–${Math.max(...seasons)}`
    : (seasons[0] ? String(seasons[0]) : '2026');
  const previews = archive?.stats?.totalMatchupPreviews || 0;

  return `
    <div class="ftlm-tribute-banner rounded border-y-2 border-ftlm-green border-x border-x-ftlm-rule bg-ftlm-sheet p-4 sm:p-5 mb-5 shadow-sm">
      <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-widest text-ftlm-brass font-bold">
            <span>🗞️ THE WIRE • EST. 2005</span>
            <span class="text-ftlm-green">•</span>
            <span>COMMISSIONER'S ARCHIVE</span>
          </div>
          <h2 class="text-lg sm:text-xl font-black font-editorial text-ftlm-ink tracking-tight">
            For the Love of Money — The Paul Buxton Broadsheet Archive
          </h2>
          <p class="text-xs sm:text-sm text-ftlm-slate font-broadsheet max-w-3xl leading-relaxed">
            For over 20 years — going all the way back to hand-calculating weekly scores from the newspaper sports section —
            Commissioner Paul has delivered weekly previews, recaps, rivalry streaks, playoff dispatches, and All-Time ledgers to our inboxes.
            Every dispatch below is preserved verbatim in his authentic voice so the entire league can revisit the lore in one place.
          </p>
        </div>
        <div class="grid grid-cols-3 gap-2 shrink-0 text-center font-mono">
          <div class="px-3 py-2 rounded bg-ftlm-greenTint border border-ftlm-greenRule">
            <div class="text-base font-extrabold text-ftlm-green">${total}</div>
            <div class="text-[10px] text-ftlm-slate uppercase font-semibold">Dispatches</div>
          </div>
          <div class="px-3 py-2 rounded bg-ftlm-greenTint border border-ftlm-greenRule">
            <div class="text-base font-extrabold text-ftlm-green">${escapeHtml(seasonSpan)}</div>
            <div class="text-[10px] text-ftlm-slate uppercase font-semibold">Seasons</div>
          </div>
          <div class="px-3 py-2 rounded bg-ftlm-greenTint border border-ftlm-greenRule">
            <div class="text-base font-extrabold text-ftlm-green">${previews}</div>
            <div class="text-[10px] text-ftlm-slate uppercase font-semibold">Matchups</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function buildWireEntryCardHtml(entry, { highlightId = null } = {}) {
  const meta = WIRE_CATEGORY_META[entry.category] || WIRE_CATEGORY_META.commissioner_note;
  const isHighlighted = highlightId && highlightId === entry.id;
  const dateStr = formatWireDate(entry.dateIso);

  let bodyHtml = '';

  if (entry.category === 'alternate_universe' && Array.isArray(entry.standings) && entry.standings.length > 0) {
    const introLine = (entry.paragraphs || [])[0] || 'Here is what the standings would look like if the top 6 highest scoring teams won every week.';
    const rowsHtml = entry.standings.map(s => `
      <tr class="border-b border-ftlm-rowRule hover:bg-ftlm-hover/70">
        <td class="py-1.5 px-2 font-mono font-bold text-ftlm-brass w-10">#${s.rank}</td>
        <td class="py-1.5 px-2 font-semibold text-ftlm-ink">${escapeHtml(s.team)}</td>
        <td class="py-1.5 px-2 text-xs text-ftlm-muted">${escapeHtml(s.owner || '—')}</td>
        <td class="py-1.5 px-2 font-mono font-bold text-right text-ftlm-green">${escapeHtml(s.record)}</td>
      </tr>
    `).join('');

    bodyHtml = `
      <p class="text-sm italic text-ftlm-slate font-broadsheet mb-3">${escapeHtml(introLine)}</p>
      <div class="overflow-x-auto rounded border border-ftlm-rule bg-ftlm-cotton">
        <table class="w-full text-left text-xs sm:text-sm">
          <thead class="bg-ftlm-header text-ftlm-green font-mono text-[11px] uppercase tracking-wider border-b border-ftlm-rule">
            <tr>
              <th class="py-1.5 px-2">Rk</th>
              <th class="py-1.5 px-2">Franchise</th>
              <th class="py-1.5 px-2">Manager</th>
              <th class="py-1.5 px-2 text-right">Alt. Record</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      ${entry.outroText ? `<p class="mt-3 text-sm text-ftlm-slate font-broadsheet leading-relaxed whitespace-pre-line">${escapeHtml(entry.outroText)}</p>` : ''}
    `;
  } else if (entry.category === 'matchup_preview' && Array.isArray(entry.matchups) && entry.matchups.length > 0) {
    bodyHtml = `
      ${entry.introText ? `<p class="text-sm text-ftlm-slate font-broadsheet mb-3 leading-relaxed whitespace-pre-line">${escapeHtml(entry.introText)}</p>` : ''}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
        ${entry.matchups.map(m => `
          <div class="p-3 rounded border ${m.isGameOfTheWeek ? 'border-ftlm-brassRule bg-ftlm-brassTint/55 ring-1 ring-ftlm-brassRule/50' : 'border-ftlm-rule bg-ftlm-sheet'} space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-1.5 border-b border-ftlm-rowRule pb-1.5">
              <div class="font-bold font-editorial text-sm text-ftlm-ink">
                ${escapeHtml(m.homeTeam)} <span class="text-ftlm-muted font-broadsheet font-normal italic">vs</span> ${escapeHtml(m.awayTeam)}
              </div>
              ${m.isGameOfTheWeek ? `<span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-ftlm-brassTint text-ftlm-brass border border-ftlm-brassRule uppercase tracking-wider">⭐ Game of the Week</span>` : ''}
            </div>
            <div class="flex flex-wrap gap-1.5 text-[11px] font-mono text-ftlm-slate">
              ${m.h2h ? `<span class="px-1.5 py-0.5 rounded bg-ftlm-cotton border border-ftlm-rule">Reg: <strong class="text-ftlm-green">${escapeHtml(m.h2h)}</strong></span>` : ''}
              ${m.streak ? `<span class="px-1.5 py-0.5 rounded bg-ftlm-cotton border border-ftlm-rule">Streak: <strong class="text-ftlm-ink">${escapeHtml(m.streak)}</strong></span>` : ''}
              ${m.playoffs ? `<span class="px-1.5 py-0.5 rounded bg-ftlm-cotton border border-ftlm-rule">Playoffs: <strong class="text-ftlm-brass">${escapeHtml(m.playoffs)}</strong></span>` : ''}
            </div>
            <p class="text-xs sm:text-sm leading-relaxed text-ftlm-ink font-broadsheet">${escapeHtml(m.writeup)}</p>
          </div>
        `).join('')}
      </div>
    `;
  } else if (entry.category === 'season_stats' || entry.category === 'all_time_ledger') {
    const blocks = (entry.paragraphs && entry.paragraphs.length > 0)
      ? entry.paragraphs
      : [entry.body || ''];
    bodyHtml = `
      <div class="grid grid-cols-1 ${blocks.length >= 4 ? 'lg:grid-cols-2' : ''} gap-3">
        ${blocks.map(block => {
          const lines = block.split('\n');
          const first = lines[0] || '';
          const rest = lines.slice(1).join('\n');
          const hasHeading = lines.length > 1 && (/:$/.test(first.trim()) || first.trim().length <= 48);
          return hasHeading
            ? `
              <div class="rounded border border-ftlm-rule bg-ftlm-sheet p-3">
                <div class="font-mono text-xs font-extrabold uppercase tracking-wider text-ftlm-green border-b border-ftlm-rowRule pb-1 mb-2">${escapeHtml(first)}</div>
                <pre class="font-mono text-[11.5px] leading-relaxed text-ftlm-ink whitespace-pre-wrap break-words m-0">${escapeHtml(rest)}</pre>
              </div>
            `
            : `
              <div class="rounded border border-ftlm-rule bg-ftlm-sheet p-3">
                <pre class="font-mono text-[11.5px] leading-relaxed text-ftlm-ink whitespace-pre-wrap break-words m-0">${escapeHtml(block)}</pre>
              </div>
            `;
        }).join('')}
      </div>
    `;
  } else {
    const paras = (entry.paragraphs && entry.paragraphs.length > 0)
      ? entry.paragraphs
      : [entry.body || ''];
    bodyHtml = `
      <div class="space-y-3 text-sm leading-relaxed text-ftlm-ink font-broadsheet">
        ${paras.map(p => `<p class="whitespace-pre-line">${escapeHtml(p)}</p>`).join('')}
      </div>
    `;
  }

  const ownerTags = (entry.mentionedOwners || []).map(o => `
    <button type="button" onclick="window.setWireOwnerFilter && window.setWireOwnerFilter('${escapeHtml(o).replace(/'/g, "\\'")}')" class="px-1.5 py-0.5 rounded text-[10px] font-mono bg-ftlm-sheet hover:bg-ftlm-greenTint hover:text-ftlm-green hover:border-ftlm-greenRule text-ftlm-slate border border-ftlm-rule cursor-pointer transition-colors">
      ${escapeHtml(o)}
    </button>
  `).join('');

  return `
    <article id="wire-entry-${escapeHtml(entry.id)}" class="ftlm-clipping rounded border ${isHighlighted ? 'border-2 border-ftlm-green ring-2 ring-ftlm-greenRule' : 'border-ftlm-rule'} bg-ftlm-cotton text-ftlm-ink p-4 sm:p-5 shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b-2 border-double border-ftlm-green/40">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-ftlm-muted">
            <span class="px-2 py-0.5 rounded bg-ftlm-green text-ftlm-sheet font-bold">${meta.icon} ${escapeHtml(meta.label)}</span>
            ${entry.isPlayoff ? `<span class="px-1.5 py-0.5 rounded bg-ftlm-brassTint text-ftlm-brass border border-ftlm-brassRule font-bold">🏆 PLAYOFFS</span>` : ''}
            ${entry.season ? `<span class="font-bold text-ftlm-green">${entry.season}</span>` : ''}
            ${entry.week !== null && entry.week !== undefined ? `<span>• Week ${entry.week}</span>` : ''}
          </div>
          <h3 class="text-base sm:text-lg font-extrabold font-editorial text-ftlm-ink tracking-tight">${escapeHtml(entry.title)}</h3>
        </div>
        <div class="text-right font-mono text-[11px] text-ftlm-muted">
          <div>${escapeHtml(dateStr)}</div>
          <div class="text-[10px] opacity-90">By ${escapeHtml(entry.author || 'Paul')} • ${entry.wordCount || 0} words</div>
        </div>
      </div>

      ${bodyHtml}

      ${ownerTags ? `
        <div class="mt-4 pt-2.5 border-t border-ftlm-rowRule flex flex-wrap items-center gap-1.5">
          <span class="text-[10px] font-mono uppercase tracking-wider text-ftlm-muted mr-1">Mentioned:</span>
          ${ownerTags}
        </div>
      ` : ''}
    </article>
  `;
}

export function buildWireArchiveHtml({ archive = null, filters = {}, highlightId = null } = {}) {
  const entries = archive?.entries || [];
  const seasons = archive?.seasons || [];
  const activeSeason = filters.season ?? 'all';
  const activeCategory = filters.category ?? 'all';
  const activeOwner = filters.owner ?? 'all';
  const activeQuery = filters.query ?? '';

  const allOwners = [...new Set(entries.flatMap(e => e.mentionedOwners || []))].sort();
  const filtered = filterWireEntries(entries, {
    season: activeSeason,
    category: activeCategory,
    owner: activeOwner,
    query: activeQuery
  });

  const categoryButtons = ['all', 'recap', 'matchup_preview', 'playoffs', 'alternate_universe', 'season_stats', 'all_time_ledger', 'commissioner_note']
    .filter(cat => {
      if (cat === 'all') return true;
      if (cat === 'playoffs') return entries.some(e => e.isPlayoff || e.category === 'playoffs');
      return entries.some(e => e.category === cat);
    })
    .map(cat => {
      const m = WIRE_CATEGORY_META[cat];
      const active = activeCategory === cat;
      return `
        <button type="button" onclick="window.setWireCategoryFilter && window.setWireCategoryFilter('${cat}')" class="px-2.5 py-1.5 rounded text-xs font-mono font-bold border transition-colors cursor-pointer whitespace-nowrap ${active ? 'bg-ftlm-green text-ftlm-sheet border-ftlm-green shadow-sm' : 'bg-ftlm-cotton text-ftlm-slate border-ftlm-rule hover:border-ftlm-green hover:bg-ftlm-greenTint hover:text-ftlm-green'}">
          ${m.icon} ${escapeHtml(m.label)}
        </button>
      `;
    }).join('');

  const listHtml = filtered.length > 0
    ? filtered.map(e => buildWireEntryCardHtml(e, { highlightId })).join('')
    : `
      <div class="rounded border border-ftlm-rule bg-ftlm-sheet p-8 text-center">
        <div class="text-sm font-mono font-bold text-ftlm-green mb-1">NO DISPATCHES MATCH YOUR FILTERS</div>
        <p class="text-xs text-ftlm-muted font-broadsheet">Try clearing the keyword search or switching season/category filters.</p>
      </div>
    `;

  return `
    ${buildWireTributeBannerHtml(archive)}

    <div class="rounded border border-ftlm-rule bg-ftlm-sheet p-3.5 mb-5 space-y-3 shadow-sm">
      <div class="flex flex-wrap items-center gap-2 overflow-x-auto pb-1">
        ${categoryButtons}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
        <select aria-label="Filter by season" onchange="window.setWireSeasonFilter && window.setWireSeasonFilter(this.value)" class="bg-ftlm-cotton text-ftlm-ink border border-ftlm-rule rounded px-2.5 py-1.5">
          <option value="all" ${activeSeason === 'all' ? 'selected' : ''}>All Seasons (${seasons.length})</option>
          ${seasons.map(y => `<option value="${y}" ${String(activeSeason) === String(y) ? 'selected' : ''}>Season ${y}</option>`).join('')}
        </select>

        <select aria-label="Filter by manager" onchange="window.setWireOwnerFilter && window.setWireOwnerFilter(this.value)" class="bg-ftlm-cotton text-ftlm-ink border border-ftlm-rule rounded px-2.5 py-1.5">
          <option value="all" ${activeOwner === 'all' ? 'selected' : ''}>All Managers</option>
          ${allOwners.map(o => `<option value="${escapeHtml(o)}" ${activeOwner === o ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}
        </select>

        <input type="search" aria-label="Search The Wire archive" value="${escapeHtml(activeQuery)}" placeholder="Search clippings (e.g. D'Oh, 200 burger)..." oninput="window.setWireSearchQuery && window.setWireSearchQuery(this.value)" class="bg-ftlm-cotton text-ftlm-ink placeholder-ftlm-muted border border-ftlm-rule rounded px-2.5 py-1.5" />
      </div>
      <div class="text-[11px] font-mono text-ftlm-muted">
        Showing <strong class="text-ftlm-green">${filtered.length}</strong> of ${entries.length} archived dispatches
      </div>
    </div>

    <div class="space-y-4">
      ${listHtml}
    </div>
  `;
}

export function buildMatchupWireStripHtml(weekCommentary) {
  if (!weekCommentary || !weekCommentary.wireIds) return '';
  const { previewId, recapId, alternateUniverseId } = weekCommentary.wireIds;
  if (!previewId && !recapId && !alternateUniverseId) return '';

  const buttons = [];
  if (recapId) {
    buttons.push(`<button type="button" onclick="window.openWireEntry && window.openWireEntry('${escapeHtml(recapId)}')" class="px-2.5 py-1 rounded text-[11px] font-mono font-bold bg-ftlm-cotton hover:bg-ftlm-green hover:text-ftlm-sheet text-ftlm-green border border-ftlm-greenRule transition-colors cursor-pointer">📝 Read Paul's Recap</button>`);
  }
  if (previewId) {
    buttons.push(`<button type="button" onclick="window.openWireEntry && window.openWireEntry('${escapeHtml(previewId)}')" class="px-2.5 py-1 rounded text-[11px] font-mono font-bold bg-ftlm-cotton hover:bg-ftlm-green hover:text-ftlm-sheet text-ftlm-green border border-ftlm-greenRule transition-colors cursor-pointer">⚔️ Original Previews Email</button>`);
  }
  if (alternateUniverseId) {
    buttons.push(`<button type="button" onclick="window.openWireEntry && window.openWireEntry('${escapeHtml(alternateUniverseId)}')" class="px-2.5 py-1 rounded text-[11px] font-mono font-bold bg-ftlm-cotton hover:bg-ftlm-green hover:text-ftlm-sheet text-ftlm-green border border-ftlm-greenRule transition-colors cursor-pointer">🌌 Alternate Universe</button>`);
  }

  const excerpt = weekCommentary.recapExcerpt
    ? `<p class="text-xs text-ftlm-slate font-broadsheet italic mt-2 leading-relaxed">“${escapeHtml(weekCommentary.recapExcerpt)}”</p>`
    : '';

  return `
    <div class="rounded border border-ftlm-greenRule bg-ftlm-greenTint/80 p-3.5 mb-4 shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs font-mono font-bold text-ftlm-green uppercase tracking-wider">🗞️ From The Wire — Commissioner's Dispatches</span>
        <div class="flex flex-wrap items-center gap-1.5">${buttons.join('')}</div>
      </div>
      ${excerpt}
    </div>
  `;
}
