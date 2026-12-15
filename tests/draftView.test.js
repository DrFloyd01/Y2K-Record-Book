import { describe, it, expect } from 'vitest';
import { CRT_THEME, PRIDE_THEME } from '../src/theme/theme.js';
import {
  getFranchiseDraftYearButtonClass,
  buildFranchiseDraftPicksHtml,
  getDraftSeasonButtonClass,
  resolveDraftOrderList,
  buildDraftInsightsHtml,
  buildDraftOrderRowHtml,
  buildPlayerDraftRowsHtml
} from '../src/components/draftView.js';

describe('draftView component renderers', () => {
  it('generates active and inactive draft button classes for CRT and Pride themes', () => {
    const crtActive = getFranchiseDraftYearButtonClass(true, CRT_THEME);
    const crtInactive = getFranchiseDraftYearButtonClass(false, CRT_THEME);
    const prideActive = getFranchiseDraftYearButtonClass(true, PRIDE_THEME);
    const prideInactive = getFranchiseDraftYearButtonClass(false, PRIDE_THEME);

    expect(crtActive).toContain('bg-emerald-950');
    expect(crtActive).toContain('text-emerald-300');
    expect(crtInactive).toContain('bg-black');
    expect(prideActive).toContain('bg-pink-100/90');
    expect(prideInactive).toContain('bg-white');

    expect(getDraftSeasonButtonClass(true, CRT_THEME)).toContain('bg-emerald-900');
    expect(getDraftSeasonButtonClass(false, CRT_THEME)).toContain('border-emerald-900');
    expect(getDraftSeasonButtonClass(true, PRIDE_THEME)).toContain('text-pink-700');
    expect(getDraftSeasonButtonClass(false, PRIDE_THEME)).toContain('text-purple-700');
  });

  it('builds franchise draft pick tables and empty-state notices in both themes', () => {
    expect(buildFranchiseDraftPicksHtml({ owner: 'Dylan', year: 2025, seasonData: {}, theme: CRT_THEME }))
      .toContain('No draft records found for 2025.');
    expect(buildFranchiseDraftPicksHtml({ owner: 'Dylan', year: 2025, seasonData: { '2025': { draftPicks: [] } }, theme: PRIDE_THEME }))
      .toContain('No draft picks recorded for Dylan in 2025.');

    const seasonData = {
      '2025': {
        draftPicks: [
          { ownerName: 'Dylan', player: 'Empty / Bye', overallPick: 99, round: 10, pickInRound: 1 },
          { ownerName: 'Dylan', player: 'Bijan Robinson', position: 'RB', round: 1, pickInRound: 4, overallPick: 4, teamName: 'Average Joes' },
          { ownerName: 'Other', player: 'CeeDee Lamb', position: 'WR', round: 1, pickInRound: 2, overallPick: 2, teamName: 'Other Team' }
        ]
      }
    };

    const crtHtml = buildFranchiseDraftPicksHtml({ owner: 'Dylan', year: 2025, seasonData, theme: CRT_THEME });
    const prideHtml = buildFranchiseDraftPicksHtml({ owner: 'Dylan', year: 2025, seasonData, theme: PRIDE_THEME });

    expect(crtHtml).toContain('Bijan Robinson');
    expect(crtHtml).toContain('1.04');
    expect(crtHtml).toContain('(#4)');
    expect(crtHtml).not.toContain('Empty / Bye');
    expect(crtHtml).not.toContain('CeeDee Lamb');
    expect(crtHtml).toContain('bg-[#052611]');

    expect(prideHtml).toContain('Bijan Robinson');
    expect(prideHtml).toContain('rounded-full bg-pink-100');
  });

  it('resolves official draft orders and synthesizes inaugural 2018 draft order fallback', () => {
    const explicit = resolveDraftOrderList({
      year: 2024,
      draftOrders: { '2024': [{ pick: 1, ownerName: 'Dylan' }] },
      seasonData: {}
    });
    expect(explicit).toHaveLength(1);
    expect(explicit[0].ownerName).toBe('Dylan');

    const fallback2018 = resolveDraftOrderList({
      year: '2018',
      draftOrders: {},
      seasonData: {
        '2018': {
          standings: [{ ownerName: 'Andrew', rank: 2, wins: 9, losses: 4 }],
          draftPicks: [{ pickInRound: 1, teamName: 'Team A', ownerName: 'Andrew' }]
        }
      }
    });
    expect(fallback2018).toEqual([
      {
        pick: 1,
        teamName: 'Team A',
        ownerName: 'Andrew',
        prevRank: 'Inaugural Draft',
        prevRecord: '-',
        curRank: 2,
        curRecord: '9-4'
      }
    ]);

    expect(resolveDraftOrderList({ year: 2026, draftOrders: {}, seasonData: {} })).toBeNull();
  });

  it('builds draft insights banners for pending drafts and champion title rosters', () => {
    const pendingCrt = buildDraftInsightsHtml({ year: 2026, draftList: null, theme: CRT_THEME });
    const pendingPride = buildDraftInsightsHtml({ year: 2026, draftList: [], theme: PRIDE_THEME });
    expect(pendingCrt).toContain('2026 DRAFT LOG PENDING');
    expect(pendingPride).toContain('2026 DRAFT LOG PENDING');

    const insightsCrt = buildDraftInsightsHtml({
      year: 2024,
      draftList: [{ pick: 7, ownerName: 'Dylan' }],
      champ: { firstOwner: 'Dylan', firstTeam: 'Sushi Kings' },
      championshipRoster: {
        starters: [{ pos: 'QB', player: 'Josh Allen', acq: 'Draft', draftInfo: 'Rd 3' }],
        bench: [{ pos: 'RB', player: 'Jaylen Warren', acq: 'FA' }],
        draftedContributors: [{ pos: 'WR', player: 'Amari Cooper', draftInfo: 'Rd 5' }],
        totalRingsAwarded: 16
      },
      cupName: 'Y2K Cup',
      getPlayerRingBadgeHtml: p => (p === 'Josh Allen' ? ' 💍' : ''),
      theme: CRT_THEME
    });
    expect(insightsCrt).toContain('Pick #7 (Dylan)');
    expect(insightsCrt).toContain('2024 Y2K Cup Winner (Sushi Kings)');
    expect(insightsCrt).toContain('16 Championship Rings Awarded');
    expect(insightsCrt).toContain('Josh Allen 💍');
    expect(insightsCrt).toContain('Jaylen Warren');
    expect(insightsCrt).toContain('Amari Cooper');

    const insightsPride = buildDraftInsightsHtml({
      year: 2024,
      draftList: [{ pick: 3, ownerName: 'Michael' }],
      champ: { firstOwner: 'Michael', firstTeam: 'Pride Force' },
      championshipRoster: {
        starters: [{ pos: 'QB', player: 'Lamar Jackson', acq: 'Draft', draftInfo: 'Rd 2' }],
        bench: [],
        draftedContributors: []
      },
      cupName: 'Pride Bowl',
      theme: PRIDE_THEME
    });
    expect(insightsPride).toContain('Pick #3 (Michael)');
    expect(insightsPride).toContain('1 Championship Rings Awarded');
    expect(insightsPride).toContain('bg-pink-50/60');
  });

  it('builds draft order rows with expansion/inaugural/previous-year finishes and archetype badges', () => {
    const expRow = buildDraftOrderRowHtml({
      item: { pick: 1, teamName: 'Alpha', ownerName: 'Dylan', prevRank: 'New', curRank: 4, curRecord: '8-6' },
      prevYear: 2023,
      draftProfile: { archetype: 'Zero-RB Hunter', reachColor: 'border-amber-500' },
      theme: CRT_THEME
    });
    expect(expRow.rowClass).toContain('border-emerald-950');
    expect(expRow.cellsHtml).toContain('Pick #1');
    expect(expRow.cellsHtml).toContain('New Expansion Team');
    expect(expRow.cellsHtml).toContain('Zero-RB Hunter');

    const regRow = buildDraftOrderRowHtml({
      item: { pick: 5, teamName: 'Rainbow Squad', ownerName: 'Alex', prevRank: 8, prevRecord: '5-9', curRank: 1, curRecord: '12-2' },
      prevYear: 2023,
      draftProfile: null,
      theme: PRIDE_THEME
    });
    expect(regRow.rowClass).toContain('hover:bg-pink-50/80');
    expect(regRow.cellsHtml).toContain('#8 in 2023 (5-9)');
    expect(regRow.cellsHtml).toContain('crt-glow-pink-pink');
  });

  it('builds player draft pick rows with empty states, R1 badges, and bottom popover direction for top 6 rows', () => {
    expect(buildPlayerDraftRowsHtml({ year: 2025, picks: [], filteredPicks: [], theme: CRT_THEME }))
      .toContain('No player draft records ingested for 2025.');
    expect(buildPlayerDraftRowsHtml({ year: 2025, picks: [{ player: 'A' }], filteredPicks: [], theme: PRIDE_THEME }))
      .toContain('No picks matching filter query.');

    const picks = Array.from({ length: 8 }, (_, idx) => ({
      overallPick: idx + 1,
      round: idx < 2 ? 1 : 2,
      pickInRound: idx + 1,
      player: `Player ${idx + 1}`,
      teamName: 'Team X',
      ownerName: 'Dylan'
    }));

    const dirs = [];
    const html = buildPlayerDraftRowsHtml({
      year: 2025,
      picks,
      filteredPicks: picks,
      getPlayerLifetimeDraftPopover: (name, dir) => {
        dirs.push({ name, dir });
        return `<div class="tooltip-content${dir}">${name}</div>`;
      },
      getPlayerRingBadgeHtml: name => (name === 'Player 1' ? ' 💍1' : ''),
      theme: PRIDE_THEME
    });

    expect(dirs.slice(0, 6).every(d => d.dir === ' tooltip-content-bottom')).toBe(true);
    expect(dirs.slice(6).every(d => d.dir === '')).toBe(true);
    expect(html).toContain('R1P1');
    expect(html).toContain('bg-amber-100 text-amber-900');
    expect(html).toContain('Player 1 🔍');
    expect(html).toContain('💍1');
  });
});
