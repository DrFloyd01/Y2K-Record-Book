/**
 * Theme Configurations for Y2K (CRT Green) and Pride Guys (Pastel Rainbow)
 */

export function resolveThemeMode(theme) {
  const name = String(theme?.name || 'crt').toLowerCase();
  if (name === 'pride') return 'pride';
  if (name === 'ftlm') return 'ftlm';
  return 'crt';
}

export function pickTheme(theme, variants) {
  const mode = resolveThemeMode(theme);
  return variants[mode] !== undefined ? variants[mode] : variants.crt;
}

export const CRT_THEME = {
  name: 'crt',
  fontFamily: 'font-mono',
  
  // Stat Card Popover
  statPopover: {
    containerClass: 'p-2.5 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3 text-left font-mono z-50 w-72',
    headerClass: 'font-bold text-emerald-400 border-b border-emerald-800 pb-1 mb-1',
    rowClass: 'py-1 border-b border-emerald-900/60 flex items-center justify-between text-[11px] font-mono',
    ownerClass: 'font-bold text-emerald-300',
    subClass: 'text-[10px] text-emerald-500 block',
    valClass: 'font-extrabold text-emerald-300 bg-emerald-950 px-1.5 py-0.5 border border-emerald-800 text-[10px]',
    emptyClass: 'text-emerald-600 italic'
  },

  // Ring Badge & Popover
  ring: {
    badgeClass: 'px-1.5 py-0.5 bg-amber-950/90 text-amber-300 font-bold border border-amber-500 rounded text-[10px] hover:bg-amber-900 shadow-sm',
    containerClass: 'p-3 bg-[#020b05] text-emerald-100 rounded border-2 border-amber-500 text-xs shadow-2xl text-left font-mono z-50 w-72',
    headerClass: 'font-bold text-amber-400 border-b border-amber-800 pb-1 mb-1.5 flex items-center justify-between',
    countBadgeClass: 'text-[10px] text-amber-400 font-bold',
    subtitleClass: 'text-[10px] text-emerald-600 mb-1 font-bold',
    rowClass: 'py-1 border-b border-amber-900/40 flex items-center justify-between text-[11px] font-mono',
    titleClass: 'font-bold text-amber-300',
    roleClass: 'text-[10px] text-amber-500 block',
    ownerClass: 'font-bold text-emerald-300',
    teamClass: 'text-[9px] text-emerald-500 block'
  },

  // Player Draft Popover
  draftPopover: {
    containerClass: 'p-2.5 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3 text-left font-mono z-50 w-72',
    headerClass: 'font-bold text-emerald-400 border-b border-emerald-800 pb-1 mb-1 flex items-center justify-between',
    countBadgeClass: 'text-[10px] text-amber-400 font-bold',
    subtitleClass: 'text-[10px] text-emerald-600 mb-1',
    rowClass: 'py-1 border-b border-emerald-900/40 flex items-center justify-between text-[11px]',
    yearRoundClass: 'font-bold text-amber-400',
    pickSubClass: 'text-[10px] text-emerald-500 block',
    ownerClass: 'font-bold text-emerald-300',
    teamClass: 'text-[9px] text-emerald-600 block'
  },

  // Dynasty Leaderboard & Standings
  dynasty: {
    bins: {
      '1st': { badge: 'bg-amber-950 text-amber-300', border: 'border-amber-500' },
      '2nd': { badge: 'bg-emerald-950 text-slate-300', border: 'border-slate-400' },
      '3rd': { badge: 'bg-emerald-950 text-amber-600', border: 'border-amber-700' },
      '4th': { badge: 'bg-emerald-950 text-emerald-400', border: 'border-emerald-700' },
      '5th_6th': { badge: 'bg-emerald-950 text-emerald-500', border: 'border-emerald-800' },
      '7th_12th': { badge: 'bg-black text-emerald-700', border: 'border-emerald-900' }
    },
    scoringTitles: {
      badge: 'bg-emerald-950 text-emerald-300 font-black border border-emerald-500 rounded text-xs shadow-sm',
      container: 'bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3 text-left min-w-[220px] z-50'
    },
    playoffApps: {
      badge: 'bg-emerald-950 text-emerald-300 font-bold border border-emerald-600 rounded text-xs shadow-sm',
      container: 'bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3 z-50'
    },
    rowClass: 'border-b border-emerald-950 hover:bg-emerald-950/50 transition-colors',
    ownerClass: 'font-bold text-emerald-300',
    rankClass: 'text-emerald-500 font-mono',
    accentText: 'text-emerald-400 font-mono'
  },

  // Chart.js palette for Analytics tab
  charts: {
    textColor: '#00ff66',
    mutedColor: '#10b981',
    gridColor: 'rgba(0, 255, 102, 0.15)',
    positiveBar: '#00ff66',
    negativeBar: '#ff3333',
    scatterBg: '#00ff66',
    scatterBorder: '#66ff99',
    barRadius: 2,
    font: 'Courier Prime'
  }
};

export const PRIDE_THEME = {
  name: 'pride',
  fontFamily: 'font-sans',

  // Stat Card Popover
  statPopover: {
    containerClass: 'p-2.5 bg-white text-pink-700 rounded border border-pink-400 text-xs shadow-2xl text-left font-sans z-50 w-72',
    headerClass: 'font-bold text-amber-500 border-b border-pink-200 pb-1 mb-1',
    rowClass: 'py-1 border-b border-pink-200/40 flex items-center justify-between text-[11px]',
    ownerClass: 'font-bold text-pink-700',
    subClass: 'text-[10px] text-purple-700 block',
    valClass: 'font-extrabold text-pink-600 bg-pink-50/90 px-1.5 py-0.5 border border-purple-200 text-[10px]',
    emptyClass: 'text-purple-700 italic'
  },

  // Ring Badge & Popover
  ring: {
    badgeClass: 'px-1.5 py-0.5 bg-amber-100 text-amber-900 font-bold border border-amber-300 rounded text-[10px] hover:bg-amber-200 shadow-sm',
    containerClass: 'p-3 bg-white text-purple-950 rounded-2xl border-2 border-amber-400 text-xs shadow-2xl text-left font-sans z-50 w-72',
    headerClass: 'font-bold text-amber-800 border-b border-amber-200 pb-1 mb-1.5 flex items-center justify-between',
    countBadgeClass: 'text-[10px] text-amber-700 font-bold',
    subtitleClass: 'text-[10px] text-pink-600 mb-1 font-bold',
    rowClass: 'py-1 border-b border-pink-100 flex items-center justify-between text-[11px] font-sans',
    titleClass: 'font-bold text-amber-800',
    roleClass: 'text-[10px] text-pink-600 block',
    ownerClass: 'font-bold text-purple-950',
    teamClass: 'text-[9px] text-purple-700 block'
  },

  // Player Draft Popover
  draftPopover: {
    containerClass: 'p-2.5 bg-white text-pink-700 rounded border border-pink-400 text-xs shadow-2xl text-left font-sans z-50 w-72',
    headerClass: 'font-bold text-pink-600 border-b border-pink-200 pb-1 mb-1 flex items-center justify-between',
    countBadgeClass: 'text-[10px] text-amber-400 font-bold',
    subtitleClass: 'text-[10px] text-pink-600 mb-1',
    rowClass: 'py-1 border-b border-pink-200/40 flex items-center justify-between text-[11px]',
    yearRoundClass: 'font-bold text-amber-400',
    pickSubClass: 'text-[10px] text-pink-600 block',
    ownerClass: 'font-bold text-pink-700',
    teamClass: 'text-[9px] text-purple-700 block'
  },

  // Dynasty Leaderboard & Standings
  dynasty: {
    bins: {
      '1st': { badge: 'bg-amber-100 text-amber-900', border: 'border-amber-300' },
      '2nd': { badge: 'bg-slate-100 text-slate-800', border: 'border-slate-300' },
      '3rd': { badge: 'bg-amber-50 text-amber-800', border: 'border-amber-200' },
      '4th': { badge: 'bg-pink-50 text-pink-800', border: 'border-pink-200' },
      '5th_6th': { badge: 'bg-purple-50 text-purple-800', border: 'border-purple-200' },
      '7th_12th': { badge: 'bg-rose-50 text-rose-800', border: 'border-rose-200' }
    },
    scoringTitles: {
      badge: 'bg-pink-100 text-pink-800 font-black border-2 border-pink-300 rounded-lg text-xs shadow-sm',
      container: 'bg-white text-purple-950 rounded-2xl border-2 border-pink-300 text-xs shadow-xl text-left min-w-[220px]'
    },
    playoffApps: {
      badge: 'bg-purple-50 text-purple-900 font-bold border-2 border-purple-200 rounded-lg text-xs shadow-sm',
      container: 'bg-white text-purple-950 rounded-2xl border-2 border-purple-200 text-xs shadow-2xl p-3 z-50'
    },
    rowClass: 'border-b border-pink-100 hover:bg-pink-50/80 transition-colors',
    ownerClass: 'font-bold text-purple-950',
    rankClass: 'text-pink-600',
    accentText: 'text-pink-700'
  },

  // Chart.js palette for Analytics tab
  charts: {
    textColor: '#831843',
    mutedColor: '#7e22ce',
    gridColor: 'rgba(244, 114, 182, 0.25)',
    positiveBar: '#ec4899',
    negativeBar: '#f43f5e',
    scatterBg: '#ec4899',
    scatterBorder: '#db2777',
    barRadius: 6,
    font: 'Plus Jakarta Sans'
  }
};

export const FTLM_THEME = {
  name: 'ftlm',
  fontFamily: 'font-mono',

  // Stat Card Popover (Speakeasy Charcoal & Burnished Gold)
  statPopover: {
    containerClass: 'p-2.5 bg-[#0a120e] text-[#efe6d2] rounded border-2 border-[#c9a24b] text-xs shadow-2xl p-3 text-left font-mono z-50 w-72',
    headerClass: 'font-bold text-[#e6c87a] border-b border-[#254434] pb-1 mb-1',
    rowClass: 'py-1 border-b border-[#1c3327]/80 flex items-center justify-between text-[11px] font-mono',
    ownerClass: 'font-bold text-[#f3ead8]',
    subClass: 'text-[10px] text-[#8fad9c] block',
    valClass: 'font-extrabold text-[#e6c87a] bg-[#12241b] px-1.5 py-0.5 border border-[#c9a24b]/60 text-[10px]',
    emptyClass: 'text-[#6c8577] italic'
  },

  // Ring Badge & Popover
  ring: {
    badgeClass: 'px-1.5 py-0.5 bg-[#2a210f] text-[#e8c97b] font-bold border border-[#c9a24b] rounded text-[10px] hover:bg-[#3a2d14] shadow-sm',
    containerClass: 'p-3 bg-[#0a120e] text-[#efe6d2] rounded border-2 border-[#c9a24b] text-xs shadow-2xl text-left font-mono z-50 w-72',
    headerClass: 'font-bold text-[#e6c87a] border-b border-[#6e5523] pb-1 mb-1.5 flex items-center justify-between',
    countBadgeClass: 'text-[10px] text-[#e6c87a] font-bold',
    subtitleClass: 'text-[10px] text-[#8fad9c] mb-1 font-bold',
    rowClass: 'py-1 border-b border-[#5e481e]/40 flex items-center justify-between text-[11px] font-mono',
    titleClass: 'font-bold text-[#f0d78c]',
    roleClass: 'text-[10px] text-[#c9a24b] block',
    ownerClass: 'font-bold text-[#d5e5da]',
    teamClass: 'text-[9px] text-[#8fad9c] block'
  },

  // Player Draft Popover (unused when Draft tab is dropped, kept for safe parity)
  draftPopover: {
    containerClass: 'p-2.5 bg-[#0a120e] text-[#efe6d2] rounded border-2 border-[#c9a24b] text-xs shadow-2xl p-3 text-left font-mono z-50 w-72',
    headerClass: 'font-bold text-[#e6c87a] border-b border-[#254434] pb-1 mb-1 flex items-center justify-between',
    countBadgeClass: 'text-[10px] text-[#e6c87a] font-bold',
    subtitleClass: 'text-[10px] text-[#8fad9c] mb-1',
    rowClass: 'py-1 border-b border-[#1c3327]/70 flex items-center justify-between text-[11px]',
    yearRoundClass: 'font-bold text-[#e6c87a]',
    pickSubClass: 'text-[10px] text-[#8fad9c] block',
    ownerClass: 'font-bold text-[#f3ead8]',
    teamClass: 'text-[9px] text-[#8fad9c] block'
  },

  // Dynasty Leaderboard & Standings
  dynasty: {
    bins: {
      '1st': { badge: 'bg-[#2b2210] text-[#f2d482]', border: 'border-[#c9a24b]' },
      '2nd': { badge: 'bg-[#13221b] text-slate-200', border: 'border-slate-400' },
      '3rd': { badge: 'bg-[#1c1a14] text-[#d69f61]', border: 'border-[#9a6b35]' },
      '4th': { badge: 'bg-[#102119] text-emerald-300', border: 'border-emerald-700' },
      '5th_6th': { badge: 'bg-[#0e1c15] text-[#8fad9c]', border: 'border-[#254434]' },
      '7th_12th': { badge: 'bg-[#080f0c] text-[#5e786a]', border: 'border-[#182e23]' }
    },
    scoringTitles: {
      badge: 'bg-[#13261d] text-[#e6c87a] font-black border border-[#c9a24b] rounded text-xs shadow-sm',
      container: 'bg-[#0a120e] text-[#efe6d2] rounded border-2 border-[#c9a24b] text-xs shadow-2xl p-3 text-left min-w-[220px] z-50'
    },
    playoffApps: {
      badge: 'bg-[#11241b] text-[#cce3d4] font-bold border border-[#2d5943] rounded text-xs shadow-sm',
      container: 'bg-[#0a120e] text-[#efe6d2] rounded border-2 border-[#c9a24b] text-xs shadow-2xl p-3 z-50'
    },
    rowClass: 'border-b border-[#1a3025] hover:bg-[#13241b]/70 transition-colors',
    ownerClass: 'font-bold text-[#f3ead8]',
    rankClass: 'text-[#c9a24b] font-mono',
    accentText: 'text-[#e6c87a] font-mono'
  }
};
