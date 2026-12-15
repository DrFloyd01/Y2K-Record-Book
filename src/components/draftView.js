/**
 * Draft Board, Champion Draft Provenance, & Player Draft History View Renderers
 */
import { CRT_THEME, pickTheme, resolveThemeMode } from '../theme/theme.js';

/**
 * Returns theme-aware button class string for Franchise Profile draft-year pills
 */
export function getFranchiseDraftYearButtonClass(isActive, theme = CRT_THEME) {
  return pickTheme(theme, {
    crt: isActive
      ? 'franchise-draft-year-btn px-2.5 py-1 text-xs rounded border transition-all bg-emerald-950 border-emerald-400 text-emerald-300 font-extrabold shadow-[0_0_6px_rgba(0,255,102,0.3)]'
      : 'franchise-draft-year-btn px-2.5 py-1 text-xs rounded border transition-all bg-black border-emerald-900 text-emerald-600 hover:border-emerald-700 hover:text-emerald-400 font-bold',
    pride: isActive
      ? 'franchise-draft-year-btn px-2.5 py-1 text-xs rounded-xl border transition-all bg-pink-100/90 border-pink-400 text-pink-700 font-black shadow-sm font-fredoka'
      : 'franchise-draft-year-btn px-2.5 py-1 text-xs rounded-xl border transition-all bg-white border-pink-200 text-purple-700 hover:border-purple-300 hover:text-pink-600 font-bold font-fredoka'
  });
}

/**
 * Builds the inner HTML table (or empty notice) for a franchise's picks in a given draft year
 */
export function buildFranchiseDraftPicksHtml({ owner, year, seasonData = {}, theme = CRT_THEME }) {
  const isCrt = resolveThemeMode(theme) === 'crt';
  const sData = seasonData[year] || seasonData[String(year)];

  if (!sData || !sData.draftPicks) {
    return isCrt
      ? `<div class="p-4 text-center text-xs text-emerald-500 font-mono">No draft records found for ${year}.</div>`
      : `<div class="p-4 text-center text-xs text-purple-600 font-sans">No draft records found for ${year}.</div>`;
  }

  const ownerPicks = sData.draftPicks
    .filter(p => p.ownerName === owner && p.player && p.player !== 'Empty / Bye')
    .sort((a, b) => (a.overallPick || 0) - (b.overallPick || 0));

  if (ownerPicks.length === 0) {
    return isCrt
      ? `<div class="p-4 text-center text-xs text-emerald-500 font-mono">No draft picks recorded for ${owner} in ${year}.</div>`
      : `<div class="p-4 text-center text-xs text-purple-600 font-sans">No draft picks recorded for ${owner} in ${year}.</div>`;
  }

  const pickRows = ownerPicks.map(p => {
    const pName = p.playerName || p.player || 'Unknown Player';
    const pos = p.position || p.pos || '-';
    const rnd = p.round || '-';
    const pickNum = p.pickInRound ? `${p.round}.${p.pickInRound < 10 ? '0' : ''}${p.pickInRound}` : (p.overallPick || '-');
    const ovr = p.overallPick ? `#${p.overallPick}` : '-';
    const team = p.teamName || '-';

    return isCrt ? `
      <tr class="border-b border-emerald-950/80 hover:bg-emerald-950/30 transition-colors">
        <td class="p-2.5 font-mono font-bold text-emerald-400 text-center">${rnd}</td>
        <td class="p-2.5 font-mono font-bold text-emerald-300 text-center">${pickNum} <span class="text-[10px] text-emerald-600">(${ovr})</span></td>
        <td class="p-2.5 font-bold text-emerald-300 font-mono">${pName}</td>
        <td class="p-2.5 text-center font-mono font-bold text-amber-400"><span class="px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-600/60 text-[11px]">${pos}</span></td>
        <td class="p-2.5 font-mono text-emerald-500 text-xs">${team}</td>
      </tr>
    ` : `
      <tr class="border-b border-pink-100 hover:bg-pink-50/50 transition-colors">
        <td class="p-2.5 font-mono font-bold text-pink-700 text-center">${rnd}</td>
        <td class="p-2.5 font-mono font-bold text-purple-900 text-center">${pickNum} <span class="text-[10px] text-purple-500">(${ovr})</span></td>
        <td class="p-2.5 font-bold text-pink-700">${pName}</td>
        <td class="p-2.5 text-center font-bold"><span class="px-2 py-0.5 rounded-full bg-pink-100 border border-pink-300 text-pink-800 text-[11px]">${pos}</span></td>
        <td class="p-2.5 font-sans text-purple-700 text-xs">${team}</td>
      </tr>
    `;
  }).join('');

  return isCrt ? `
    <table class="w-full min-w-[680px] text-xs text-left border-collapse font-mono">
      <thead class="bg-[#052611] text-emerald-300 font-bold border-b border-emerald-600 text-xs">
        <tr>
          <th class="p-2.5 text-center w-16">ROUND</th>
          <th class="p-2.5 text-center w-28">PICK</th>
          <th class="p-2.5">PLAYER SELECTED</th>
          <th class="p-2.5 text-center w-20">POS</th>
          <th class="p-2.5">FRANCHISE NAME</th>
        </tr>
      </thead>
      <tbody>
        ${pickRows}
      </tbody>
    </table>
  ` : `
    <table class="w-full min-w-[680px] text-xs text-left border-collapse">
      <thead class="bg-pink-50/90 text-pink-600 font-bold border-b border-purple-200 text-xs">
        <tr>
          <th class="p-2.5 text-center w-16">ROUND</th>
          <th class="p-2.5 text-center w-28">PICK</th>
          <th class="p-2.5">PLAYER SELECTED</th>
          <th class="p-2.5 text-center w-20">POS</th>
          <th class="p-2.5">FRANCHISE NAME</th>
        </tr>
      </thead>
      <tbody>
        ${pickRows}
      </tbody>
    </table>
  `;
}

/**
 * Returns theme-aware button class string for the main Draft tab season selector buttons
 */
export function getDraftSeasonButtonClass(isActive, theme = CRT_THEME) {
  return pickTheme(theme, {
    crt: `px-2.5 py-1 text-xs font-bold transition-all border ${isActive ? 'bg-emerald-900 text-emerald-300 border-emerald-400' : 'bg-black text-emerald-600 border-emerald-900 hover:border-emerald-700'}`,
    pride: `px-2.5 py-1 text-xs font-bold transition-all border ${isActive ? 'bg-pink-100/90 text-pink-700 border-pink-400' : 'bg-white text-purple-700 border-pink-200 hover:border-purple-200'}`
  });
}

/**
 * Resolves the draft order list for a given season, including the inaugural 2018 synthesis fallback
 */
export function resolveDraftOrderList({ year, draftOrders = {}, seasonData = {} }) {
  const key = String(year);
  let draftList = draftOrders ? (draftOrders[year] || draftOrders[key]) : null;
  const yrInt = parseInt(year, 10);

  if (!draftList && yrInt === 2018 && seasonData['2018']) {
    const sStandings = seasonData['2018'].standings || [];
    const picksR1 = seasonData['2018'].draftPicks ? seasonData['2018'].draftPicks.slice(0, 10) : [];
    draftList = picksR1.map(p => {
      const st = sStandings.find(s => s.ownerName === p.ownerName);
      return {
        pick: p.pickInRound,
        teamName: p.teamName,
        ownerName: p.ownerName,
        prevRank: 'Inaugural Draft',
        prevRecord: '-',
        curRank: st ? st.rank : '-',
        curRecord: st ? `${st.wins}-${st.losses}` : '-'
      };
    });
  }

  return draftList || null;
}

/**
 * Builds the Champion Draft Slot & Title Roster Provenance grid HTML for the Draft tab
 */
export function buildDraftInsightsHtml({
  year,
  draftList,
  champ = null,
  championshipRoster = null,
  cupName = 'League Cup',
  getPlayerRingBadgeHtml = () => '',
  theme = CRT_THEME
}) {
  const isCrt = resolveThemeMode(theme) === 'crt';

  if (!draftList || draftList.length === 0) {
    return isCrt ? `
      <div class="crt-box p-3 rounded col-span-1 sm:col-span-3 text-center">
        <span class="text-[10px] uppercase font-bold text-amber-400 block">⚠️ ${year} DRAFT LOG PENDING</span>
        <span class="text-xs text-emerald-500 block mt-1">Official standings & matchup history intact.</span>
      </div>
    ` : `
      <div class="crt-box p-3 rounded-2xl col-span-1 sm:col-span-3 text-center bg-white border-2 border-pink-200">
        <span class="text-[10px] uppercase font-bold text-amber-800 block">⚠️ ${year} DRAFT LOG PENDING</span>
        <span class="text-xs text-purple-700 block mt-1">Official standings & matchup history intact.</span>
      </div>
    `;
  }

  let champDraftPick = '-';
  if (champ) {
    const champPickObj = draftList.find(d => d.ownerName === champ.firstOwner);
    if (champPickObj) {
      champDraftPick = `Pick #${champPickObj.pick} (${champ.firstOwner})`;
    } else {
      champDraftPick = `${champ.firstOwner} (${champ.firstTeam})`;
    }
  }

  let titleProvenanceHtml = '';
  const rData = championshipRoster || null;
  if (rData && champ) {
    const startersItems = (rData.starters || []).map(s => {
      const rBadge = getPlayerRingBadgeHtml(s.player);
      return isCrt ? `
        <div class="flex items-start justify-between py-1 border-b border-emerald-950/80 text-[11px] font-mono">
          <div>
            <span class="font-bold text-emerald-300"><span class="text-amber-400 font-semibold w-10 inline-block">${s.pos}</span>${s.player}${rBadge}</span>
            <span class="text-[10px] text-emerald-500 block pl-10">${s.draftInfo || s.acq || 'Championship Roster'}</span>
          </div>
          <span class="text-[9px] px-1.5 py-0.5 rounded ${s.acq === 'Draft' ? 'bg-emerald-950 text-emerald-400 border border-emerald-700' : 'bg-amber-950/70 text-amber-300 border border-amber-600'} font-bold">${s.acq || 'FA/Trade'}</span>
        </div>
      ` : `
        <div class="flex items-start justify-between py-1 border-b border-pink-100 text-[11px] font-sans">
          <div>
            <span class="font-bold text-purple-950"><span class="text-pink-600 font-semibold w-10 inline-block">${s.pos}</span>${s.player}${rBadge}</span>
            <span class="text-[10px] text-purple-700 block pl-10">${s.draftInfo || s.acq || 'Championship Roster'}</span>
          </div>
          <span class="text-[9px] px-1.5 py-0.5 rounded-full ${s.acq === 'Draft' ? 'bg-pink-100 text-pink-700 border border-pink-300' : 'bg-amber-100 text-amber-800 border border-amber-300'} font-bold">${s.acq || 'FA/Trade'}</span>
        </div>
      `;
    }).join('');

    const benchItems = (rData.bench || []).map(b => {
      const rBadge = getPlayerRingBadgeHtml(b.player);
      return isCrt ? `
        <div class="flex items-start justify-between py-1 border-b border-emerald-950/80 text-[11px] font-mono">
          <div>
            <span class="font-bold text-emerald-400"><span class="text-emerald-600 font-semibold w-10 inline-block">${b.pos || 'BN'}</span>${b.player}${rBadge}</span>
            <span class="text-[10px] text-emerald-500 block pl-10">${b.draftInfo || b.acq || 'Free Agent'}</span>
          </div>
          <span class="text-[9px] px-1.5 py-0.5 rounded ${b.acq === 'Draft' ? 'bg-emerald-950 text-emerald-400 border border-emerald-700' : 'bg-amber-950/70 text-amber-300 border border-amber-600'} font-bold">${b.acq || 'FA/Trade'}</span>
        </div>
      ` : `
        <div class="flex items-start justify-between py-1 border-b border-pink-100 text-[11px] font-sans">
          <div>
            <span class="font-bold text-purple-900"><span class="text-purple-600 font-semibold w-10 inline-block">${b.pos || 'BN'}</span>${b.player}${rBadge}</span>
            <span class="text-[10px] text-purple-700 block pl-10">${b.draftInfo || b.acq || 'Free Agent'}</span>
          </div>
          <span class="text-[9px] px-1.5 py-0.5 rounded-full ${b.acq === 'Draft' ? 'bg-pink-100 text-pink-700 border border-pink-300' : 'bg-amber-100 text-amber-800 border border-amber-300'} font-bold">${b.acq || 'FA/Trade'}</span>
        </div>
      `;
    }).join('');

    const draftedItems = (rData.draftedContributors || []).map(d => {
      const rBadge = getPlayerRingBadgeHtml(d.player);
      return isCrt ? `
        <div class="flex items-start justify-between py-1 border-b border-emerald-950/80 text-[11px] font-mono">
          <div>
            <span class="font-medium text-emerald-400/90"><span class="text-amber-500 font-semibold w-10 inline-block">${d.pos || 'D'}</span>${d.player}${rBadge}</span>
            <span class="text-[10px] text-amber-400/90 block pl-10">${d.draftInfo}</span>
          </div>
          <span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-400 border border-emerald-800 font-bold">Ring Recipient</span>
        </div>
      ` : `
        <div class="flex items-start justify-between py-1 border-b border-pink-100 text-[11px] font-sans">
          <div>
            <span class="font-medium text-purple-900/90"><span class="text-amber-700 font-semibold w-10 inline-block">${d.pos || 'D'}</span>${d.player}${rBadge}</span>
            <span class="text-[10px] text-amber-800 block pl-10">${d.draftInfo}</span>
          </div>
          <span class="text-[9px] px-1.5 py-0.5 rounded-full bg-pink-100 text-pink-700 border border-pink-300 font-bold">Ring Recipient</span>
        </div>
      `;
    }).join('');

    const startersLen = (rData.starters || []).length;
    const benchLen = (rData.bench || []).length;
    const draftedLen = (rData.draftedContributors || []).length;
    const totalRings = rData.totalRingsAwarded || (startersLen + benchLen + draftedLen);

    titleProvenanceHtml = isCrt ? `
      <div class="mt-3 p-3 bg-black/90 border-2 border-emerald-600 rounded text-left font-mono">
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-emerald-800 pb-2 mb-3 gap-1">
          <div>
            <div class="text-[10px] font-bold text-amber-400 tracking-widest uppercase">&gt;_ CHAMPION TITLE ROSTER &amp; DRAFT PROVENANCE</div>
            <div class="text-sm font-black text-emerald-300 crt-glow">🏆 ${champ.firstTeam} <span class="text-xs text-emerald-400 font-normal">[${champ.firstOwner}]</span></div>
          </div>
          <span class="px-2 py-0.5 bg-amber-950 text-amber-300 font-bold border border-amber-600 rounded text-xs">${totalRings} Championship Rings Awarded</span>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <!-- Starters -->
          <div class="bg-[#030e06] p-2.5 rounded border border-emerald-800">
            <div class="text-[10px] font-black text-amber-400 uppercase tracking-wider border-b border-amber-900/60 pb-1 mb-1.5 flex items-center justify-between">
              <span>🌟 TITLE GAME STARTERS</span>
              <span class="text-[9px] text-emerald-400">${startersLen} Players</span>
            </div>
            ${startersItems}
          </div>

          <!-- Bench -->
          <div class="bg-[#030e06] p-2.5 rounded border border-emerald-800">
            <div class="text-[10px] font-black text-emerald-400 uppercase tracking-wider border-b border-emerald-900/60 pb-1 mb-1.5 flex items-center justify-between">
              <span>🛡️ BENCH ROSTER</span>
              <span class="text-[9px] text-emerald-400">${benchLen} Players</span>
            </div>
            ${benchItems}
          </div>

          <!-- Drafted Contributors -->
          <div class="bg-[#030e06] p-2.5 rounded border border-emerald-800">
            <div class="text-[10px] font-black text-amber-500 uppercase tracking-wider border-b border-amber-900/60 pb-1 mb-1.5 flex items-center justify-between">
              <span>🎯 DRAFTED NO LONGER ON TEAM</span>
              <span class="text-[9px] text-amber-400">${draftedLen} Players</span>
            </div>
            ${draftedItems}
          </div>
        </div>
      </div>
    ` : `
      <div class="mt-3 p-3 bg-white border-2 border-pink-300 rounded-2xl text-left font-sans shadow-sm">
        <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b-2 border-pink-100 pb-2 mb-3 gap-1">
          <div>
            <div class="text-[10px] font-bold text-amber-800 tracking-widest uppercase font-fredoka">🏆 CHAMPION TITLE ROSTER &amp; DRAFT PROVENANCE</div>
            <div class="text-sm font-black text-purple-950">🏆 ${champ.firstTeam} <span class="text-xs text-pink-600 font-bold">[${champ.firstOwner}]</span></div>
          </div>
          <span class="px-2.5 py-0.5 bg-amber-100 text-amber-900 font-bold border border-amber-300 rounded-full text-xs">${totalRings} Championship Rings Awarded</span>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <!-- Starters -->
          <div class="bg-pink-50/60 p-2.5 rounded-xl border border-pink-200">
            <div class="text-[10px] font-black text-amber-800 uppercase tracking-wider border-b border-pink-200 pb-1 mb-1.5 flex items-center justify-between">
              <span>🌟 TITLE GAME STARTERS</span>
              <span class="text-[9px] text-pink-700 font-bold">${startersLen} Players</span>
            </div>
            ${startersItems}
          </div>

          <!-- Bench -->
          <div class="bg-pink-50/60 p-2.5 rounded-xl border border-pink-200">
            <div class="text-[10px] font-black text-purple-900 uppercase tracking-wider border-b border-pink-200 pb-1 mb-1.5 flex items-center justify-between">
              <span>🛡️ BENCH ROSTER</span>
              <span class="text-[9px] text-pink-700 font-bold">${benchLen} Players</span>
            </div>
            ${benchItems}
          </div>

          <!-- Drafted Contributors -->
          <div class="bg-pink-50/60 p-2.5 rounded-xl border border-pink-200">
            <div class="text-[10px] font-black text-amber-800 uppercase tracking-wider border-b border-pink-200 pb-1 mb-1.5 flex items-center justify-between">
              <span>🎯 DRAFTED NO LONGER ON TEAM</span>
              <span class="text-[9px] text-amber-800 font-bold">${draftedLen} Players</span>
            </div>
            ${draftedItems}
          </div>
        </div>
      </div>
    `;
  }

  return isCrt ? `
    <div class="crt-box p-4 rounded text-center col-span-1 sm:col-span-3">
      <span class="text-xs uppercase font-extrabold text-amber-400 tracking-wider block font-mono">🏆 CHAMPION DRAFT SLOT</span>
      <span class="text-lg font-black text-emerald-300 crt-glow block mt-1">${champDraftPick}</span>
      <span class="text-xs text-emerald-400 italic">${year} ${cupName} Winner (${champ ? champ.firstTeam : ''})</span>
      ${titleProvenanceHtml}
    </div>
  ` : `
    <div class="crt-box p-4 rounded-2xl text-center col-span-1 sm:col-span-3 bg-white border-2 border-pink-200 shadow-sm">
      <span class="text-xs uppercase font-black text-amber-800 tracking-wider block font-fredoka">🏆 CHAMPION DRAFT SLOT</span>
      <span class="text-lg font-black text-purple-950 block mt-1">${champDraftPick}</span>
      <span class="text-xs text-pink-600 font-bold italic">${year} ${cupName} Winner (${champ ? champ.firstTeam : ''})</span>
      ${titleProvenanceHtml}
    </div>
  `;
}

/**
 * Builds row class & cell markup for a single Draft Order table entry
 */
export function buildDraftOrderRowHtml({ item, prevYear, draftProfile = null, theme = CRT_THEME }) {
  const isCrt = resolveThemeMode(theme) === 'crt';
  const rowClass = isCrt
    ? 'border-b border-emerald-950 hover:bg-emerald-950/20'
    : 'border-b border-pink-100 hover:bg-pink-50/80 transition-colors';

  const prevFinishStr = (item.prevRank === 'New' || item.prevRank === 'Inaugural Draft')
    ? `<span class="${isCrt ? 'text-emerald-400' : 'text-pink-600'} font-bold">${item.prevRank === 'Inaugural Draft' ? 'Inaugural Draft' : 'New Expansion Team'}</span>`
    : `<span class="font-bold">#${item.prevRank} in ${prevYear} (${item.prevRecord})</span>`;

  const archetypeBadge = draftProfile ? (isCrt
    ? `<div class="mt-1"><span class="inline-block px-2 py-0.5 rounded text-[10px] font-mono border ${draftProfile.reachColor || 'border-emerald-700 bg-emerald-950 text-emerald-300'} font-bold">🎯 ${draftProfile.archetype}</span></div>`
    : `<div class="mt-1"><span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-fredoka border ${draftProfile.reachColor || 'border-pink-300 bg-pink-50 text-pink-700'} font-bold shadow-xs">🎯 ${draftProfile.archetype}</span></div>`
  ) : '';

  const cellsHtml = isCrt ? `
    <td class="p-2.5 text-center font-black text-sm text-emerald-300 crt-glow font-mono">Pick #${item.pick}</td>
    <td class="p-2.5">
      <span class="font-bold text-emerald-300 block">${item.teamName} <span class="text-[10px] text-emerald-600 font-normal">[${item.ownerName}]</span></span>
      ${archetypeBadge}
    </td>
    <td class="p-2.5 text-center">${prevFinishStr}</td>
    <td class="p-2.5 text-center font-bold">#${item.curRank} (${item.curRecord})</td>
  ` : `
    <td class="p-2.5 text-center font-black text-sm text-pink-700 crt-glow-pink-pink font-mono">Pick #${item.pick}</td>
    <td class="p-2.5">
      <span class="font-bold text-pink-700 block">${item.teamName} <span class="text-[10px] text-purple-700 font-normal">[${item.ownerName}]</span></span>
      ${archetypeBadge}
    </td>
    <td class="p-2.5 text-center">${prevFinishStr}</td>
    <td class="p-2.5 text-center font-bold">#${item.curRank} (${item.curRecord})</td>
  `;

  return { rowClass, cellsHtml };
}

/**
 * Builds complete <tbody> inner HTML string for Player Draft Picks (including empty/filtered states)
 */
export function buildPlayerDraftRowsHtml({
  year,
  picks = [],
  filteredPicks = [],
  getPlayerLifetimeDraftPopover = () => '',
  getPlayerRingBadgeHtml = () => '',
  theme = CRT_THEME
}) {
  const isCrt = resolveThemeMode(theme) === 'crt';

  if (picks.length === 0) {
    return isCrt
      ? `<tr><td colspan="4" class="p-4 text-center text-emerald-600 italic">No player draft records ingested for ${year}.</td></tr>`
      : `<tr><td colspan="4" class="p-4 text-center text-purple-700 italic">No player draft records ingested for ${year}.</td></tr>`;
  }

  if (filteredPicks.length === 0) {
    return isCrt
      ? `<tr><td colspan="4" class="p-4 text-center text-emerald-600 italic">No picks matching filter query.</td></tr>`
      : `<tr><td colspan="4" class="p-4 text-center text-purple-700 italic">No picks matching filter query.</td></tr>`;
  }

  return filteredPicks.map((p, idx) => {
    const rowClass = isCrt
      ? 'border-b border-emerald-900/40 hover:bg-emerald-950/40 transition-colors'
      : 'border-b border-pink-100 hover:bg-pink-50/80 transition-colors';
    const rowPopDir = idx < 6 ? ' tooltip-content-bottom' : '';

    const isRound1 = p.round === 1;
    const roundBadge = isCrt
      ? (isRound1
        ? `<span class="px-2 py-0.5 bg-amber-950/80 text-amber-300 font-bold border border-amber-600 rounded text-xs shadow-sm">R${p.round}P${p.pickInRound}</span>`
        : `<span class="px-2 py-0.5 bg-emerald-950 text-emerald-300 font-bold border border-emerald-700 rounded text-xs">R${p.round}P${p.pickInRound}</span>`)
      : (isRound1
        ? `<span class="px-2 py-0.5 bg-amber-100 text-amber-900 font-bold border border-amber-300 rounded text-xs shadow-sm">R${p.round}P${p.pickInRound}</span>`
        : `<span class="px-2 py-0.5 bg-pink-100 text-pink-700 font-bold border border-pink-300 rounded text-xs shadow-sm">R${p.round}P${p.pickInRound}</span>`);

    const popoverHtml = getPlayerLifetimeDraftPopover(p.player, rowPopDir);
    const ringHtml = getPlayerRingBadgeHtml(p.player);

    const cellsHtml = isCrt ? `
      <td class="p-2.5 text-center font-black text-emerald-300">Pick #${p.overallPick}</td>
      <td class="p-2.5 text-center">${roundBadge}</td>
      <td class="p-2.5 font-bold text-emerald-200">
        <div class="tooltip-trigger inline-block cursor-pointer">
          <span class="hover:underline hover:text-emerald-300 transition-colors">${p.player}</span>
          ${popoverHtml}
        </div>
        ${ringHtml}
      </td>
      <td class="p-2.5">
        <span class="font-bold text-emerald-300">${p.teamName}</span>
        <span class="text-[10px] text-emerald-400 block font-mono">[${p.ownerName}]</span>
      </td>
    ` : `
      <td class="p-2.5 text-center font-black text-pink-700">Pick #${p.overallPick}</td>
      <td class="p-2.5 text-center">${roundBadge}</td>
      <td class="p-2.5 font-bold text-purple-950">
        <div class="tooltip-trigger inline-block cursor-pointer">
          <span class="hover:underline hover:text-pink-600 transition-colors">${p.player} 🔍</span>
          ${popoverHtml}
        </div>
        ${ringHtml}
      </td>
      <td class="p-2.5">
        <span class="font-bold text-purple-950">${p.teamName}</span>
        <span class="text-[10px] text-pink-600 block font-bold">[${p.ownerName}]</span>
      </td>
    `;

    return `<tr class="${rowClass}">${cellsHtml}</tr>`;
  }).join('');
}
