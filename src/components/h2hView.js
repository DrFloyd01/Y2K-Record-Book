/**
 * Head-to-Head (H2H) Viewport Component Renderers
 */
import { CRT_THEME, pickTheme, resolveThemeMode } from '../theme/theme.js';
import { formatPlayoffStageTag } from '../analytics/statRecords.js';

/**
 * Builds HTML for the 5-card H2H Comparison Banner
 */
export function buildH2HComparisonBannerHtml({ breakdown, theme = CRT_THEME }) {
  if (!breakdown) return '';
  const mode = resolveThemeMode(theme);
  const isCrt = mode === 'crt';

  const cardBg = pickTheme(theme, {
    crt: 'bg-black/60 border border-emerald-900/80',
    pride: 'bg-white/60 border border-pink-200',
    ftlm: 'bg-ftlm-cotton border border-ftlm-rule shadow-sm'
  });
  const cardHighlight = pickTheme(theme, {
    crt: 'bg-emerald-950/60 border border-emerald-700/80',
    pride: 'bg-pink-50 border border-pink-300',
    ftlm: 'bg-ftlm-greenTint border border-ftlm-greenRule shadow-sm'
  });
  const textTitle = pickTheme(theme, {
    crt: 'text-emerald-500',
    pride: 'text-purple-700',
    ftlm: 'text-ftlm-muted'
  });
  const textScore = pickTheme(theme, {
    crt: 'text-emerald-300 crt-glow',
    pride: 'text-pink-700 crt-glow-pink-pink',
    ftlm: 'text-ftlm-green'
  });
  const textSub = pickTheme(theme, {
    crt: 'text-emerald-400',
    pride: 'text-pink-600',
    ftlm: 'text-ftlm-slate'
  });
  const amberText = pickTheme(theme, {
    crt: 'text-amber-400',
    pride: 'text-amber-500',
    ftlm: 'text-ftlm-brass'
  });

  const maxWinnerCls = isCrt ? 'text-emerald-300' : (mode === 'ftlm' ? 'text-ftlm-ink' : 'text-pink-700');
  const maxSpanCls = isCrt ? 'text-emerald-500 font-mono' : (mode === 'ftlm' ? 'text-ftlm-muted font-mono' : 'text-purple-700 font-sans');

  const maxStreakStr = breakdown.maxStreak && breakdown.maxStreak.streak > 0
    ? `<span class="font-bold ${maxWinnerCls}">${breakdown.maxStreak.winner} (${breakdown.maxStreak.streak} Wins)</span> <span class="text-[9px] ${maxSpanCls} block">${breakdown.maxStreak.span}</span>`
    : '-';

  return `
    <div class="grid grid-cols-1 md:grid-cols-5 gap-2 items-center text-center ${theme.fontFamily}">
      <div class="${cardBg} p-2 rounded">
        <span class="text-[10px] uppercase font-bold ${textTitle} block">REGULAR SEASON H2H</span>
        <span class="text-lg font-black ${textScore}">${breakdown.o1} ${breakdown.regW1} - ${breakdown.regW2} ${breakdown.o2}</span>
        <span class="text-[10px] ${textSub} block mt-0.5">Streak: <span class="font-bold">${breakdown.regStreak}</span></span>
      </div>

      <div class="${cardBg} p-2 rounded">
        <span class="text-[10px] uppercase font-bold ${amberText} block">PLAYOFF H2H</span>
        <span class="text-lg font-black ${amberText}">${breakdown.o1} ${breakdown.playW1} - ${breakdown.playW2} ${breakdown.o2}</span>
        <span class="text-[10px] ${amberText} block mt-0.5">Streak: <span class="font-bold">${breakdown.playStreak}</span></span>
      </div>

      <div class="${cardBg} p-2 rounded">
        <span class="text-[10px] uppercase font-bold ${textSub} block">TOTAL LIFETIME RECORD</span>
        <span class="text-lg font-black ${textScore}">${breakdown.o1} ${breakdown.totW1} - ${breakdown.totW2} ${breakdown.o2}</span>
        <span class="text-[10px] ${textTitle} block mt-0.5">${breakdown.games.length} Total Games</span>
      </div>

      <div class="${cardHighlight} p-2 rounded">
        <span class="text-[10px] uppercase font-bold ${textSub} block">🔥 ACTIVE STREAK</span>
        <span class="text-base font-black ${textScore} block mt-0.5">${breakdown.ovrStreak}</span>
      </div>

      <div class="${cardHighlight} p-2 rounded">
        <span class="text-[10px] uppercase font-bold ${amberText} block">👑 LONGEST H2H STREAK</span>
        <span class="text-xs font-bold block mt-1">${maxStreakStr}</span>
      </div>
    </div>
  `;
}

/**
 * Builds HTML table rows for H2H Game Log
 */
export function buildH2HGameLogRows({ games = [], theme = CRT_THEME }) {
  const mode = resolveThemeMode(theme);
  const rowClass = pickTheme(theme, {
    crt: 'border-b border-emerald-950 hover:bg-emerald-950/30',
    pride: 'border-b border-pink-100 hover:bg-pink-50/20',
    ftlm: 'border-b border-ftlm-rowRule hover:bg-ftlm-hover/70'
  });
  const rowHoverExtra = pickTheme(theme, {
    crt: 'hover:bg-emerald-950/60',
    pride: 'hover:bg-pink-50/50',
    ftlm: 'hover:bg-ftlm-hover'
  });
  const yearClass = pickTheme(theme, {
    crt: 'text-emerald-400 font-mono',
    pride: 'text-pink-600 font-bold',
    ftlm: 'text-ftlm-green font-mono font-bold'
  });
  const teamText = pickTheme(theme, {
    crt: 'text-emerald-300 font-bold',
    pride: 'text-pink-700 font-bold',
    ftlm: 'text-ftlm-ink font-bold'
  });
  const subText = pickTheme(theme, {
    crt: 'text-emerald-600',
    pride: 'text-purple-700',
    ftlm: 'text-ftlm-muted'
  });
  const scoreText = pickTheme(theme, {
    crt: 'text-emerald-300 font-mono font-bold',
    pride: 'text-pink-700 font-sans font-bold',
    ftlm: 'text-ftlm-green font-mono font-bold'
  });
  const winnerText = pickTheme(theme, {
    crt: 'text-emerald-300',
    pride: 'text-pink-700',
    ftlm: 'text-ftlm-green'
  });
  const playoffStageColor = pickTheme(theme, {
    crt: 'text-amber-400 font-medium text-xs',
    pride: 'text-amber-400 font-medium text-xs',
    ftlm: 'text-ftlm-brass font-bold text-xs'
  });
  const regStageColor = pickTheme(theme, {
    crt: 'text-emerald-500 font-medium text-xs',
    pride: 'text-pink-600 font-medium text-xs',
    ftlm: 'text-ftlm-slate font-medium text-xs'
  });
  const boxHintCls = pickTheme(theme, {
    crt: 'text-amber-400 font-mono font-bold',
    pride: 'text-pink-600 font-bold',
    ftlm: 'text-ftlm-green font-mono font-bold'
  });

  const sortedGames = [...games].sort((a, b) => b.year !== a.year ? b.year - a.year : b.week - a.week);

  return sortedGames.map(g => {
    const winnerBadge = g.winner === 'Tie'
      ? `<span class="${subText}">Tie</span>`
      : `<span class="font-bold ${winnerText}">${g.winner}</span>`;
    const stageText = g.stage || (g.isPlayoff ? 'Playoffs' : 'Regular Season');
    const stageColor = g.isPlayoff ? playoffStageColor : regStageColor;

    const safeHomeOwner = (g.homeOwner || '').replace(/'/g, "\\'");
    const safeAwayOwner = (g.awayOwner || '').replace(/'/g, "\\'");

    return `
      <tr class="${rowClass} cursor-pointer ${rowHoverExtra} transition-all group" onclick="window.jumpToMatchup(${g.year}, ${g.week}, '${safeHomeOwner}', '${safeAwayOwner}')" title="Click to jump to ${g.year} Week ${g.week} Matchup Box Score">
        <td class="p-2 text-center ${yearClass}">${g.year}</td>
        <td class="p-2 text-center ${subText}">W${g.week}</td>
        <td class="p-2 text-center ${stageColor}">${stageText}</td>
        <td class="p-2 text-right ${teamText}">${g.homeTeam} <span class="text-[10px] ${subText} font-normal">[${g.homeOwner}]</span></td>
        <td class="p-2 text-center ${scoreText}">${(g.homeScore || 0).toFixed(2)} - ${(g.awayScore || 0).toFixed(2)}</td>
        <td class="p-2 text-left ${teamText}">${g.awayTeam} <span class="text-[10px] ${subText} font-normal">[${g.awayOwner}]</span></td>
        <td class="p-2 text-center">
          ${winnerBadge}
          <span class="text-[9px] opacity-0 group-hover:opacity-100 transition-opacity ml-1.5 ${boxHintCls}">📋 Box ➔</span>
        </td>
      </tr>
    `;
  }).join('');
}
