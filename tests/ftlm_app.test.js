import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createLeagueApp } from '../src/core/leagueApp.js';
import { FTLM_CONFIG } from '../src/config/ftlm.js';

describe('FTLM Site End-to-End DOM Integration (Phase 3)', () => {
  const ftlmHtmlRaw = fs.readFileSync(path.resolve(__dirname, '../ftlm.html'), 'utf-8');
  const ftlmData = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../public/data/ftlmData.json'), 'utf-8')
  );
  const ftlmArchive = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../public/data/ftlmArchive.json'), 'utf-8')
  );
  const ftlmLineups = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../public/data/lineups/ftlm_lineups.json'), 'utf-8')
  );

  function extractBodyHtml(html) {
    const match = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    if (!match) throw new Error('Could not extract <body> from ftlm.html');
    // Strip module script tags so JSDOM doesn't attempt to re-execute entry script
    return match[1].replace(/<script[\s\S]*?<\/script>/gi, '');
  }

  beforeEach(() => {
    document.body.innerHTML = extractBodyHtml(ftlmHtmlRaw);
    window.location.hash = '';
    window.scrollTo = () => {};
    if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }
    window.LEAGUE_DATA = undefined;
    window.fetch = async (url) => {
      const target = String(url);
      if (target.includes('ftlmArchive.json')) {
        return { ok: true, json: async () => ftlmArchive };
      }
      if (target.includes('ftlm_lineups.json')) {
        return { ok: true, json: async () => ftlmLineups };
      }
      if (target.includes('ftlmData.json')) {
        return { ok: true, json: async () => ftlmData };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    };
  });

  it('keeps FTLM tab scope clean and exposes the responsive 3-way league switcher', () => {
    const switcher = document.getElementById('league-switcher');
    expect(switcher).not.toBeNull();
    expect(document.getElementById('league-switch-y2k')?.getAttribute('href')).toBe('index.html');
    expect(document.getElementById('league-switch-pride')?.getAttribute('href')).toBe('pride_guys.html');
    expect(document.getElementById('league-switch-ftlm')?.getAttribute('href')).toBe('ftlm.html');
    expect(document.getElementById('league-switch-ftlm')?.getAttribute('aria-current')).toBe('page');
    expect(document.getElementById('league-switch-y2k')?.getAttribute('aria-current')).toBeNull();
    expect(document.getElementById('league-switch-pride')?.getAttribute('aria-current')).toBeNull();

    expect(document.getElementById('era-toggle-container')).toBeNull();
    expect(document.getElementById('tab-draft')).toBeNull();
    expect(document.getElementById('tab-challenges')).toBeNull();
    expect(document.getElementById('nav-draft')).toBeNull();
    expect(document.getElementById('nav-challenges')).toBeNull();

    // All 8 expected FTLM tabs exist
    for (const tabId of ['wire', 'seasons', 'matchups', 'stats', 'h2h', 'champs', 'teams', 'analytics']) {
      expect(document.getElementById(`tab-${tabId}`)).not.toBeNull();
      expect(document.getElementById(`nav-${tabId}`)).not.toBeNull();
    }
  });

  it('boots cleanly on The Wire default tab with Paul tribute and all 24 broadsheet clippings', async () => {
    const app = createLeagueApp(FTLM_CONFIG);
    await app.initApp();

    const wireTab = document.getElementById('tab-wire');
    const seasonsTab = document.getElementById('tab-seasons');
    expect(wireTab.classList.contains('hidden')).toBe(false);
    expect(seasonsTab.classList.contains('hidden')).toBe(true);

    const wireContainer = document.getElementById('wire-archive-container');
    expect(wireContainer.textContent).toContain('Paul');
    expect(wireContainer.textContent).toContain(String(ftlmArchive.entries.length));

    const clippingNodes = wireContainer.querySelectorAll('[id^="wire-entry-"]');
    expect(clippingNodes.length).toBe(ftlmArchive.entries.length);

    // Filter by category: matchup_preview
    const expectedPreviews = ftlmArchive.entries.filter(e => e.category === 'matchup_preview').length;
    window.setWireCategoryFilter('matchup_preview');
    expect(wireContainer.querySelectorAll('[id^="wire-entry-"]').length).toBe(expectedPreviews);

    // Filter by category: playoffs (isPlayoff entries)
    const expectedPlayoffs = ftlmArchive.entries.filter(e => e.isPlayoff || e.category === 'playoffs').length;
    window.setWireCategoryFilter('playoffs');
    expect(wireContainer.querySelectorAll('[id^="wire-entry-"]').length).toBe(expectedPlayoffs);

    // Filter by search query
    window.setWireCategoryFilter('all');
    window.setWireSearchQuery('Alternate universe');
    expect(wireContainer.querySelectorAll('[id^="wire-entry-"]').length).toBeGreaterThanOrEqual(7);

    // Reset filters
    window.setWireSearchQuery('');
    expect(wireContainer.querySelectorAll('[id^="wire-entry-"]').length).toBe(ftlmArchive.entries.length);
  });

  it('renders The Ledger (2026 standings + 2025 6-team playoff bracket) and The Vault (2025 champ + 21-year legacy ledger)', async () => {
    const app = createLeagueApp(FTLM_CONFIG);
    await app.initApp();

    // Switch to The Ledger (seasons)
    app.switchTab('seasons');
    expect(document.getElementById('tab-seasons').classList.contains('hidden')).toBe(false);

    const standingsBody = document.getElementById('standings-table-body');
    expect(standingsBody.textContent).toContain('John');
    expect(standingsBody.textContent).toContain('Pork Chop Express');
    expect(standingsBody.textContent).toContain('2,036.8');

    // Switch to 2025 season & Playoff Bracket subtab
    app.selectSeason(2025);
    window.switchSeasonsSubTab('playoff');
    const seasonsContainer = document.getElementById('seasons-view-container');
    expect(seasonsContainer.textContent).toContain('Dylan');
    expect(seasonsContainer.textContent).toContain('Joel');
    expect(seasonsContainer.textContent).toContain('Tony');

    // Switch to The Vault (champs)
    app.switchTab('champs');
    const champsGrid = document.getElementById('champs-timeline-grid');
    expect(champsGrid.textContent).toContain('Dylan');
    expect(champsGrid.textContent).toContain('Average Joes');

    const legacyRows = document.querySelectorAll('#ftlm-legacy-podiums-body tr');
    expect(legacyRows.length).toBe(21); // 2005–2025 inclusive
    const legacyText = document.getElementById('ftlm-legacy-podiums-body').textContent;
    expect(legacyText).toContain('2005');
    expect(legacyText).toContain('2025');
  });

  it('links Matchups tab to Paul dispatches in The Wire and jumps via openWireEntry()', async () => {
    const app = createLeagueApp(FTLM_CONFIG);
    await app.initApp();

    app.switchTab('matchups');
    window.switchMatchupWeek(13);

    const cardsContainer = document.getElementById('matchups-cards-container');
    expect(cardsContainer.innerHTML).toContain('openWireEntry');
    expect(cardsContainer.textContent).toContain('From The Wire');

    // Extract an entry ID from the rendered onclick handler and invoke openWireEntry
    const idMatch = cardsContainer.innerHTML.match(/openWireEntry\('([^']+)'\)/);
    expect(idMatch).not.toBeNull();
    const targetEntryId = idMatch[1];

    window.openWireEntry(targetEntryId);
    expect(document.getElementById('tab-wire').classList.contains('hidden')).toBe(false);
    expect(document.getElementById('tab-matchups').classList.contains('hidden')).toBe(true);
    expect(document.getElementById(`wire-entry-${targetEntryId}`)).not.toBeNull();
  });

  it('switches across The Books, H2H, Franchises, and Analytics tabs without throwing', async () => {
    const app = createLeagueApp(FTLM_CONFIG);
    await app.initApp();

    app.switchTab('stats');
    expect(document.getElementById('stats-leaderboard-container').innerHTML.length).toBeGreaterThan(100);

    app.switchTab('h2h');
    expect(document.getElementById('h2h-owner-1').options.length).toBe(ftlmData.allTimeStandings.length);
    expect(document.getElementById('h2h-matrix-body').children.length).toBeGreaterThan(0);

    app.switchTab('teams');
    expect(document.getElementById('team-owner-buttons').querySelectorAll('button').length).toBe(ftlmData.allTimeStandings.length);
    expect(document.getElementById('franchise-profile-card').innerHTML.length).toBeGreaterThan(100);

    app.switchTab('analytics');
    expect(document.getElementById('tab-analytics').classList.contains('hidden')).toBe(false);
  });

  it('renders Light-Mode Broadsheet & Greenback theme across all tabs with zero CRT/Pride/dark leaks', async () => {
    // 1. HTML root declares light-mode data-theme="ftlm" without dark class
    expect(ftlmHtmlRaw).toMatch(/<html[^>]*data-theme="ftlm"/i);
    expect(ftlmHtmlRaw).not.toMatch(/<html[^>]*class="[^"]*\bdark\b/i);

    const app = createLeagueApp(FTLM_CONFIG);
    await app.initApp();

    const forbiddenTokens = [
      // Pride Guys leaks
      'font-fredoka',
      'crt-glow-pink',
      'rainbow-text',
      'bg-pink-',
      'text-pink-',
      'border-pink-',
      'bg-purple-',
      'text-purple-',
      'border-purple-',
      'bg-rose-',
      'text-rose-',
      // CRT & old dark speakeasy / mafia leaks
      'crt-glow',
      'bg-black',
      'bg-emerald-9',
      'border-emerald-9',
      'text-emerald-3',
      'text-emerald-4',
      'bg-[#020b05]',
      'bg-[#052611]',
      'bg-[#08110c]',
      'bg-[#1b170e]',
      'text-[#f3ead8]',
      "BOOKIE'S EDGE"
    ];

    const assertPurityOf = (html, contextLabel, { requireGreenBg = true } = {}) => {
      for (const token of forbiddenTokens) {
        expect(html, `Leaked "${token}" in ${contextLabel}`).not.toContain(token);
      }
      if (requireGreenBg) {
        expect(html, `Missing bg-ftlm-green or text-ftlm-ink in ${contextLabel}`).toMatch(/bg-ftlm-green|bg-ftlm-cotton|text-ftlm-ink/);
      }
    };

    // Tab 1: The Wire + full document shell
    expect(ftlmHtmlRaw).not.toContain('crt-glow');
    expect(ftlmHtmlRaw).not.toContain('font-fredoka');
    assertPurityOf(document.body.innerHTML, 'wire (default) & shell');
    expect(document.body.innerHTML).toContain('bg-ftlm-cotton');
    expect(document.body.innerHTML).toContain('bg-ftlm-green');
    expect(document.body.innerHTML).toContain('text-ftlm-ink');

    // Tab 2: The Ledger (Seasons - 2026, 2025 Standings, 2025 Playoff Bracket, All-Time Standings & Dynasty)
    app.switchTab('seasons');
    const seasonsContainer = document.getElementById('seasons-view-container');
    app.selectSeason(2026);
    assertPurityOf(seasonsContainer.innerHTML, 'seasons 2026 standings');

    app.selectSeason(2025);
    assertPurityOf(seasonsContainer.innerHTML, 'seasons 2025 standings');

    window.switchSeasonsSubTab('playoff');
    const playoffHtml = seasonsContainer.innerHTML;
    expect(playoffHtml).toContain('FTLM CHAMPIONSHIP');
    expect(playoffHtml).toContain('FTLM Championship Winner');
    expect(playoffHtml).not.toContain('The Pride Cup Winner');
    assertPurityOf(playoffHtml, 'seasons 2025 playoff bracket');

    window.switchSeasonsSubTab('standings');
    app.selectSeason('allTime');
    assertPurityOf(seasonsContainer.innerHTML, 'seasons allTime standings');

    window.switchSeasonsSubTab('playoff');
    assertPurityOf(seasonsContainer.innerHTML, 'seasons allTime dynasty');

    // Tab 3: Matchups (2025 Week 13 recap + box score drawer)
    app.switchTab('matchups');
    const matchupSeasonSel = document.getElementById('matchup-season-select');
    if (matchupSeasonSel) {
      matchupSeasonSel.value = '2025';
      window.onMatchupSeasonChange();
    }
    window.switchMatchupWeek(13);
    const firstMatchupCard = document.querySelector('#matchups-cards-container [id^="matchup-card-"]');
    if (firstMatchupCard) {
      const mId = firstMatchupCard.id.replace('matchup-card-', '');
      window.toggleMatchupLineupBox(mId);
    }
    assertPurityOf(document.getElementById('tab-matchups').innerHTML, 'matchups 2025 wk13 recap');

    // Tab 4: The Books (all 4 stat filters)
    app.switchTab('stats');
    const statsTabEl = document.getElementById('tab-stats');
    for (const filterType of ['singleGameHigh', 'singleGameLow', 'seasonHigh', 'margins']) {
      window.filterStats(filterType);
      assertPurityOf(statsTabEl.innerHTML, `stats ${filterType}`);
    }

    // Tab 5: H2H (streaks, matrix, comparison)
    app.switchTab('h2h');
    const h2hTabEl = document.getElementById('tab-h2h');
    window.filterH2HStreaks('all', 'active');
    assertPurityOf(h2hTabEl.innerHTML, 'h2h streaks');
    window.filterH2HMatrix('all');
    assertPurityOf(h2hTabEl.innerHTML, 'h2h matrix');

    // Tab 6: The Vault (Dynasty, Legacy Podiums, Timeline, Playoff Stat Cards)
    app.switchTab('champs');
    expect(document.querySelectorAll('#ftlm-legacy-podiums-body tr').length).toBe(21);
    assertPurityOf(document.getElementById('tab-champs').innerHTML, 'champs vault');

    // Tab 7: Franchises
    app.switchTab('teams');
    assertPurityOf(document.getElementById('tab-teams').innerHTML, 'teams profile');

    // Tab 8: Analytics (Managerial Prowess + Luck Index) + final whole-document sweep
    app.switchTab('analytics');
    await new Promise(resolve => setTimeout(resolve, 25));
    assertPurityOf(document.getElementById('tab-analytics').innerHTML, 'analytics');
    assertPurityOf(document.body.innerHTML, 'full document final state');
  }, 20000);
});

