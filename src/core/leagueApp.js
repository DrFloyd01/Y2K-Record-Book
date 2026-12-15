import { createIcons, icons } from 'lucide';
import Chart from 'chart.js/auto';
import { loadLeagueData } from './dataLoader.js';
import { filterLeagueDataByMinYear } from './eraFilter.js';
import { escapeHtml } from './sanitizer.js';
import {
  isOneYearManager,
  formatPlayoffStageTag,
  formatPlayoffWeek,
  getStatCardTop5 as sharedGetStatCardTop5,
  getGlobalAllTimeStatRecords as sharedGetGlobalAllTimeStatRecords,
  getPlayoffMatchupResult as sharedGetPlayoffMatchupResult
} from '../analytics/statRecords.js';
import { getNormalizedPlayerName, getPlayerRingInfo as sharedGetPlayerRingInfo } from '../analytics/rings.js';
import { getPlayerLifetimeDraftHistory, filterDraftPicks } from '../analytics/draft.js';
import {
  buildStatCardTop5Popover as sharedBuildStatCardTop5Popover,
  getPlayerLifetimeDraftPopover as sharedGetPlayerLifetimeDraftPopover,
  getPlayerRingBadgeHtml as sharedGetPlayerRingBadgeHtml
} from '../components/popovers.js';
import {
  buildDynastyLeaderboardRows,
  getStandingsTargetField,
  getStandingsDefaultSortAsc,
  isStandingsWLSort,
  sortStandingsList
} from '../components/standingsView.js';
import { buildH2HComparisonBannerHtml, buildH2HGameLogRows } from '../components/h2hView.js';
import { buildPlayoffBracketHtml } from '../components/playoffView.js';
import { buildFranchiseProfileHtml, isConcludedSeason } from '../components/franchiseView.js';
import { buildManagerialProwessHtml, buildMatchupLineupCardHtml } from '../components/managerialView.js';
import {
  buildWeeklyMatchupsGridHtml,
  buildManagerSeasonGameLogHtml,
  computeMatchupStakes,
  sortMatchupsByStandingRank,
  getWeeklyMatchupDefaultState,
  getWeeklyRankMap
} from '../components/matchupsView.js';
import { computeManagerialLeaderboard } from '../analytics/managerial.js';
import { buildRecordsShowcaseHtml } from '../components/recordsView.js';
import { buildWireArchiveHtml, buildMatchupWireStripHtml } from '../components/wireView.js';

// Setup Lucide icons wrapper
function renderLucideIcons() {
  createIcons({ icons });
}

export function createLeagueApp(config) {
    const theme = config.theme;
    const isPride = theme.name === 'pride' || theme.name === 'PRIDE';
    const isFtlm = theme.name === 'ftlm' || theme.name === 'FTLM';
    const isCrt = !isPride && !isFtlm;
    const pickMode = (opts) => (isFtlm ? opts.ftlm : (isCrt ? opts.crt : opts.pride));
    const eraFilterEnabled = config.features?.eraFilter !== false;
    const leagueDisplayName = config.leagueName || config.name || 'League';

    const renderedTabs = new Set(['seasons']);
    let currentTab = config.defaultTab || 'seasons';
    let currentSeason = 2026;
    let currentDraftSeason = '2026';
    let currentMatchupSeason = 2026;
    let currentSeasonsSubTab = 'actual';
    let standingsSortField = 'rank';
    let standingsSortAsc = true;
    let luckChartInstance = null;
    let pfPaChartInstance = null;
    let isModernEraFilter = eraFilterEnabled
      ? localStorage.getItem('fantasy_era_filter_2022_plus') !== 'false'
      : false;
    let currentRecordCategory = 'all';
    let ftlmArchiveData = null;
    let wireHighlightId = null;
    const wireFilters = {
      season: 'all',
      category: 'all',
      owner: 'all',
      query: ''
    };

    async function loadWireArchive() {
      if (ftlmArchiveData) return ftlmArchiveData;
      if (!config.archivePath) return null;
      try {
        ftlmArchiveData = await loadLeagueData(config.archivePath);
        window.FTLM_ARCHIVE_DATA = ftlmArchiveData;
        return ftlmArchiveData;
      } catch (err) {
        console.warn('Could not load FTLM Wire archive:', err);
        return null;
      }
    }

    function renderWireTab() {
      const container = document.getElementById('wire-archive-container');
      if (!container) return;
      if (!ftlmArchiveData && config.archivePath) {
        container.innerHTML = `<div class="bg-ftlm-cotton border border-ftlm-rule rounded-sm p-6 text-center text-xs font-mono text-ftlm-brass shadow-sm">🗞️ Loading Commissioner's Broadsheet Archive...</div>`;
        loadWireArchive().then(loaded => {
          if (loaded) renderWireTab();
        });
        return;
      }
      container.innerHTML = buildWireArchiveHtml({
        archive: ftlmArchiveData,
        filters: wireFilters,
        highlightId: wireHighlightId
      });
      if (wireHighlightId) {
        const el = document.getElementById(`wire-entry-${wireHighlightId}`);
        if (el && typeof el.scrollIntoView === 'function') {
          setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }
      }
    }

    function setWireCategoryFilter(cat) {
      wireFilters.category = cat || 'all';
      wireHighlightId = null;
      renderWireTab();
    }

    function setWireSeasonFilter(season) {
      wireFilters.season = season || 'all';
      wireHighlightId = null;
      renderWireTab();
    }

    function setWireOwnerFilter(owner) {
      wireFilters.owner = owner || 'all';
      wireHighlightId = null;
      renderWireTab();
    }

    function setWireSearchQuery(q) {
      wireFilters.query = q || '';
      wireHighlightId = null;
      renderWireTab();
    }

    function openWireEntry(entryId) {
      wireFilters.season = 'all';
      wireFilters.category = 'all';
      wireFilters.owner = 'all';
      wireFilters.query = '';
      wireHighlightId = entryId || null;
      switchTab('wire');
    }

    function updateEraToggleUI() {
      const btnModern = document.getElementById('era-btn-modern');
      const btnAll = document.getElementById('era-btn-all');
      const headerEraText = document.getElementById('header-era-text');

      if (btnModern && btnAll) {
        if (isModernEraFilter) {
          btnModern.className = isCrt ? 'px-2 py-0.5 text-[10px] font-bold font-mono transition-all rounded-sm bg-emerald-900/90 text-emerald-200 border border-emerald-400 crt-glow shadow-[0_0_8px_rgba(0,255,102,0.3)]' : 'px-2.5 py-0.5 text-[10px] font-bold font-fredoka transition-all rounded-full bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-500 text-white shadow-sm';
          btnAll.className = isCrt ? 'px-2 py-0.5 text-[10px] font-bold font-mono transition-all rounded-sm text-emerald-600 hover:text-emerald-300 border border-transparent' : 'px-2.5 py-0.5 text-[10px] font-bold font-fredoka transition-all rounded-full text-purple-800 hover:text-pink-600 bg-transparent';
        } else {
          btnAll.className = isCrt ? 'px-2 py-0.5 text-[10px] font-bold font-mono transition-all rounded-sm bg-emerald-900/90 text-emerald-200 border border-emerald-400 crt-glow shadow-[0_0_8px_rgba(0,255,102,0.3)]' : 'px-2.5 py-0.5 text-[10px] font-bold font-fredoka transition-all rounded-full bg-gradient-to-r from-pink-500 via-purple-500 to-indigo-500 text-white shadow-sm';
          btnModern.className = isCrt ? 'px-2 py-0.5 text-[10px] font-bold font-mono transition-all rounded-sm text-emerald-600 hover:text-emerald-300 border border-transparent' : 'px-2.5 py-0.5 text-[10px] font-bold font-fredoka transition-all rounded-full text-purple-800 hover:text-pink-600 bg-transparent';
        }
      }

      if (headerEraText && config.activeEraLabel) {
        headerEraText.innerText = isModernEraFilter ? config.activeEraLabel.modern : config.activeEraLabel.allTime;
      } else if (headerEraText) {
        headerEraText.innerText = isModernEraFilter ? '2022–2026' : '2018–2026';
      }
    }

    function setModernEraFilter(isModern) {
      if (isModern === isModernEraFilter && window.LEAGUE_DATA) return;
      isModernEraFilter = isModern;
      try {
        localStorage.setItem('fantasy_era_filter_2022_plus', isModern ? 'true' : 'false');
      } catch (e) {
        console.warn('Could not persist era filter to localStorage:', e);
      }

      if (window.RAW_LEAGUE_DATA) {
        window.LEAGUE_DATA = isModern
          ? filterLeagueDataByMinYear(window.RAW_LEAGUE_DATA, 2022)
          : window.RAW_LEAGUE_DATA;
      }

      const availableSeasons = window.LEAGUE_DATA.seasons || [];
      if (currentSeason !== 'allTime' && !availableSeasons.includes(Number(currentSeason))) {
        currentSeason = availableSeasons[0] || 2026;
      }
      if (!availableSeasons.includes(Number(currentDraftSeason))) {
        currentDraftSeason = String(availableSeasons[0] || 2026);
      }
      if (!availableSeasons.includes(Number(currentMatchupSeason))) {
        currentMatchupSeason = availableSeasons[0] || 2026;
      }

      updateEraToggleUI();

      initSeasonSelector();
      initStatsYearSelects();
      initTeamOwnerSelect();
      initH2HSelects();
      initDraftTab();
      initMatchupsTab();

      renderStandings();
      renderStatRecords();

      if (currentTab === 'h2h') {
        renderH2HComparison();
        renderH2HMatrix();
        renderH2HStreaks('all', 'active');
      } else if (currentTab === 'champs') {
        renderChamps();
      } else if (currentTab === 'teams') {
        renderFranchiseProfile();
      } else if (currentTab === 'stats') {
        renderStatsTable();
      } else if (currentTab === 'matchups') {
        renderMatchupsTab();
      } else if (currentTab === 'draft') {
        renderDraftPage();
      } else if (currentTab === 'analytics') {
        renderAnalytics();
      }

      renderLucideIcons();
    }

    function toggleModernEra() {
      setModernEraFilter(!isModernEraFilter);
    }

    function updateNavIndicator(tabId) {
      const activeBtn = document.getElementById(`nav-${tabId}`);
      const indicator = document.getElementById('nav-indicator');
      if (activeBtn && indicator) {
        indicator.style.left = `${activeBtn.offsetLeft}px`;
        indicator.style.width = `${activeBtn.offsetWidth}px`;
        indicator.style.opacity = '1';
      }
    }

    if (config.hasNavIndicator) {
      window.addEventListener('resize', () => updateNavIndicator(currentTab));
    }

    async function initApp() {
      try {
        const [rawLeagueData] = await Promise.all([
          loadLeagueData(config.dataPath),
          config.archivePath ? loadWireArchive() : Promise.resolve(null)
        ]);
        window.RAW_LEAGUE_DATA = rawLeagueData;
        window.LEAGUE_DATA = (eraFilterEnabled && isModernEraFilter)
          ? filterLeagueDataByMinYear(window.RAW_LEAGUE_DATA, 2022)
          : window.RAW_LEAGUE_DATA;
        updateEraToggleUI();
        initSeasonSelector();
        initStatsYearSelects();
        renderStandings();
        renderStatRecords();
        initH2HSelects();
        renderedTabs.add('seasons');
        if (config.hasNavIndicator) {
          updateNavIndicator('seasons');
        }

        // Direct Deep Linking Support via URL Hash (e.g. #challenges or #bounties or #matchups?season=...&week=...)
        const rawHash = (window.location.hash || '').replace(/^#/, '').trim();
        const initialHash = rawHash.split('?')[0].split('&')[0].split('/')[0].toLowerCase();
        const validTabs = config.validTabs || ['seasons', 'stats', 'matchups', 'h2h', 'champs', 'teams', 'draft', 'analytics', 'challenges', 'bounties', 'playoffs', 'bracket'];
        if (initialHash && validTabs.includes(initialHash)) {
          if (initialHash === 'playoffs' || initialHash === 'bracket') {
            switchTab('seasons');
            if (typeof switchSeasonsSubTab === 'function') switchSeasonsSubTab('playoff');
          } else if (initialHash === 'matchups' || initialHash === 'matchup') {
            const urlParams = new URLSearchParams(window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '');
            const s = urlParams.get('season') || urlParams.get('year') || urlParams.get('y');
            const w = urlParams.get('week') || urlParams.get('w');
            const o1 = urlParams.get('o1') || urlParams.get('owner1');
            const o2 = urlParams.get('o2') || urlParams.get('owner2');
            if (s && w && typeof jumpToMatchup === 'function') {
              jumpToMatchup(s, w, o1, o2);
            } else {
              switchTab('matchups');
            }
          } else {
            const targetTab = (initialHash === 'bounties') ? 'challenges' : initialHash;
            switchTab(targetTab);
          }
        } else if (config.defaultTab && config.defaultTab !== 'seasons' && document.getElementById(`tab-${config.defaultTab}`)) {
          switchTab(config.defaultTab);
        } else {
          renderLucideIcons();
        }
      } catch (err) {
        console.error(`Error initializing ${config.name} app:`, err);
      }
    }

    window.addEventListener('hashchange', () => {
      const rawHash = (window.location.hash || '').replace(/^#/, '').trim();
      const newHash = rawHash.split('?')[0].split('&')[0].split('/')[0].toLowerCase();
      const validTabs = config.validTabs || ['seasons', 'stats', 'matchups', 'h2h', 'champs', 'teams', 'draft', 'analytics', 'challenges', 'bounties', 'playoffs', 'bracket'];
      if (newHash && validTabs.includes(newHash)) {
        if (newHash === 'playoffs' || newHash === 'bracket') {
          switchTab('seasons');
          if (typeof switchSeasonsSubTab === 'function') switchSeasonsSubTab('playoff');
        } else if (newHash === 'matchups' || newHash === 'matchup') {
          const urlParams = new URLSearchParams(window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '');
          const s = urlParams.get('season') || urlParams.get('year') || urlParams.get('y');
          const w = urlParams.get('week') || urlParams.get('w');
          const o1 = urlParams.get('o1') || urlParams.get('owner1');
          const o2 = urlParams.get('o2') || urlParams.get('owner2');
          if (s && w && typeof jumpToMatchup === 'function') {
            jumpToMatchup(s, w, o1, o2);
          } else {
            if (currentTab !== 'matchups') switchTab('matchups');
          }
        } else {
          const targetTab = (newHash === 'bounties') ? 'challenges' : newHash;
          if (currentTab !== targetTab) switchTab(targetTab);
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      const isInputActive = document.activeElement && (
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) ||
        document.activeElement.isContentEditable
      );
      if (e.key === 'Escape' || (!isInputActive && (e.key === 'Backspace' || e.key === 'BrowserBack'))) {
        if (window.matchupReturnHistory && currentTab === 'matchups') {
          e.preventDefault();
          returnFromMatchupJump();
        }
      }
    });

    window.addEventListener('popstate', (e) => {
      if (window.matchupReturnHistory && currentTab === 'matchups') {
        returnFromMatchupJump();
      }
    });

    function switchTab(tabId, options = {}) {
      const targetTabEl = document.getElementById(`tab-${tabId}`);
      if (!targetTabEl) return;
      setTimeout(renderLucideIcons, 0);
      currentTab = tabId;
      window.scrollTo(0, 0);
      if (typeof window !== 'undefined' && window.location && window.history && window.history.replaceState) {
        const currentHash = (window.location.hash || '').replace(/^#/, '').split('?')[0].toLowerCase();
        if (currentHash !== tabId) {
          history.replaceState(null, null, `#${tabId}`);
        }
      }
      if (tabId !== 'matchups') {
        window.matchupReturnHistory = null;
        updateMatchupReturnUI();
      }
      document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
      targetTabEl.classList.remove('hidden');

      if (isFtlm) {
        document.querySelectorAll('.nav-btn').forEach(btn => {
          btn.className = 'nav-btn px-2.5 lg:px-3 py-1.5 text-xs font-mono font-bold tracking-wider uppercase border border-transparent text-ftlm-muted hover:text-ftlm-green hover:bg-ftlm-greenTint transition-colors rounded-sm';
        });
        const activeNav = document.getElementById(`nav-${tabId}`);
        if (activeNav) {
          activeNav.className = 'nav-btn px-2.5 lg:px-3 py-1.5 text-xs font-mono font-bold tracking-wider uppercase border border-ftlm-green bg-ftlm-green text-ftlm-cotton transition-colors rounded-sm shadow-sm';
        }
      } else if (isCrt) {
        document.querySelectorAll('.nav-btn').forEach(btn => {
          btn.classList.remove('bg-emerald-900/60', 'text-emerald-300', 'border-emerald-500');
          btn.classList.add('text-emerald-500', 'border-transparent');
        });
        const activeNav = document.getElementById(`nav-${tabId}`);
        if (activeNav) {
          activeNav.classList.add('bg-emerald-900/60', 'text-emerald-300', 'border-emerald-500');
          activeNav.classList.remove('text-emerald-500', 'border-transparent');
        }
      } else {
        document.querySelectorAll('.nav-btn').forEach(btn => {
          btn.className = 'nav-btn relative z-10 px-4 py-1.5 text-xs font-bold font-fredoka rounded-full transition-all duration-200 text-purple-800 hover:text-pink-600';
        });
        const activeNav = document.getElementById(`nav-${tabId}`);
        if (activeNav) {
          activeNav.className = 'nav-btn relative z-10 px-4 py-1.5 text-xs font-black font-fredoka rounded-full transition-all duration-200 text-white';
          updateNavIndicator(tabId);
          setTimeout(() => updateNavIndicator(tabId), 50);
        }
      }

      document.querySelectorAll('.mobile-nav-btn').forEach(btn => {
        if (isFtlm) {
          btn.className = 'mobile-nav-btn flex flex-col items-center justify-center flex-1 text-ftlm-muted hover:text-ftlm-green font-medium transition-colors';
        } else if (isCrt) {
          btn.classList.remove('text-emerald-400', 'font-bold');
          btn.classList.add('text-emerald-700');
        } else {
          btn.className = 'mobile-nav-btn flex flex-col items-center justify-center flex-1 text-purple-800/60 font-medium transition-all';
        }
      });
      const activeMobileNav = document.getElementById(`mobile-nav-${tabId}`);
      if (activeMobileNav) {
        if (isFtlm) {
          activeMobileNav.className = 'mobile-nav-btn flex flex-col items-center justify-center flex-1 text-ftlm-green font-bold transition-colors';
        } else if (isCrt) {
          activeMobileNav.classList.add('text-emerald-400', 'font-bold');
          activeMobileNav.classList.remove('text-emerald-700');
        } else {
          activeMobileNav.className = 'mobile-nav-btn flex flex-col items-center justify-center flex-1 text-pink-600 font-black scale-105 transition-all';
        }
      }

      if (tabId === 'wire') {
        renderWireTab();
      } else if (tabId === 'h2h') {
        renderH2HComparison();
        renderH2HMatrix();
        renderH2HStreaks('all', 'active');
      } else if (tabId === 'champs') {
        renderChamps();
      } else if (tabId === 'teams') {
        initTeamOwnerSelect();
      } else if (tabId === 'stats') {
        renderStatsTable();
      } else if (tabId === 'matchups') {
        if (!options.skipMatchupsInit) {
          initMatchupsTab();
        }
      } else if (tabId === 'draft') {
        initDraftTab();
      } else if (tabId === 'analytics') {
        renderAnalytics();
        renderAnalyticsCharts();
      }
      renderedTabs.add(tabId);
    }

    function initSeasonSelector() {
      const container = document.getElementById('season-selector-container');
      container.innerHTML = '';
      const seasons = [...window.LEAGUE_DATA.seasons].reverse();

      seasons.forEach(yr => {
        const btn = document.createElement('button');
        btn.id = `btn-season-${yr}`;
        btn.onclick = () => selectSeason(yr);
        if (isFtlm) {
          btn.className = `px-3 py-1 text-xs font-mono font-bold tracking-wide transition-colors border rounded-sm ${yr === currentSeason ? 'bg-ftlm-green text-ftlm-cotton border-ftlm-green shadow-sm' : 'bg-ftlm-cotton text-ftlm-ink border-ftlm-rule hover:border-ftlm-green hover:text-ftlm-green'}`;
        } else if (isCrt) {
          btn.className = `px-2.5 py-1 text-xs font-bold transition-all border ${yr === currentSeason ? 'bg-emerald-900 text-emerald-300 border-emerald-400' : 'bg-black text-emerald-600 border-emerald-900 hover:border-emerald-700'}`;
        } else {
          btn.className = `px-3 py-1 text-xs font-bold transition-all border rounded-full ${yr === currentSeason ? 'bg-gradient-to-r from-pink-500 to-purple-500 text-white border-pink-400 shadow-sm font-fredoka' : 'bg-white text-purple-800 border-pink-200 hover:border-pink-400 hover:text-pink-600 font-fredoka'}`;
        }
        btn.innerText = yr;
        container.appendChild(btn);
      });

      const allTimeBtn = document.createElement('button');
      allTimeBtn.id = 'btn-season-allTime';
      allTimeBtn.onclick = () => selectSeason('allTime');
      if (isFtlm) {
        allTimeBtn.className = 'px-3 py-1 text-xs font-mono font-bold tracking-wide transition-colors border rounded-sm bg-ftlm-cotton text-ftlm-ink border-ftlm-rule hover:border-ftlm-green hover:text-ftlm-green';
        allTimeBtn.innerText = isModernEraFilter ? '2022+ ERA' : 'ALL-TIME';
      } else if (isCrt) {
        allTimeBtn.className = 'px-2.5 py-1 text-xs font-bold transition-all border bg-black text-emerald-600 border-emerald-900 hover:border-emerald-700';
        allTimeBtn.innerText = isModernEraFilter ? '2022+_ERA' : 'ALL_TIME';
      } else {
        allTimeBtn.className = 'px-3 py-1 text-xs font-bold transition-all border rounded-full bg-white text-purple-800 border-pink-200 hover:border-pink-400 hover:text-pink-600 font-fredoka';
        allTimeBtn.innerText = isModernEraFilter ? '🦄 2022+_ERA' : '🌈 ALL_TIME';
      }
      container.appendChild(allTimeBtn);
    }

    function selectSeason(yr) {
      currentSeason = yr;
      document.querySelectorAll('#season-selector-container button').forEach(btn => {
        btn.className = pickMode({
          ftlm: 'px-3 py-1 text-xs font-mono font-bold tracking-wide transition-colors border rounded-sm bg-ftlm-cotton text-ftlm-ink border-ftlm-rule hover:border-ftlm-green hover:text-ftlm-green',
          crt: 'px-2.5 py-1 text-xs font-bold transition-all border bg-black text-emerald-600 border-emerald-900 hover:border-emerald-700',
          pride: 'px-3 py-1 text-xs font-bold transition-all border rounded-full bg-white text-purple-800 border-pink-200 hover:border-pink-400 hover:text-pink-600 font-fredoka'
        });
      });
      const activeBtn = document.getElementById(`btn-season-${yr}`);
      if (activeBtn) {
        activeBtn.className = pickMode({
          ftlm: 'px-3 py-1 text-xs font-mono font-bold tracking-wide transition-colors border rounded-sm bg-ftlm-green text-ftlm-cotton border-ftlm-green shadow-sm',
          crt: 'px-2.5 py-1 text-xs font-bold transition-all border bg-emerald-900 text-emerald-300 border-emerald-400',
          pride: 'px-3 py-1 text-xs font-bold transition-all border rounded-full bg-gradient-to-r from-pink-500 to-purple-500 text-white border-pink-400 shadow-sm font-fredoka'
        });
      }

      const banner = document.getElementById('champion-banner');
      const playoffSubBtn = document.getElementById('subnav-playoff');
      if (yr === 'allTime') {
        standingsSortField = 'winPct';
        standingsSortAsc = false;
        banner.innerHTML = pickMode({
          ftlm: isModernEraFilter ? `LEDGER EDITION: <span class="font-bold text-ftlm-green">Modern Era Cumulative Standings (2022–Present)</span>` : `LEDGER EDITION: <span class="font-bold text-ftlm-green">All-Time Cumulative League Standings</span>`,
          crt: isModernEraFilter ? `&gt; ARCHIVE_VIEW: <span class="font-bold text-emerald-300 crt-glow">Modern Era Cumulative Standings (2022–Present)</span>` : `&gt; ARCHIVE_VIEW: <span class="font-bold text-emerald-300 crt-glow">All-Time Cumulative League Standings</span>`,
          pride: isModernEraFilter ? `✨ ARCHIVE VIEW: <span class="font-bold text-pink-700">Modern Era Cumulative Standings (2022–Present)</span>` : `✨ ARCHIVE VIEW: <span class="font-bold text-pink-700">All-Time Cumulative League Standings</span>`
        });
        if (playoffSubBtn) playoffSubBtn.innerHTML = pickMode({ ftlm: `DYNASTY LEDGER`, crt: `[+] DYNASTY LEADERBOARD`, pride: `👑 DYNASTY LEADERBOARD` });
      } else {
        standingsSortField = 'rank';
        standingsSortAsc = true;
        const champ = window.LEAGUE_DATA.championships.find(c => c.seasonYear === yr);
        if (champ) {
          banner.innerHTML = pickMode({
            ftlm: `DEFENDING CHAMPION: <span class="font-bold text-ftlm-green">${champ.firstTeam}</span> (${yr} ${config.cupName} Winner — ${champ.firstOwner})`,
            crt: `&gt; ACTIVE_CHAMPION: <span class="font-bold text-emerald-300 crt-glow">${champ.firstTeam}</span> (${yr} ${config.cupName} Winner - ${champ.firstOwner})`,
            pride: `🏆 Defending Champion: <span class="font-bold text-pink-700">${champ.firstTeam}</span> (${yr} ${config.cupName} Winner - ${champ.firstOwner})`
          });
        } else {
          banner.innerHTML = pickMode({
            ftlm: `SEASON LEDGER: <span class="font-bold text-ftlm-green">${yr} Season</span>`,
            crt: `&gt; SEASON_VIEW: <span class="font-bold text-emerald-300">${yr} Season</span>`,
            pride: `📅 Season View: <span class="font-bold text-pink-700">${yr} Season</span>`
          });
        }
        if (playoffSubBtn) playoffSubBtn.innerHTML = pickMode({ ftlm: `PLAYOFF BRACKET`, crt: `[+] PLAYOFF BRACKET`, pride: `🏆 PLAYOFF BRACKET` });
      }

      renderStandings();
      renderStatRecords();
    }

    function switchSeasonsSubTab(subTab) {
      currentSeasonsSubTab = subTab;
      if (isFtlm) {
        document.querySelectorAll('.subnav-btn').forEach(btn => {
          btn.className = 'subnav-btn px-4 py-1.5 text-xs font-mono font-bold tracking-wider uppercase transition-colors border border-transparent text-ftlm-muted hover:text-ftlm-green rounded-sm';
        });
        const activeSub = document.getElementById(`subnav-${subTab}`);
        if (activeSub) {
          activeSub.className = 'subnav-btn px-4 py-1.5 text-xs font-mono font-bold tracking-wider uppercase transition-colors border border-ftlm-green bg-ftlm-green text-ftlm-cotton rounded-sm shadow-sm';
        }
      } else if (isCrt) {
        document.querySelectorAll('.subnav-btn').forEach(btn => {
          btn.classList.remove('bg-emerald-900', 'text-emerald-300', 'border', 'border-emerald-500');
          btn.classList.add('text-emerald-600');
        });
        const activeSub = document.getElementById(`subnav-${subTab}`);
        if (activeSub) {
          activeSub.classList.add('bg-emerald-900', 'text-emerald-300', 'border', 'border-emerald-500');
          activeSub.classList.remove('text-emerald-600');
        }
      } else {
        document.querySelectorAll('.subnav-btn').forEach(btn => {
          btn.className = 'subnav-btn px-4 py-1 text-xs font-bold transition-all text-purple-700 hover:text-pink-700 rounded-lg font-fredoka';
        });
        const activeSub = document.getElementById(`subnav-${subTab}`);
        if (activeSub) {
          activeSub.className = 'subnav-btn px-4 py-1 text-xs font-bold transition-all bg-pink-500 text-white rounded-lg shadow-sm font-fredoka';
        }
      }
      renderStandings();
    }

    function sortStandings(field) {
      const targetField = getStandingsTargetField(field, currentSeason);

      if (standingsSortField === targetField) {
        standingsSortAsc = !standingsSortAsc;
      } else {
        standingsSortField = targetField;
        standingsSortAsc = getStandingsDefaultSortAsc(targetField);
      }
      renderStandings();
    }

    function renderStandings() {
      const container = document.getElementById('seasons-view-container');

      if (currentSeasonsSubTab === 'playoff') {
        if (currentSeason !== 'allTime') {
          renderPlayoffBracketView(container);
          return;
        } else {
          // In All-Time context, Playoff Bracket tab surfaces the full Dynasty Leaderboard
          container.innerHTML = `
            <div class="${pickMode({ ftlm: 'bg-ftlm-cotton border border-ftlm-rule rounded-sm p-5 mb-6 shadow-sm', crt: 'crt-box rounded p-4 mb-6', pride: 'crt-box rounded-2xl p-4 mb-6 border-2 border-pink-300 bg-white shadow-md' })}">
              <div class="text-xs ${pickMode({ ftlm: 'text-ftlm-brass font-mono', crt: 'text-emerald-400 font-mono', pride: 'text-pink-500 font-fredoka' })} tracking-widest font-bold uppercase mb-1">${pickMode({ ftlm: 'ALL-TIME DYNASTY LEDGER', crt: '&gt;_ ALL-TIME_DYNASTY_STANDINGS', pride: '✨ ALL-TIME DYNASTY STANDINGS' })}</div>
              <h2 class="text-2xl font-black ${pickMode({ ftlm: 'text-ftlm-ink font-editorial', crt: 'text-emerald-300 crt-glow font-mono', pride: 'text-purple-950 font-fredoka' })}">${config.cupName} &amp; DYNASTY LEADERBOARD</h2>
              <p class="text-xs ${pickMode({ ftlm: 'text-ftlm-muted font-broadsheet', crt: 'text-emerald-300/80 font-mono', pride: 'text-purple-800/80 font-sans' })} mt-1">Lifetime Championship Finishes, Placement Bins, and Playoff Win-Loss Records.</p>
            </div>
            <div class="${pickMode({ ftlm: 'bg-ftlm-cotton border border-ftlm-rule rounded-sm overflow-visible mb-8 shadow-sm', crt: 'crt-box rounded overflow-visible mb-8', pride: 'crt-box rounded-2xl overflow-visible mb-8 border-2 border-pink-300 bg-white shadow-md' })}">
              <div class="w-full overflow-x-auto md:overflow-visible no-scrollbar">
                <table class="w-full text-xs text-left border-collapse ${isFtlm || isCrt ? 'font-mono' : ''}">
                  <thead class="${pickMode({ ftlm: 'bg-ftlm-sheet text-ftlm-ink border-b-2 border-ftlm-green', crt: 'bg-[#052611] text-emerald-300 border-b border-emerald-600', pride: 'bg-pink-50/90 text-pink-600 border-b border-pink-200' })} font-bold text-xs">
                    <tr>
                      <th class="p-2 text-center">${isFtlm ? 'RANK' : (isCrt ? 'RANK' : 'Rank')}</th>
                      <th onclick="window.sortDynastyLeaderboard('ownerName')" class="p-2 text-left cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">MANAGER</th>
                      <th class="p-2 text-center">${isFtlm ? 'ACTIVE' : (isCrt ? 'ACTIVE' : 'Active')}</th>
                      <th onclick="window.sortDynastyLeaderboard('playoffWins')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">PLAYOFF W-L</th>
                      <th onclick="window.sortDynastyLeaderboard('playoffPct')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">PLAYOFF %</th>
                      <th onclick="window.sortDynastyLeaderboard('1st')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">🥇 1st</th>
                      <th onclick="window.sortDynastyLeaderboard('2nd')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">🥈 2nd</th>
                      <th onclick="window.sortDynastyLeaderboard('3rd')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">🥉 3rd</th>
                      <th onclick="window.sortDynastyLeaderboard('4th')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">4th</th>
                      <th onclick="window.sortDynastyLeaderboard('5th_6th')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">5th-6th</th>
                      <th onclick="window.sortDynastyLeaderboard('7th_12th')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">7th-12th</th>
                      <th onclick="window.sortDynastyLeaderboard('scoringTitles')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">${isFtlm ? 'SCORING TITLES' : '🎯 SCORING TITLES'}</th>
                      <th onclick="window.sortDynastyLeaderboard('coachingEfficiency')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">${isFtlm ? 'COACHING EFF' : '🧠 COACHING EFF'}</th>
                      <th onclick="window.sortDynastyLeaderboard('dOhs')" class="p-2 text-center cursor-pointer ${pickMode({ ftlm: 'hover:bg-ftlm-greenTint', crt: 'hover:bg-emerald-900', pride: 'hover:bg-pink-100/90' })}">${isFtlm ? "D'OHS" : "🤦‍♂️ D'OHS"}</th>
                    </tr>
                  </thead>
                  <tbody id="champs-leaderboard-body-seasons"></tbody>
                </table>
              </div>
            </div>
          `;

          const tbody = document.getElementById('champs-leaderboard-body-seasons');
          const leaderboard = window.LEAGUE_DATA.allTimeStandings.filter(s => !isOneYearManager(s.ownerName)).slice();
          const f = window.dynastySortField || '1st';
          leaderboard.sort((a, b) => {
            const cA = a.championships || {}, cB = b.championships || {};
            let vA = 0, vB = 0;
            if (f === 'coachingEfficiency') {
              vA = a.coachingEfficiency || 0; vB = b.coachingEfficiency || 0;
            } else if (f === 'dOhs') {
              vA = a.dOhs || 0; vB = b.dOhs || 0;
            } else if (f === '1st' || f === '2nd' || f === '3rd' || f === '4th') {
              vA = cA[f] || 0; vB = cB[f] || 0;
            } else if (f === '5th_6th') {
              vA = (a.finishes && a.finishes['5th_6th'] ? a.finishes['5th_6th'].length : 0);
              vB = (b.finishes && b.finishes['5th_6th'] ? b.finishes['5th_6th'].length : 0);
            } else if (f === '7th_12th') {
              vA = (a.finishes && a.finishes['7th_12th'] ? a.finishes['7th_12th'].length : 0);
              vB = (b.finishes && b.finishes['7th_12th'] ? b.finishes['7th_12th'].length : 0);
            } else if (f === 'scoringTitles') {
              vA = cA.scoringTitles || 0; vB = cB.scoringTitles || 0;
            } else if (f === 'playoffWins') {
              vA = a.playoffWins || 0; vB = b.playoffWins || 0;
            } else if (f === 'playoffPct') {
              vA = a.playoffPct || 0; vB = b.playoffPct || 0;
            } else if (f === 'ownerName') {
              return window.dynastySortAsc ? a.ownerName.localeCompare(b.ownerName) : b.ownerName.localeCompare(a.ownerName);
            } else {
              if ((cB['1st'] || 0) !== (cA['1st'] || 0)) return (cB['1st'] || 0) - (cA['1st'] || 0);
              if ((cB['2nd'] || 0) !== (cA['2nd'] || 0)) return (cB['2nd'] || 0) - (cA['2nd'] || 0);
              if ((cB['3rd'] || 0) !== (cA['3rd'] || 0)) return (cB['3rd'] || 0) - (cA['3rd'] || 0);
              return b.winPct - a.winPct;
            }
            if (vA < vB) return window.dynastySortAsc ? -1 : 1;
            if (vA > vB) return window.dynastySortAsc ? 1 : -1;
            return b.winPct - a.winPct;
          });

          tbody.innerHTML = buildDynastyLeaderboardRows({
            leaderboard,
            championships: window.LEAGUE_DATA.championships,
            theme: theme
          });
          return;
        }
      }

      container.innerHTML = `
        <div class="${pickMode({ ftlm: 'bg-ftlm-cotton border border-ftlm-rule rounded-sm shadow-sm', crt: 'crt-box rounded', pride: 'crt-box rounded' })} overflow-visible mb-8">
          <div class="table-scroll-container">
            <table class="w-full min-w-[680px] text-xs text-left border-collapse ${isFtlm || isCrt ? 'font-mono' : ''}">
              <thead class="${pickMode({ ftlm: 'bg-ftlm-sheet text-ftlm-ink font-bold border-b-2 border-ftlm-green', crt: 'crt-box-header font-bold border-b border-emerald-600', pride: 'crt-box-header font-bold border-b border-pink-300' })}">
                <tr id="standings-table-header"></tr>
              </thead>
              <tbody id="standings-table-body"></tbody>
            </table>
          </div>
        </div>
      `;

      const headerTr = document.getElementById('standings-table-header');
      const tbody = document.getElementById('standings-table-body');
      headerTr.innerHTML = ''; tbody.innerHTML = '';

      let list = [];
      if (currentSeason === 'allTime') {
        // Filter out 1-year managers (Nick & Torin) from All-Time standings
        list = window.LEAGUE_DATA.allTimeStandings
          .filter(entry => !isOneYearManager(entry.ownerName))
          .map((entry, idx) => {
            const luckVal = entry.luck !== undefined ? entry.luck : 0;
            const ovrTot = (entry.ovrWins || 0) + (entry.ovrLosses || 0);
            const ovrWinPct = entry.ovrWinPct || (ovrTot > 0 ? Math.round(((entry.ovrWins || 0) / ovrTot) * 1000) / 10 : 0);
            const winPct = entry.winPct || (entry.wins + entry.losses > 0 ? Math.round((entry.wins / (entry.wins + entry.losses)) * 1000) / 10 : 0);
            return {
              rank: idx + 1,
              teamName: entry.teamName,
              ownerName: entry.ownerName,
              wins: entry.wins,
              losses: entry.losses,
              winPct: winPct,
              form: [],
              luck: luckVal,
              ovrWins: entry.ovrWins || 0,
              ovrLosses: entry.ovrLosses || 0,
              ovrWinPct: ovrWinPct,
              ovrRecord: entry.ovrRecord || `${entry.wins}-${entry.losses}`,
              weeklyWins: entry.weeklyWins || 0,
              wwDetails: entry.wwDetails || [],
              luckiestWins: entry.luckiestWins || 0,
              lwDetails: entry.lwDetails || [],
              heartbreaks: entry.heartbreaks || 0,
              hbDetails: entry.hbDetails || [],
              toughestLosses: entry.toughestLosses || 0,
              tlDetails: entry.tlDetails || [],
              dOhs: entry.dOhs !== undefined ? entry.dOhs : (entry.dOhDetails ? entry.dOhDetails.length : 0),
              dOhDetails: entry.dOhDetails || [],
              coachingEfficiency: entry.coachingEfficiency !== undefined ? entry.coachingEfficiency : null,
              optimalPointsFor: entry.optimalPointsFor !== undefined ? entry.optimalPointsFor : (entry.optimalPF !== undefined ? entry.optimalPF : null),
              optPfg: entry.optPfg !== undefined && entry.optPfg !== null ? entry.optPfg : ((entry.optimalPointsFor || entry.optimalPF) && (entry.wins + entry.losses > 0) ? Math.round(((entry.optimalPointsFor || entry.optimalPF) / (entry.wins + entry.losses)) * 10) / 10 : null),
              pointsFor: entry.pointsFor,
              pointsAgainst: entry.pointsAgainst
            };
          });
      } else {
        const sData = window.LEAGUE_DATA.seasonData[currentSeason];
        if (sData) {
          list = sData.standings.map(st => {
            const expW = parseInt((st.expRecord || '0-0').split('-')[0]) || 0;
            const luckVal = st.wins - expW;
            const optVal = st.optimalPointsFor !== undefined ? st.optimalPointsFor : st.optimalPF;
            return {
              ...st,
              optimalPointsFor: optVal,
              luck: luckVal
            };
          });
        }
      }

      sortStandingsList(list, {
        sortField: standingsSortField,
        sortAsc: standingsSortAsc,
        currentSeason: currentSeason
      });

      if (isFtlm) {
        headerTr.innerHTML = `
        <th onclick="sortStandings('rank')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint text-ftlm-ink font-mono text-[11px] uppercase tracking-wider">#</th>
        <th onclick="sortStandings('wins')" class="p-2.5 cursor-pointer hover:bg-ftlm-greenTint text-ftlm-ink font-mono text-[11px] uppercase tracking-wider">Franchise / Manager</th>
        <th onclick="sortStandings('wins')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint text-ftlm-ink font-mono text-[11px] uppercase tracking-wider">W-L</th>
        <th class="p-2.5 text-center text-ftlm-ink font-mono text-[11px] uppercase tracking-wider">Form</th>
        <th onclick="sortStandings('luck')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-ftlm-greenTint text-ftlm-green font-bold border border-ftlm-green rounded-sm text-xs hover:bg-ftlm-green hover:text-ftlm-cotton transition-colors inline-block">LUCK</span>
            <div class="tooltip-content tooltip-content-bottom p-2.5 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left font-normal min-w-[220px]">
              <span class="font-bold text-ftlm-green">Luck Index:</span> Actual wins minus expected wins (1 expected win awarded each week your score is in the top 50% of the league).
            </div>
          </div>
        </th>
        <th onclick="sortStandings('ovrRecord')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-ftlm-greenTint text-ftlm-green font-bold border border-ftlm-green rounded-sm text-xs hover:bg-ftlm-green hover:text-ftlm-cotton transition-colors inline-block">OVR</span>
            <div class="tooltip-content tooltip-content-bottom p-2.5 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left font-normal min-w-[240px]">
              <span class="font-bold text-ftlm-green">All-Play Record (OVR):</span> Your record if you played every manager every regular season week.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('weeklyWins')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-ftlm-greenTint text-ftlm-green font-bold border border-ftlm-green rounded-sm text-xs hover:bg-ftlm-green hover:text-ftlm-cotton transition-colors inline-block">WW</span>
            <div class="tooltip-content tooltip-content-bottom p-2.5 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left font-normal min-w-[220px]">
              <span class="font-bold text-ftlm-green">WW (Weekly Wins):</span> Highest scoring team in a regular season week.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('luckiestWins')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-bold border border-ftlm-brass rounded-sm text-xs hover:bg-ftlm-brass hover:text-ftlm-cotton transition-colors inline-block">LW</span>
            <div class="tooltip-content tooltip-content-bottom p-2.5 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left font-normal min-w-[220px]">
              <span class="font-bold text-ftlm-brass">LW (Luckiest Wins):</span> Lowest winning score in a regular season week.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('heartbreaks')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-ftlm-crimsonTint text-ftlm-crimson font-bold border border-ftlm-crimson rounded-sm text-xs hover:bg-ftlm-crimson hover:text-ftlm-cotton transition-colors inline-block">HB</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left font-normal min-w-[220px]">
              <span class="font-bold text-ftlm-crimson">HB (Heartbreaks):</span> Smallest point margin loss in a regular season week.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('toughestLosses')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-bold border border-ftlm-brass rounded-sm text-xs hover:bg-ftlm-brass hover:text-ftlm-cotton transition-colors inline-block">TL</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left font-normal min-w-[220px]">
              <span class="font-bold text-ftlm-brass">TL (Toughest Losses):</span> Highest losing score in a regular season week.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('dOhs')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-ftlm-crimsonTint text-ftlm-crimson font-bold border border-ftlm-crimson rounded-sm text-xs hover:bg-ftlm-crimson hover:text-ftlm-cotton transition-colors inline-block">DO</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left font-normal min-w-[260px]">
              <span class="font-bold text-ftlm-crimson">DO (D'Oh! Blunders):</span> Losses where swapping just 1 bench player would have won the matchup.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('coachingEfficiency')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-ftlm-greenTint text-ftlm-green font-bold border border-ftlm-green rounded-sm text-xs hover:bg-ftlm-green hover:text-ftlm-cotton transition-colors inline-block">EFF%</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left font-normal min-w-[260px]">
              <span class="font-bold text-ftlm-green">Coaching Efficiency %:</span> Actual PF / Optimal Best Ball PF. Measures start/sit accuracy.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('pointsFor')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint text-ftlm-ink font-mono text-[11px] uppercase tracking-wider">${currentSeason === 'allTime' ? 'PF/G' : 'PF'}</th>
        <th onclick="sortStandings('pointsAgainst')" class="p-2.5 text-center cursor-pointer hover:bg-ftlm-greenTint text-ftlm-ink font-mono text-[11px] uppercase tracking-wider">${currentSeason === 'allTime' ? 'PA/G' : 'PA'}</th>
        `;
      } else if (isCrt) {
        headerTr.innerHTML = `
        <th onclick="sortStandings('rank')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">#</th>
        <th onclick="sortStandings('wins')" class="p-2.5 cursor-pointer hover:bg-emerald-900">FRANCHISE_TEAM</th>
        <th onclick="sortStandings('wins')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">W-L</th>
        <th class="p-2.5 text-center">FORM</th>
        <th onclick="sortStandings('luck')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-emerald-950 text-emerald-300 font-bold border border-emerald-500 rounded text-xs hover:bg-emerald-900 transition-all inline-block shadow-sm">🍀 LUCK</span>
            <div class="tooltip-content tooltip-content-bottom p-2.5 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              🍀 <span class="font-bold text-emerald-400">Luck Index:</span> Actual wins minus expected wins (1 expected win awarded each week your score is in the top 50% of the league).
            </div>
          </div>
        </th>
        <th onclick="sortStandings('ovrRecord')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-emerald-950 text-emerald-300 font-bold border border-emerald-500 rounded text-xs hover:bg-emerald-900 transition-all inline-block shadow-sm">🌐 OVR</span>
            <div class="tooltip-content tooltip-content-bottom p-2.5 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl text-left font-normal min-w-[240px]">
              🌐 <span class="font-bold text-emerald-400">All-Play Record (OVR):</span> Your record if you played every manager every regular season week.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('weeklyWins')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-emerald-950 text-emerald-300 font-bold border border-emerald-500 rounded text-xs hover:bg-emerald-800 transition-all inline-block shadow-sm">⚡ WW</span>
            <div class="tooltip-content tooltip-content-bottom p-2.5 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              ⚡ <span class="font-bold text-emerald-400">WW (Weekly Wins):</span> Highest scoring team in a regular season week
            </div>
          </div>
        </th>
        <th onclick="sortStandings('luckiestWins')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-emerald-950 text-emerald-400 font-bold border border-emerald-600 rounded text-xs hover:bg-emerald-900 transition-all inline-block shadow-sm">🍀 LW</span>
            <div class="tooltip-content tooltip-content-bottom p-2.5 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              🍀 <span class="font-bold text-emerald-400">LW (Luckiest Wins):</span> Lowest winning score in a regular season week
            </div>
          </div>
        </th>
        <th onclick="sortStandings('heartbreaks')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-red-950/80 text-red-400 font-bold border border-red-700 rounded text-xs hover:bg-red-900 transition-all inline-block shadow-sm">💔 HB</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-black text-emerald-300 rounded border border-red-600 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              💔 <span class="font-bold text-red-400">HB (Heartbreaks):</span> Smallest point margin loss in a regular season week (losing by a hair)
            </div>
          </div>
        </th>
        <th onclick="sortStandings('toughestLosses')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-amber-950/80 text-amber-400 font-bold border border-amber-600 rounded text-xs hover:bg-amber-900 transition-all inline-block shadow-sm">🤕 TL</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-black text-emerald-300 rounded border border-amber-500 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              🤕 <span class="font-bold text-amber-400">TL (Toughest Losses):</span> Highest losing score in a regular season week (scoring tons of points in a loss)
            </div>
          </div>
        </th>
        <th onclick="sortStandings('dOhs')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-sky-950 text-sky-400 font-bold border border-sky-600 rounded text-xs hover:bg-sky-900 transition-all inline-block shadow-sm">🤦‍♂️ DO</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-black text-sky-300 rounded border border-sky-600 text-xs shadow-2xl text-left font-normal min-w-[260px]">
              🤦‍♂️ <span class="font-bold text-sky-400">DO (D'Oh! Blunders):</span> Losses where swapping just 1 bench player would have won the matchup!
            </div>
          </div>
        </th>
        <th onclick="sortStandings('coachingEfficiency')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-emerald-950 text-emerald-300 font-bold border border-emerald-500 rounded text-xs hover:bg-emerald-800 transition-all inline-block shadow-sm">🧠 EFF%</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-black text-emerald-300 rounded border border-emerald-500 text-xs shadow-2xl text-left font-normal min-w-[260px]">
              🧠 <span class="font-bold text-emerald-400">Coaching Efficiency %:</span> Actual PF / Optimal Best Ball PF. Measures how close start/sit decisions were to the max possible points.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('pointsFor')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">${currentSeason === 'allTime' ? 'PF/G' : 'PF'}</th>
        <th onclick="sortStandings('pointsAgainst')" class="p-2.5 text-center cursor-pointer hover:bg-emerald-900">${currentSeason === 'allTime' ? 'PA/G' : 'PA'}</th>
        `;
      } else {
        headerTr.innerHTML = `
        <th onclick="sortStandings('rank')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">#</th>
        <th onclick="sortStandings('wins')" class="p-2.5 cursor-pointer hover:bg-pink-100/90">FRANCHISE_TEAM</th>
        <th onclick="sortStandings('wins')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">W-L</th>
        <th class="p-2.5 text-center">FORM</th>
        <th onclick="sortStandings('luck')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-pink-50/90 text-pink-700 font-bold border border-pink-300 rounded text-xs hover:bg-pink-100/90 transition-all inline-block shadow-sm">🍀 LUCK</span>
            <div class="tooltip-content tooltip-content-bottom p-2 bg-white text-purple-950 rounded border border-pink-400 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              🍀 <span class="font-bold text-pink-600">Luck Index:</span> Actual wins minus expected wins (1 expected win awarded each week your score is in the top 50% of the league).
            </div>
          </div>
        </th>
        <th onclick="sortStandings('ovrRecord')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-pink-50/90 text-pink-700 font-bold border border-pink-300 rounded text-xs hover:bg-pink-100/90 transition-all inline-block shadow-sm">🌐 OVR</span>
            <div class="tooltip-content tooltip-content-bottom p-2 bg-white text-purple-950 rounded border border-pink-400 text-xs shadow-2xl text-left font-normal min-w-[240px]">
              🌐 <span class="font-bold text-pink-600">All-Play Record (OVR):</span> Your record if you played every manager every regular season week.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('weeklyWins')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-pink-50/90 text-pink-700 font-bold border border-pink-400 rounded text-xs hover:bg-purple-50 transition-all inline-block shadow-sm">⚡ WW</span>
            <div class="tooltip-content tooltip-content-bottom p-2 bg-white text-purple-950 rounded border border-pink-400 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              ⚡ <span class="font-bold text-pink-600">WW (Weekly Wins):</span> Highest scoring team in a regular season week
            </div>
          </div>
        </th>
        <th onclick="sortStandings('luckiestWins')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-pink-50/90 text-pink-600 font-bold border border-pink-300 rounded text-xs hover:bg-pink-100/90 transition-all inline-block shadow-sm">🍀 LW</span>
            <div class="tooltip-content tooltip-content-bottom p-2 bg-white text-purple-950 rounded border border-pink-400 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              🍀 <span class="font-bold text-pink-600">LW (Luckiest Wins):</span> Lowest winning score in a regular season week
            </div>
          </div>
        </th>
        <th onclick="sortStandings('heartbreaks')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-red-100 text-red-600 font-bold border border-red-300 rounded text-xs hover:bg-red-200 transition-all inline-block shadow-sm">💔 HB</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2 bg-white text-purple-950 rounded border border-red-600 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              💔 <span class="font-bold text-red-500">HB (Heartbreaks):</span> Smallest point margin loss in a regular season week (losing by a hair)
            </div>
          </div>
        </th>
        <th onclick="sortStandings('toughestLosses')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-amber-100 text-amber-800 font-bold border border-amber-300 rounded text-xs hover:bg-amber-200 transition-all inline-block shadow-sm">🤕 TL</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2 bg-white text-purple-950 rounded border border-amber-500 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              🤕 <span class="font-bold text-amber-600">TL (Toughest Losses):</span> Highest losing score in a regular season week (scoring tons of points in a loss)
            </div>
          </div>
        </th>
        <th onclick="sortStandings('dOhs')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-sky-100 text-sky-800 font-bold border border-sky-300 rounded text-xs hover:bg-sky-200 transition-all inline-block shadow-sm">🤦‍♂️ DO</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2 bg-white text-purple-950 rounded border border-sky-500 text-xs shadow-2xl text-left font-normal min-w-[220px]">
              🤦‍♂️ <span class="font-bold text-sky-600">DO (D'Oh! Blunders):</span> Lost a matchup despite having a single bench player who outscored a starter by enough to flip the loss into a win.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('coachingEfficiency')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">
          <div class="tooltip-trigger inline-block cursor-pointer">
            <span class="px-2 py-0.5 bg-pink-50 text-pink-700 font-bold border border-pink-400 rounded text-xs hover:bg-pink-100 transition-all inline-block shadow-sm">🧠 EFF%</span>
            <div class="tooltip-content tooltip-content-right tooltip-content-bottom p-2.5 bg-white text-purple-950 rounded border border-pink-400 text-xs shadow-2xl text-left font-normal min-w-[260px]">
              🧠 <span class="font-bold text-pink-600">Coaching Efficiency %:</span> Actual PF / Optimal Best Ball PF. Measures start/sit accuracy.
            </div>
          </div>
        </th>
        <th onclick="sortStandings('pointsFor')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">${currentSeason === 'allTime' ? 'PF/G' : 'PF'}</th>
        <th onclick="sortStandings('pointsAgainst')" class="p-2.5 text-center cursor-pointer hover:bg-pink-100/90">${currentSeason === 'allTime' ? 'PA/G' : 'PA'}</th>
        `;
      }

      list.forEach((item, idx) => {
        const tr = document.createElement('tr');
        const isTop3 = idx < 3;
        tr.className = pickMode({
          ftlm: `border-b border-ftlm-rule transition-colors ${isTop3 ? 'bg-ftlm-greenTint/60 font-semibold' : 'hover:bg-ftlm-sheet/70'}`,
          crt: `border-b border-emerald-950 transition-colors ${isTop3 ? 'bg-emerald-950/40 font-bold' : 'hover:bg-emerald-950/20'}`,
          pride: `border-b border-pink-100 transition-colors ${isTop3 ? 'bg-pink-50/60 font-bold' : 'hover:bg-pink-50/30'}`
        });

        let formHtml = isFtlm || isCrt ? '<div class="flex gap-1 justify-center font-mono font-bold text-[11px]">' : '<div class="flex gap-1 justify-center font-bold text-[11px]">';
        if (item.form && item.form.length > 0) {
          item.form.forEach(f => {
            if (isFtlm) {
              formHtml += (f === 'W')
                ? `<span class="text-ftlm-green">W</span>`
                : (f === 'T' ? `<span class="text-ftlm-brass">T</span>` : `<span class="text-ftlm-crimson">L</span>`);
            } else if (isCrt) {
              formHtml += (f === 'W') ? `<span class="text-emerald-400">W</span>` : `<span class="text-red-500">L</span>`;
            } else {
              formHtml += (f === 'W') ? `<span class="text-pink-600">W</span>` : `<span class="text-purple-400">L</span>`;
            }
          });
        } else {
          formHtml += pickMode({
            ftlm: `<span class="text-ftlm-muted">-</span>`,
            crt: `<span class="text-emerald-800">-</span>`,
            pride: `<span class="text-pink-200">-</span>`
          });
        }
        formHtml += '</div>';

        const luckVal = item.luck || 0;
        let luckBadge = '';
        if (isFtlm) {
          luckBadge = luckVal > 0
            ? `<span class="text-ftlm-green font-bold font-mono">+${luckVal} W</span>`
            : (luckVal < 0 ? `<span class="text-ftlm-crimson font-bold font-mono">${luckVal} W</span>` : `<span class="text-ftlm-muted font-mono">0</span>`);
        } else if (isCrt) {
          luckBadge = luckVal > 0
            ? `<span class="text-emerald-400 font-bold">+${luckVal} W</span>`
            : (luckVal < 0 ? `<span class="text-red-500 font-bold">${luckVal} W</span>` : `<span class="text-emerald-400">0</span>`);
        } else {
          luckBadge = luckVal > 0
            ? `<span class="text-pink-600 font-bold">+${luckVal} W</span>`
            : (luckVal < 0 ? `<span class="text-purple-400 font-bold">${luckVal} W</span>` : `<span class="text-pink-600">0</span>`);
        }

        const rowPopDir = idx < 5 ? ' tooltip-content-bottom' : '';
        const ftlmZeroBadge = `<span class="px-2 py-0.5 bg-ftlm-sheet text-ftlm-muted font-medium border border-ftlm-rule rounded-sm text-xs">0</span>`;

        // 1. WW Badge
        let wwBadge = pickMode({
          ftlm: ftlmZeroBadge,
          crt: `<span class="px-2 py-0.5 bg-black/60 text-emerald-600 font-bold border border-emerald-900/60 text-xs">0</span>`,
          pride: `<span class="px-2 py-0.5 bg-white/60 text-purple-700 font-bold border border-pink-200/60 text-xs">0</span>`
        });
        const wwCount = item.weeklyWins || 0;
        if (wwCount > 0 && item.wwDetails) {
          let tooltipList = item.wwDetails.map(d => {
            const yr = d.year || (currentSeason !== 'allTime' ? currentSeason : null);
            const yrStr = yr ? `${yr} ` : '';
            const clickAttr = yr ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${d.week}, '${(item.ownerName || '').replace(/'/g, "\\'")}', '${(d.oppOwner || '').replace(/'/g, "\\'")}')"` : '';
            return pickMode({
              ftlm: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-ftlm-greenTint text-ftlm-ink rounded-sm px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: <span class="font-bold text-ftlm-green font-mono">${d.score.toFixed(1)} PF</span></span>
                  <span class="text-[9px] text-ftlm-green opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono">Box ➔</span>
                </div>`,
              crt: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-emerald-900/60 hover:text-emerald-200 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: <span class="font-bold text-emerald-300">${d.score.toFixed(1)} PF</span></span>
                  <span class="text-[9px] text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono">📋 Box ➔</span>
                </div>`,
              pride: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-pink-50 hover:text-pink-800 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: <span class="font-bold text-pink-700">${d.score.toFixed(1)} PF</span></span>
                  <span class="text-[9px] text-pink-600 opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-fredoka">📋 Box ➔</span>
                </div>`
            });
          }).join('');

          wwBadge = pickMode({
            ftlm: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-ftlm-greenTint text-ftlm-green font-bold border border-ftlm-green rounded-sm text-xs">${wwCount}</span>
                <div class="tooltip-content${rowPopDir} p-3 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl min-w-[210px] text-left">
                  <div class="font-bold text-ftlm-green border-b border-ftlm-rule pb-1 mb-1">${item.teamName} Weekly Wins (${wwCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            crt: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-emerald-900 text-emerald-300 font-bold border border-emerald-500 text-xs">${wwCount}</span>
                <div class="tooltip-content${rowPopDir} p-2.5 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3">
                  <div class="font-bold text-emerald-400 border-b border-emerald-800 pb-1 mb-1">⚡ ${item.teamName} Weekly Wins (${wwCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            pride: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-pink-100 text-pink-700 font-bold border border-pink-300 text-xs">${wwCount}</span>
                <div class="tooltip-content${rowPopDir} p-2.5 bg-white text-purple-950 rounded border border-pink-400 text-xs shadow-2xl p-3 min-w-[200px] text-left">
                  <div class="font-bold text-pink-600 border-b border-pink-200 pb-1 mb-1">⚡ ${item.teamName} Weekly Wins (${wwCount})</div>
                  ${tooltipList}
                </div>
              </div>`
          });
        }

        // 2. LW Badge
        let lwBadge = pickMode({
          ftlm: ftlmZeroBadge,
          crt: `<span class="px-2 py-0.5 bg-black/60 text-emerald-600 font-bold border border-emerald-900/60 text-xs">0</span>`,
          pride: `<span class="px-2 py-0.5 bg-white/60 text-purple-700 font-bold border border-pink-200/60 text-xs">0</span>`
        });
        const lwCount = item.luckiestWins || 0;
        if (lwCount > 0 && item.lwDetails) {
          let tooltipList = item.lwDetails.map(d => {
            const yr = d.year || (currentSeason !== 'allTime' ? currentSeason : null);
            const yrStr = yr ? `${yr} ` : '';
            const clickAttr = yr ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${d.week}, '${(item.ownerName || '').replace(/'/g, "\\'")}', '${(d.oppOwner || '').replace(/'/g, "\\'")}')"` : '';
            return pickMode({
              ftlm: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-ftlm-brassTint text-ftlm-ink rounded-sm px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: <span class="font-bold text-ftlm-brass font-mono">${d.score.toFixed(1)} PF</span> vs ${d.oppOwner} (${d.oppScore.toFixed(1)})</span>
                  <span class="text-[9px] text-ftlm-brass opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono">Box ➔</span>
                </div>`,
              crt: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-emerald-900/60 hover:text-emerald-200 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: <span class="font-bold text-emerald-300">${d.score.toFixed(1)} PF</span> vs ${d.oppOwner} (${d.oppScore.toFixed(1)})</span>
                  <span class="text-[9px] text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono">📋 Box ➔</span>
                </div>`,
              pride: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-pink-50 hover:text-pink-800 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: <span class="font-bold text-pink-700">${d.score.toFixed(1)} PF</span> vs ${d.oppOwner} (${d.oppScore.toFixed(1)})</span>
                  <span class="text-[9px] text-pink-600 opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-fredoka">📋 Box ➔</span>
                </div>`
            });
          }).join('');

          lwBadge = pickMode({
            ftlm: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-bold border border-ftlm-brass rounded-sm text-xs">${lwCount}</span>
                <div class="tooltip-content${rowPopDir} p-3 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl min-w-[220px] text-left">
                  <div class="font-bold text-ftlm-brass border-b border-ftlm-rule pb-1 mb-1">${item.teamName} Luckiest Wins (${lwCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            crt: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-emerald-950 text-emerald-400 font-bold border border-emerald-600 text-xs">${lwCount}</span>
                <div class="tooltip-content${rowPopDir} p-2.5 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3">
                  <div class="font-bold text-emerald-400 border-b border-emerald-800 pb-1 mb-1">🍀 ${item.teamName} Luckiest Wins (${lwCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            pride: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-pink-100 text-pink-600 font-bold border border-pink-300 text-xs">${lwCount}</span>
                <div class="tooltip-content${rowPopDir} p-2.5 bg-white text-purple-950 rounded border border-pink-400 text-xs shadow-2xl p-3 min-w-[220px] text-left">
                  <div class="font-bold text-pink-600 border-b border-pink-200 pb-1 mb-1">🍀 ${item.teamName} Luckiest Wins (${lwCount})</div>
                  ${tooltipList}
                </div>
              </div>`
          });
        }

        // 3. HB Badge
        let hbBadge = pickMode({
          ftlm: ftlmZeroBadge,
          crt: `<span class="px-2 py-0.5 bg-black/60 text-emerald-600 font-bold border border-emerald-900/60 text-xs">0</span>`,
          pride: `<span class="px-2 py-0.5 bg-white/60 text-purple-700 font-bold border border-pink-200/60 text-xs">0</span>`
        });
        const hbCount = item.heartbreaks || 0;
        if (hbCount > 0 && item.hbDetails) {
          let tooltipList = item.hbDetails.map(d => {
            const yr = d.year || (currentSeason !== 'allTime' ? currentSeason : null);
            const yrStr = yr ? `${yr} ` : '';
            const clickAttr = yr ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${d.week}, '${(item.ownerName || '').replace(/'/g, "\\'")}', '${(d.oppOwner || '').replace(/'/g, "\\'")}')"` : '';
            return pickMode({
              ftlm: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-ftlm-crimsonTint text-ftlm-ink rounded-sm px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: Lost by <span class="font-bold text-ftlm-crimson font-mono">${d.margin.toFixed(2)} pts</span> (${d.score.toFixed(1)} - ${d.oppScore.toFixed(1)} vs ${d.oppOwner})</span>
                  <span class="text-[9px] text-ftlm-crimson opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono">Box ➔</span>
                </div>`,
              crt: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-red-950/60 hover:text-red-200 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: Lost by <span class="font-bold text-red-400">${d.margin.toFixed(2)} pts</span> (${d.score.toFixed(1)} - ${d.oppScore.toFixed(1)} vs ${d.oppOwner})</span>
                  <span class="text-[9px] text-red-400 opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono">📋 Box ➔</span>
                </div>`,
              pride: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-red-50 hover:text-red-800 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: Lost by <span class="font-bold text-red-600">${d.margin.toFixed(2)} pts</span> (${d.score.toFixed(1)} - ${d.oppScore.toFixed(1)} vs ${d.oppOwner})</span>
                  <span class="text-[9px] text-red-600 opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-fredoka">📋 Box ➔</span>
                </div>`
            });
          }).join('');

          hbBadge = pickMode({
            ftlm: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-ftlm-crimsonTint text-ftlm-crimson font-bold border border-ftlm-crimson rounded-sm text-xs">${hbCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-3 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl min-w-[220px] text-left">
                  <div class="font-bold text-ftlm-crimson border-b border-ftlm-rule pb-1 mb-1">${item.teamName} Heartbreaks (${hbCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            crt: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-red-950/80 text-red-400 font-bold border border-red-700 text-xs">${hbCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-2.5 bg-black text-emerald-300 rounded border border-red-600 text-xs shadow-2xl">
                  <div class="font-bold text-red-400 border-b border-red-900 pb-1 mb-1">💔 ${item.teamName} Heartbreaks (${hbCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            pride: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-red-100 text-red-600 font-bold border border-red-300 text-xs">${hbCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-2.5 bg-white text-purple-950 rounded border border-red-600 text-xs shadow-2xl p-3 min-w-[220px] text-left">
                  <div class="font-bold text-red-400 border-b border-red-900 pb-1 mb-1">💔 ${item.teamName} Heartbreaks (${hbCount})</div>
                  ${tooltipList}
                </div>
              </div>`
          });
        }

        // 4. TL Badge
        let tlBadge = pickMode({
          ftlm: ftlmZeroBadge,
          crt: `<span class="px-2 py-0.5 bg-black/60 text-emerald-600 font-bold border border-emerald-900/60 text-xs">0</span>`,
          pride: `<span class="px-2 py-0.5 bg-white/60 text-purple-700 font-bold border border-pink-200/60 text-xs">0</span>`
        });
        const tlCount = item.toughestLosses || 0;
        if (tlCount > 0 && item.tlDetails) {
          let tooltipList = item.tlDetails.map(d => {
            const yr = d.year || (currentSeason !== 'allTime' ? currentSeason : null);
            const yrStr = yr ? `${yr} ` : '';
            const clickAttr = yr ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${d.week}, '${(item.ownerName || '').replace(/'/g, "\\'")}', '${(d.oppOwner || '').replace(/'/g, "\\'")}')"` : '';
            return pickMode({
              ftlm: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-ftlm-brassTint text-ftlm-ink rounded-sm px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: Lost <span class="font-bold text-ftlm-brass font-mono">${d.score.toFixed(1)} - ${d.oppScore.toFixed(1)}</span> vs ${d.oppOwner} (${d.margin.toFixed(2)} pt margin)</span>
                  <span class="text-[9px] text-ftlm-brass opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono">Box ➔</span>
                </div>`,
              crt: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-amber-950/60 hover:text-amber-200 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: Lost <span class="font-bold text-amber-300">${d.score.toFixed(1)} - ${d.oppScore.toFixed(1)}</span> vs ${d.oppOwner} (${d.margin.toFixed(2)} pt margin)</span>
                  <span class="text-[9px] text-amber-400 opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-mono">📋 Box ➔</span>
                </div>`,
              pride: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-amber-50 hover:text-amber-900 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <span>• ${yrStr}Week ${d.week}: Lost <span class="font-bold text-amber-700">${d.score.toFixed(1)} - ${d.oppScore.toFixed(1)}</span> vs ${d.oppOwner} (${d.margin.toFixed(2)} pt margin)</span>
                  <span class="text-[9px] text-amber-600 opacity-0 group-hover:opacity-100 transition-opacity ml-1 font-fredoka">📋 Box ➔</span>
                </div>`
            });
          }).join('');

          tlBadge = pickMode({
            ftlm: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-bold border border-ftlm-brass rounded-sm text-xs">${tlCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-3 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl min-w-[220px] text-left">
                  <div class="font-bold text-ftlm-brass border-b border-ftlm-rule pb-1 mb-1">${item.teamName} Toughest Losses (${tlCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            crt: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-amber-950/60 text-amber-400 font-bold border border-amber-600 text-xs">${tlCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-2.5 bg-black text-emerald-300 rounded border border-amber-500 text-xs shadow-2xl">
                  <div class="font-bold text-amber-400 border-b border-amber-800 pb-1 mb-1">🤕 ${item.teamName} Toughest Losses (${tlCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            pride: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-amber-100 text-amber-800 font-bold border border-amber-300 text-xs">${tlCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-2.5 bg-white text-purple-950 rounded border border-amber-500 text-xs shadow-2xl p-3 min-w-[220px] text-left">
                  <div class="font-bold text-amber-400 border-b border-amber-800 pb-1 mb-1">🤕 ${item.teamName} Toughest Losses (${tlCount})</div>
                  ${tooltipList}
                </div>
              </div>`
          });
        }

        // 5. DO Badge (D'Ohs)
        let doBadge = pickMode({
          ftlm: ftlmZeroBadge,
          crt: `<span class="px-2 py-0.5 bg-black/60 text-emerald-600 font-bold border border-emerald-900/60 text-xs">0</span>`,
          pride: `<span class="px-2 py-0.5 bg-white/60 text-purple-700 font-bold border border-pink-200/60 text-xs">0</span>`
        });
        const doCount = item.dOhs !== undefined ? item.dOhs : (item.dOhDetails ? item.dOhDetails.length : 0);
        if (doCount > 0 && item.dOhDetails && item.dOhDetails.length > 0) {
          let tooltipList = item.dOhDetails.map(d => {
            const yr = d.year || (currentSeason !== 'allTime' ? currentSeason : null);
            const yrStr = yr ? `${yr} ` : '';
            const clickAttr = yr ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${d.week}, '${(item.ownerName || '').replace(/'/g, "\\'")}')"` : '';
            const swapStr = d.benchPlayer && d.starter
              ? pickMode({
                  ftlm: `Benched <span class="text-ftlm-green font-bold">${d.benchPlayer}</span> (${d.benchPoints} pts) for <span class="text-ftlm-crimson font-bold">${d.starter}</span> (${d.starterPoints} pts) ➔ <span class="text-ftlm-brass font-bold">+${d.netGain} PF</span> (Win by +${d.winMargin} pts)`,
                  crt: `Benched <span class="text-sky-300 font-bold">${d.benchPlayer}</span> (${d.benchPoints} pts) for <span class="text-red-400 font-bold">${d.starter}</span> (${d.starterPoints} pts) ➔ <span class="text-emerald-400 font-bold">+${d.netGain} PF</span> (Win by +${d.winMargin} pts)`,
                  pride: `Benched <span class="text-pink-700 font-bold">${d.benchPlayer}</span> (${d.benchPoints} pts) for <span class="text-purple-600 font-bold">${d.starter}</span> (${d.starterPoints} pts) ➔ <span class="text-amber-600 font-bold">+${d.netGain} PF</span> (Win by +${d.winMargin} pts)`
                })
              : `Benched winning player for starter`;
            return pickMode({
              ftlm: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-ftlm-crimsonTint text-ftlm-ink rounded-sm px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <div>• ${yrStr}Week ${d.week}: ${swapStr}</div>
                  <span class="text-[9px] text-ftlm-crimson opacity-0 group-hover:opacity-100 transition-opacity ml-2 shrink-0 font-mono">Box ➔</span>
                </div>`,
              crt: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-sky-950/60 hover:text-sky-200 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <div>• ${yrStr}Week ${d.week}: ${swapStr}</div>
                  <span class="text-[9px] text-sky-400 opacity-0 group-hover:opacity-100 transition-opacity ml-2 shrink-0 font-mono">📋 Box ➔</span>
                </div>`,
              pride: `<div class="py-0.5 text-xs text-left cursor-pointer hover:bg-sky-50 hover:text-sky-900 rounded px-1 transition-colors flex items-center justify-between group" ${clickAttr} title="Click to jump to matchup">
                  <div>• ${yrStr}Week ${d.week}: ${swapStr}</div>
                  <span class="text-[9px] text-sky-600 opacity-0 group-hover:opacity-100 transition-opacity ml-2 shrink-0 font-fredoka">📋 Box ➔</span>
                </div>`
            });
          }).join('');

          doBadge = pickMode({
            ftlm: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-ftlm-crimsonTint text-ftlm-crimson font-bold border border-ftlm-crimson rounded-sm text-xs">${doCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-3 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl min-w-[280px] text-left z-50">
                  <div class="font-bold text-ftlm-crimson border-b border-ftlm-rule pb-1 mb-1">${item.teamName} D'Oh! Blunders (${doCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            crt: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-sky-950 text-sky-400 font-bold border border-sky-600 text-xs">${doCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-2.5 bg-black text-sky-300 rounded border border-sky-600 text-xs shadow-2xl min-w-[280px] text-left z-50">
                  <div class="font-bold text-sky-400 border-b border-sky-900 pb-1 mb-1">🤦‍♂️ ${item.teamName} D'Oh! Blunders (${doCount})</div>
                  ${tooltipList}
                </div>
              </div>`,
            pride: `<div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 bg-sky-100 text-sky-800 font-bold border border-sky-300 text-xs">${doCount}</span>
                <div class="tooltip-content tooltip-content-right${rowPopDir} p-2.5 bg-white text-purple-950 rounded border border-sky-500 text-xs shadow-2xl p-3 min-w-[280px] text-left">
                  <div class="font-bold text-sky-700 border-b border-sky-200 pb-1 mb-1">🤦‍♂️ ${item.teamName} D'Oh! Blunders (${doCount})</div>
                  ${tooltipList}
                </div>
              </div>`
          });
        } else if (item.dOhs === 0) {
          doBadge = pickMode({
            ftlm: ftlmZeroBadge,
            crt: `<span class="px-2 py-0.5 bg-black/60 text-emerald-600 font-bold border border-emerald-900/60 text-xs">0</span>`,
            pride: `<span class="px-2 py-0.5 bg-white/60 text-purple-700 font-bold border border-pink-200/60 text-xs">0</span>`
          });
        }

        const effVal = item.coachingEfficiency !== null && item.coachingEfficiency !== undefined ? `${Number(item.coachingEfficiency).toFixed(1)}%` : '-';
        const effCell = pickMode({
          ftlm: `<span class="font-bold font-mono text-ftlm-green">${effVal}</span>`,
          crt: `<span class="font-bold font-mono text-emerald-300">${effVal}</span>`,
          pride: `<span class="font-bold font-sans text-pink-700">${effVal}</span>`
        });

        const rawOptVal = item.optimalPointsFor !== undefined && item.optimalPointsFor !== null ? item.optimalPointsFor : item.optimalPF;
        const optPfVal = currentSeason === 'allTime'
          ? (item.optPfg !== undefined && item.optPfg !== null ? Number(item.optPfg).toFixed(1) : (rawOptVal ? (Number(rawOptVal) / (item.wins + item.losses)).toFixed(1) : '-'))
          : (rawOptVal !== undefined && rawOptVal !== null ? Number(rawOptVal).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '-');
        const optPfCell = pickMode({
          ftlm: `<span class="font-mono text-ftlm-brass font-bold">${optPfVal}</span>`,
          crt: `<span class="font-mono text-emerald-400 font-bold">${optPfVal}</span>`,
          pride: `<span class="text-pink-600 font-bold">${optPfVal}</span>`
        });

        const wlCell = currentSeason === 'allTime'
          ? pickMode({
              ftlm: `<span class="font-bold text-ftlm-ink font-mono">${item.wins}-${item.losses}</span> <span class="text-[10px] text-ftlm-muted font-normal">(${item.winPct}%)</span>`,
              crt: `<span class="font-black text-emerald-300">${item.wins}-${item.losses}</span> <span class="text-[10px] text-emerald-400 font-normal">(${item.winPct}%)</span>`,
              pride: `<span class="font-black text-pink-700">${item.wins}-${item.losses}</span> <span class="text-[10px] text-pink-600 font-normal">(${item.winPct}%)</span>`
            })
          : `${item.wins}-${item.losses}`;

        const ovrCell = currentSeason === 'allTime'
          ? pickMode({
              ftlm: `<span class="text-ftlm-green font-bold font-mono">${item.ovrRecord || '0-0'}</span> <span class="text-[10px] text-ftlm-muted font-normal">(${item.ovrWinPct || 0}%)</span>`,
              crt: `<span class="text-emerald-400 font-bold">${item.ovrRecord || '0-0'}</span> <span class="text-[10px] text-emerald-500 font-normal">(${item.ovrWinPct || 0}%)</span>`,
              pride: `<span class="text-pink-600 font-bold">${item.ovrRecord || '0-0'}</span> <span class="text-[10px] text-pink-600 font-normal">(${item.ovrWinPct || 0}%)</span>`
            })
          : (item.ovrRecord || '0-0');

        const isWLSort = isStandingsWLSort(standingsSortField);
        const rowNumber = isWLSort ? (item.rank || (idx + 1)) : (idx + 1);

        if (isFtlm) {
          tr.innerHTML = `
            <td class="p-2.5 text-center font-mono font-bold ${isWLSort ? 'text-ftlm-ink' : 'text-ftlm-muted'}">${rowNumber}</td>
            <td class="p-2.5">
              <span class="font-bold block text-ftlm-green hover:underline cursor-pointer" data-owner="${encodeURIComponent(item.ownerName)}" onclick="selectFranchiseByName(decodeURIComponent(this.getAttribute('data-owner')))"><span class="text-ftlm-brass font-mono font-bold mr-1 text-xs">#${item.rank || (idx + 1)}</span> ${item.teamName}</span>
              <span class="text-[11px] text-ftlm-muted">${item.ownerName}</span>
            </td>
            <td class="p-2.5 text-center font-mono text-ftlm-ink">${wlCell}</td>
            <td class="p-2.5 text-center">${formHtml}</td>
            <td class="p-2.5 text-center">${luckBadge}</td>
            <td class="p-2.5 text-center font-mono text-ftlm-ink">${ovrCell}</td>
            <td class="p-2.5 text-center">${wwBadge}</td>
            <td class="p-2.5 text-center">${lwBadge}</td>
            <td class="p-2.5 text-center">${hbBadge}</td>
            <td class="p-2.5 text-center">${tlBadge}</td>
            <td class="p-2.5 text-center">${doBadge}</td>
            <td class="p-2.5 text-center">${effCell}</td>
            <td class="p-2.5 text-center font-bold font-mono text-ftlm-ink">${currentSeason === 'allTime' ? (item.pfg !== undefined ? item.pfg.toFixed(1) : (item.pointsFor / (item.wins + item.losses)).toFixed(1)) : item.pointsFor.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
            <td class="p-2.5 text-center font-mono text-ftlm-muted">${currentSeason === 'allTime' ? (item.pag !== undefined ? item.pag.toFixed(1) : (item.pointsAgainst / (item.wins + item.losses)).toFixed(1)) : item.pointsAgainst.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
          `;
        } else if (isCrt) {
          tr.innerHTML = `
            <td class="p-2.5 text-center font-bold ${isWLSort ? 'text-emerald-300' : 'text-emerald-500/80'}">${rowNumber}</td>
            <td class="p-2.5">
              <span class="font-bold block text-emerald-300 hover:underline cursor-pointer" data-owner="${encodeURIComponent(item.ownerName)}" onclick="selectFranchiseByName(decodeURIComponent(this.getAttribute('data-owner')))"><span class="text-amber-400 font-bold mr-1 text-xs">#${item.rank || (idx + 1)}</span> ${item.teamName}</span>
              <span class="text-[11px] text-emerald-600">[${item.ownerName}]</span>
            </td>
            <td class="p-2.5 text-center">${wlCell}</td>
            <td class="p-2.5 text-center">${formHtml}</td>
            <td class="p-2.5 text-center">${luckBadge}</td>
            <td class="p-2.5 text-center">${ovrCell}</td>
            <td class="p-2.5 text-center">${wwBadge}</td>
            <td class="p-2.5 text-center">${lwBadge}</td>
            <td class="p-2.5 text-center">${hbBadge}</td>
            <td class="p-2.5 text-center">${tlBadge}</td>
            <td class="p-2.5 text-center">${doBadge}</td>
            <td class="p-2.5 text-center">${effCell}</td>
            <td class="p-2.5 text-center font-bold text-emerald-300">${currentSeason === 'allTime' ? (item.pfg !== undefined ? item.pfg.toFixed(1) : (item.pointsFor / (item.wins + item.losses)).toFixed(1)) : item.pointsFor.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
            <td class="p-2.5 text-center text-emerald-500">${currentSeason === 'allTime' ? (item.pag !== undefined ? item.pag.toFixed(1) : (item.pointsAgainst / (item.wins + item.losses)).toFixed(1)) : item.pointsAgainst.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
          `;
        } else {
          tr.innerHTML = `
            <td class="p-2.5 text-center font-bold ${isWLSort ? 'text-pink-700' : 'text-purple-600/80'}">${rowNumber}</td>
            <td class="p-2.5">
              <span class="font-bold block text-pink-700 hover:underline cursor-pointer" data-owner="${encodeURIComponent(item.ownerName)}" onclick="selectFranchiseByName(decodeURIComponent(this.getAttribute('data-owner')))"><span class="text-amber-400 font-bold mr-1 text-xs">#${item.rank || (idx + 1)}</span> ${item.teamName}</span>
              <span class="text-[11px] text-purple-700">[${item.ownerName}]</span>
            </td>
            <td class="p-2.5 text-center">${wlCell}</td>
            <td class="p-2.5 text-center">${formHtml}</td>
            <td class="p-2.5 text-center">${luckBadge}</td>
            <td class="p-2.5 text-center">${ovrCell}</td>
            <td class="p-2.5 text-center">${wwBadge}</td>
            <td class="p-2.5 text-center">${lwBadge}</td>
            <td class="p-2.5 text-center">${hbBadge}</td>
            <td class="p-2.5 text-center">${tlBadge}</td>
            <td class="p-2.5 text-center">${doBadge}</td>
            <td class="p-2.5 text-center">${effCell}</td>
            <td class="p-2.5 text-center font-bold text-pink-700">${currentSeason === 'allTime' ? (item.pfg !== undefined ? item.pfg.toFixed(1) : (item.pointsFor / (item.wins + item.losses)).toFixed(1)) : item.pointsFor.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
            <td class="p-2.5 text-center text-pink-600">${currentSeason === 'allTime' ? (item.pag !== undefined ? item.pag.toFixed(1) : (item.pointsAgainst / (item.wins + item.losses)).toFixed(1)) : item.pointsAgainst.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
          `;
        }
        tbody.appendChild(tr);
      });
    }

    function renderPlayoffBracketView(container) {
      const sData = window.LEAGUE_DATA.seasonData[currentSeason];
      const pMatchups = sData ? (sData.playoffMatchups || []) : [];
      const champ = (window.LEAGUE_DATA.championships || []).find(c => c.seasonYear === currentSeason);
      const standings = sData ? (sData.standings || []) : [];
      container.innerHTML = buildPlayoffBracketHtml({
        season: currentSeason,
        playoffMatchups: pMatchups,
        championship: champ,
        standings: standings,
        theme: theme
      });
    }

    function sortWeeklyBadges(field) {
      if (window.weeklyBadgesSortField === field) {
        window.weeklyBadgesSortAsc = !window.weeklyBadgesSortAsc;
      } else {
        window.weeklyBadgesSortField = field;
        window.weeklyBadgesSortAsc = false;
        if (field === 'rank' || field === 'teamName' || field === 'ownerName') window.weeklyBadgesSortAsc = true;
      }
      renderStatRecords();
    }

    function getStatCardTop5(metricKey, season) {
      return sharedGetStatCardTop5(window.LEAGUE_DATA, metricKey, season);
    }

    function buildStatCardTop5Popover(cardTitle, metricKey, season, rowPopDir = '') {
      return sharedBuildStatCardTop5Popover({
        cardTitle,
        metricKey,
        season,
        rowPopDir,
        leagueData: window.LEAGUE_DATA,
        theme: theme
      });
    }

    function renderStatRecords() {
      const container = document.getElementById('stat-cards-grid');
      const label = document.getElementById('records-season-label');
      const badgesTbody = document.getElementById('weekly-badges-table-body');
      if (badgesTbody) badgesTbody.innerHTML = '';

      if (label) {
        if (currentSeason === 'allTime') {
          label.innerText = isFtlm
            ? (isModernEraFilter ? 'Modern Era Records (2022+)' : 'All-Time Records')
            : (isModernEraFilter ? 'MODERN_ERA_RECORDS (2022+)' : 'ALL_TIME_RECORDS');
        } else if (currentSeason === 'playoffs') {
          label.innerText = isFtlm
            ? (isModernEraFilter ? 'Modern Playoff Records' : 'All-Time Playoff Records')
            : (isModernEraFilter ? 'MODERN_PLAYOFF_RECORDS' : 'ALL_TIME_PLAYOFF_RECORDS');
        } else {
          label.innerText = isFtlm ? `${currentSeason} Season` : `${currentSeason}_SEASON`;
        }
      }

      if (!container) return;

      container.innerHTML = buildRecordsShowcaseHtml({
        leagueData: window.LEAGUE_DATA,
        season: currentSeason,
        selectedCategory: currentRecordCategory,
        isModernEra: isModernEraFilter,
        theme: theme
      });
    }

    function selectRecordCategory(catKey) {
      currentRecordCategory = catKey;
      renderStatRecords();
    }
    window.selectRecordCategory = selectRecordCategory;

        function getGlobalAllTimeStatRecords() {
      return sharedGetGlobalAllTimeStatRecords(window.LEAGUE_DATA);
    }

    function roundVal(v) { return Math.round(v * 100) / 100; }


    // TAB 2: STATS LEADERBOARDS
    let currentStatFilter = 'singleGameHigh';

    function initStatsYearSelects() {
      const fromSel = document.getElementById('stats-from-year');
      const toSel = document.getElementById('stats-to-year');
      fromSel.innerHTML = ''; toSel.innerHTML = '';

      const yrs = [...window.LEAGUE_DATA.seasons].sort((a, b) => a - b);
      yrs.forEach(y => {
        fromSel.innerHTML += `<option value="${y}">${y}</option>`;
        toSel.innerHTML += `<option value="${y}" ${y === 2025 ? 'selected' : ''}>${y}</option>`;
      });
    }

    function onStatsSeasonChange() {
      const val = document.getElementById('stats-season-select').value;
      const customDiv = document.getElementById('stats-custom-range');
      if (val === 'custom') {
        customDiv.classList.remove('hidden');
        customDiv.classList.add('flex');
      } else {
        customDiv.classList.remove('flex');
        customDiv.classList.add('hidden');
      }
      renderStatsTable();
    }

    function filterStats(type) {
      currentStatFilter = type;
      document.querySelectorAll('.stat-filter-btn').forEach(btn => {
        if (isFtlm) {
          btn.className = 'stat-filter-btn px-3 py-1.5 text-xs font-mono font-bold uppercase tracking-wider border rounded-sm transition-colors bg-ftlm-cotton text-ftlm-ink border-ftlm-rule hover:border-ftlm-green hover:text-ftlm-green';
        } else if (isCrt) {
          btn.classList.remove('bg-emerald-900', 'text-emerald-300', 'border-emerald-500');
          btn.classList.add('text-emerald-500', 'border-emerald-800');
        } else {
          btn.classList.remove('bg-pink-100/90', 'text-pink-700', 'border-pink-400');
          btn.classList.add('text-pink-600', 'border-pink-200');
        }
      });
      const active = document.getElementById(`stat-filter-${type}`);
      if (active) {
        if (isFtlm) {
          active.className = 'stat-filter-btn px-3 py-1.5 text-xs font-mono font-bold uppercase tracking-wider border rounded-sm transition-colors bg-ftlm-green text-ftlm-cotton border-ftlm-green shadow-sm';
        } else if (isCrt) {
          active.classList.add('bg-emerald-900', 'text-emerald-300', 'border-emerald-500');
          active.classList.remove('text-emerald-500', 'border-emerald-800');
        } else {
          active.classList.add('bg-pink-100/90', 'text-pink-700', 'border-pink-400');
          active.classList.remove('text-pink-600', 'border-pink-200');
        }
      }
      renderStatsTable();
    }

    function getSelectedStatsYearRange() {
      const allSeasons = window.LEAGUE_DATA && window.LEAGUE_DATA.seasons && window.LEAGUE_DATA.seasons.length > 0
        ? window.LEAGUE_DATA.seasons
        : [2018, 2025];
      const defaultMin = Math.min(...allSeasons);
      const defaultMax = Math.max(...allSeasons);
      const val = document.getElementById('stats-season-select').value;
      if (val === 'allTime') {
        return { minYear: defaultMin, maxYear: defaultMax };
      } else if (val === 'custom') {
        const fromY = parseInt(document.getElementById('stats-from-year').value) || defaultMin;
        const toY = parseInt(document.getElementById('stats-to-year').value) || defaultMax;
        return { minYear: Math.min(fromY, toY), maxYear: Math.max(fromY, toY) };
      } else {
        const yr = intVal(val);
        return { minYear: yr, maxYear: yr };
      }
    }

    function intVal(v) { return parseInt(v) || 2025; }

    function renderStatsTable() {
      const container = document.getElementById('stats-leaderboard-container');
      const stageSelect = document.getElementById('stats-stage-select');
      const currentStatsStage = stageSelect ? stageSelect.value : 'combined';

      const { minYear, maxYear } = getSelectedStatsYearRange();
      const isExact2023 = (minYear === 2023 && maxYear === 2023);

      const filteredMatchups = window.LEAGUE_DATA.allMatchups.filter(m => {
        if (m.seasonYear < minYear || m.seasonYear > maxYear) return false;
        if (!isExact2023 && (isOneYearManager(m.homeOwner) || isOneYearManager(m.awayOwner))) return false;

        const isPlayoff = m.isPlayoff !== undefined ? m.isPlayoff : false;

        if (currentStatsStage === 'regular' && isPlayoff) return false;
        if (currentStatsStage === 'playoffs' && !isPlayoff) return false;

        return true;
      });

      if (currentStatFilter === 'margins') {
        let marginGames = [];
        filteredMatchups.forEach(m => {
          if (m.homeScore !== m.awayScore) {
            const w = m.homeScore > m.awayScore ? { t: m.homeTeam, o: m.homeOwner, s: m.homeScore } : { t: m.awayTeam, o: m.awayOwner, s: m.awayScore };
            const l = m.homeScore > m.awayScore ? { t: m.awayTeam, o: m.awayOwner, s: m.awayScore } : { t: m.homeTeam, o: m.homeOwner, s: m.homeScore };
            const margin = Math.abs(m.homeScore - m.awayScore);
            marginGames.push({ winner: w, loser: l, margin: margin, yr: m.seasonYear, wk: m.weekNumber, isPlayoff: m.isPlayoff || false });
          }
        });

        const blowouts = [...marginGames].sort((a, b) => b.margin - a.margin).slice(0, 5);
        const nailbiters = [...marginGames].sort((a, b) => a.margin - b.margin).slice(0, 5);

        let blowoutsRows = blowouts.map((g, idx) => {
          const gameBadge = g.isPlayoff
            ? (isFtlm
                ? `<span class="px-1.5 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-bold border border-ftlm-brass rounded-sm text-[10px] font-mono">${g.yr} Playoffs W${g.wk}</span>`
                : `<span class="px-1.5 py-0.5 bg-amber-950 text-amber-400 font-bold border border-amber-700 text-[10px]">${g.yr} Playoffs W${g.wk}</span>`)
            : `${g.yr} W${g.wk}`;

          return pickMode({
            ftlm: `
            <tr class="border-b border-ftlm-rule hover:bg-ftlm-sheet/70">
              <td class="p-2 text-center font-bold font-mono text-ftlm-green">#${idx + 1}</td>
              <td class="p-2 font-bold text-ftlm-ink">${g.winner.t} <span class="text-[10px] text-ftlm-muted font-normal">[${g.winner.o}]</span></td>
              <td class="p-2 text-ftlm-muted">${g.loser.t} <span class="text-[10px] text-ftlm-muted font-normal">[${g.loser.o}]</span></td>
              <td class="p-2 text-center font-bold font-mono text-ftlm-green">+${g.margin.toFixed(2)}</td>
              <td class="p-2 text-center font-mono text-ftlm-ink">${g.winner.s.toFixed(2)} - ${g.loser.s.toFixed(2)}</td>
              <td class="p-2 text-center font-mono text-ftlm-muted">${gameBadge}</td>
            </tr>
          `,
            crt: `
            <tr class="border-b border-emerald-950 hover:bg-emerald-950/30">
              <td class="p-2 text-center font-bold text-emerald-400">#${idx + 1}</td>
              <td class="p-2 font-bold text-emerald-300">${g.winner.t} <span class="text-[10px] text-emerald-600">[${g.winner.o}]</span></td>
              <td class="p-2 text-emerald-600">${g.loser.t} <span class="text-[10px] text-emerald-700">[${g.loser.o}]</span></td>
              <td class="p-2 text-center font-black text-emerald-300">+${g.margin.toFixed(2)}</td>
              <td class="p-2 text-center font-mono text-emerald-500">${g.winner.s.toFixed(2)} - ${g.loser.s.toFixed(2)}</td>
              <td class="p-2 text-center text-emerald-600">${gameBadge}</td>
            </tr>
          `,
            pride: `
            <tr class="border-b border-pink-100 hover:bg-pink-50/90">
              <td class="p-2 text-center font-bold text-pink-600">#${idx + 1}</td>
              <td class="p-2 font-bold text-pink-700">${g.winner.t} <span class="text-[10px] text-purple-700">[${g.winner.o}]</span></td>
              <td class="p-2 text-purple-700">${g.loser.t} <span class="text-[10px] text-purple-800/60">[${g.loser.o}]</span></td>
              <td class="p-2 text-center font-black text-pink-700">+${g.margin.toFixed(2)}</td>
              <td class="p-2 text-center font-sans text-pink-600">${g.winner.s.toFixed(2)} - ${g.loser.s.toFixed(2)}</td>
              <td class="p-2 text-center text-purple-700">${gameBadge}</td>
            </tr>
          `
          });
        }).join('');

        let nailbitersRows = nailbiters.map((g, idx) => {
          const gameBadge = g.isPlayoff
            ? (isFtlm
                ? `<span class="px-1.5 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-bold border border-ftlm-brass rounded-sm text-[10px] font-mono">${g.yr} Playoffs W${g.wk}</span>`
                : `<span class="px-1.5 py-0.5 bg-amber-950 text-amber-400 font-bold border border-amber-700 text-[10px]">${g.yr} Playoffs W${g.wk}</span>`)
            : `${g.yr} W${g.wk}`;

          return pickMode({
            ftlm: `
            <tr class="border-b border-ftlm-rule hover:bg-ftlm-sheet/70">
              <td class="p-2 text-center font-bold font-mono text-ftlm-brass">#${idx + 1}</td>
              <td class="p-2 font-bold text-ftlm-ink">${g.winner.t} <span class="text-[10px] text-ftlm-muted font-normal">[${g.winner.o}]</span></td>
              <td class="p-2 text-ftlm-muted">${g.loser.t} <span class="text-[10px] text-ftlm-muted font-normal">[${g.loser.o}]</span></td>
              <td class="p-2 text-center font-bold font-mono text-ftlm-crimson">+${g.margin.toFixed(2)}</td>
              <td class="p-2 text-center font-mono text-ftlm-ink">${g.winner.s.toFixed(2)} - ${g.loser.s.toFixed(2)}</td>
              <td class="p-2 text-center font-mono text-ftlm-muted">${gameBadge}</td>
            </tr>
          `,
            crt: `
            <tr class="border-b border-emerald-950 hover:bg-emerald-950/30">
              <td class="p-2 text-center font-bold text-amber-400">#${idx + 1}</td>
              <td class="p-2 font-bold text-amber-300">${g.winner.t} <span class="text-[10px] text-emerald-600">[${g.winner.o}]</span></td>
              <td class="p-2 text-emerald-600">${g.loser.t} <span class="text-[10px] text-emerald-700">[${g.loser.o}]</span></td>
              <td class="p-2 text-center font-black text-amber-300">+${g.margin.toFixed(2)}</td>
              <td class="p-2 text-center font-mono text-emerald-500">${g.winner.s.toFixed(2)} - ${g.loser.s.toFixed(2)}</td>
              <td class="p-2 text-center text-emerald-600">${gameBadge}</td>
            </tr>
          `,
            pride: `
            <tr class="border-b border-pink-100 hover:bg-pink-50/90">
              <td class="p-2 text-center font-bold text-amber-400">#${idx + 1}</td>
              <td class="p-2 font-bold text-amber-800">${g.winner.t} <span class="text-[10px] text-purple-700">[${g.winner.o}]</span></td>
              <td class="p-2 text-purple-700">${g.loser.t} <span class="text-[10px] text-purple-800/60">[${g.loser.o}]</span></td>
              <td class="p-2 text-center font-black text-amber-800">+${g.margin.toFixed(2)}</td>
              <td class="p-2 text-center font-sans text-pink-600">${g.winner.s.toFixed(2)} - ${g.loser.s.toFixed(2)}</td>
              <td class="p-2 text-center text-purple-700">${gameBadge}</td>
            </tr>
          `
          });
        }).join('');

        if (isFtlm) {
          container.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div class="bg-ftlm-cotton border border-ftlm-rule rounded-sm shadow-sm overflow-visible">
                <div class="bg-ftlm-sheet border-b-2 border-ftlm-green p-3 font-editorial font-bold text-sm text-ftlm-ink flex justify-between items-center">
                  <span>Top 5 Biggest Blowouts</span>
                  <span class="font-mono text-xs font-semibold text-ftlm-brass">${minYear === maxYear ? minYear : minYear + '-' + maxYear}</span>
                </div>
                <div class="table-scroll-container">
                  <table class="w-full min-w-[680px] text-xs text-left border-collapse font-mono">
                    <thead class="bg-ftlm-sheet text-ftlm-ink font-bold border-b border-ftlm-rule text-[11px] uppercase tracking-wider">
                      <tr>
                        <th class="p-2 text-center">Rank</th>
                        <th class="p-2">Winner</th>
                        <th class="p-2">Loser</th>
                        <th class="p-2 text-center">Margin</th>
                        <th class="p-2 text-center">Score</th>
                        <th class="p-2 text-center">Game</th>
                      </tr>
                    </thead>
                    <tbody>${blowoutsRows}</tbody>
                  </table>
                </div>
              </div>

              <div class="bg-ftlm-cotton border border-ftlm-rule rounded-sm shadow-sm overflow-visible">
                <div class="bg-ftlm-sheet border-b-2 border-ftlm-green p-3 font-editorial font-bold text-sm text-ftlm-ink flex justify-between items-center">
                  <span>Top 5 Closest Nailbiters</span>
                  <span class="font-mono text-xs font-semibold text-ftlm-brass">${minYear === maxYear ? minYear : minYear + '-' + maxYear}</span>
                </div>
                <div class="table-scroll-container">
                  <table class="w-full min-w-[680px] text-xs text-left border-collapse font-mono">
                    <thead class="bg-ftlm-sheet text-ftlm-ink font-bold border-b border-ftlm-rule text-[11px] uppercase tracking-wider">
                      <tr>
                        <th class="p-2 text-center">Rank</th>
                        <th class="p-2">Winner</th>
                        <th class="p-2">Loser</th>
                        <th class="p-2 text-center">Margin</th>
                        <th class="p-2 text-center">Score</th>
                        <th class="p-2 text-center">Game</th>
                      </tr>
                    </thead>
                    <tbody>${nailbitersRows}</tbody>
                  </table>
                </div>
              </div>
            </div>
          `;
        } else if (isCrt) {
          container.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div class="crt-box rounded overflow-visible">
                <div class="crt-box-header p-2.5 font-bold text-xs flex justify-between">
                  <span>💥 TOP 5 BIGGEST BLOWOUTS</span>
                  <span class="font-normal text-emerald-400">${minYear === maxYear ? minYear : minYear + '-' + maxYear}</span>
                </div>
                <div class="table-scroll-container">
                  <table class="w-full min-w-[680px] text-xs text-left border-collapse font-mono">
                    <thead class="bg-[#052611] text-emerald-300 font-bold border-b border-emerald-600 text-xs">
                      <tr>
                        <th class="p-2 text-center">Rank</th>
                        <th class="p-2">Winner</th>
                        <th class="p-2">Loser</th>
                        <th class="p-2 text-center">Margin</th>
                        <th class="p-2 text-center">Score</th>
                        <th class="p-2 text-center">Game</th>
                      </tr>
                    </thead>
                    <tbody>${blowoutsRows}</tbody>
                  </table>
                </div>
              </div>

              <div class="crt-box rounded overflow-visible">
                <div class="crt-box-header p-2.5 font-bold text-xs flex justify-between">
                  <span>🔍 TOP 5 CLOSEST NAILBITERS</span>
                  <span class="font-normal text-emerald-400">${minYear === maxYear ? minYear : minYear + '-' + maxYear}</span>
                </div>
                <div class="table-scroll-container">
                  <table class="w-full min-w-[680px] text-xs text-left border-collapse font-mono">
                    <thead class="bg-[#052611] text-emerald-300 font-bold border-b border-emerald-600 text-xs">
                      <tr>
                        <th class="p-2 text-center">Rank</th>
                        <th class="p-2">Winner</th>
                        <th class="p-2">Loser</th>
                        <th class="p-2 text-center">Margin</th>
                        <th class="p-2 text-center">Score</th>
                        <th class="p-2 text-center">Game</th>
                      </tr>
                    </thead>
                    <tbody>${nailbitersRows}</tbody>
                  </table>
                </div>
              </div>
            </div>
          `;
        } else {
          container.innerHTML = `
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div class="crt-box rounded overflow-visible">
                <div class="crt-box-header p-2.5 font-bold text-xs flex justify-between">
                  <span>💥 TOP 5 BIGGEST BLOWOUTS</span>
                  <span class="font-normal text-pink-600">${minYear === maxYear ? minYear : minYear + '-' + maxYear}</span>
                </div>
                <div class="table-scroll-container">
                  <table class="w-full min-w-[680px] text-xs text-left border-collapse font-sans">
                    <thead class="bg-pink-50/90 text-pink-600 font-bold border-b border-pink-200">
                      <tr>
                        <th class="p-2 text-center">Rank</th>
                        <th class="p-2">Winner</th>
                        <th class="p-2">Loser</th>
                        <th class="p-2 text-center">Margin</th>
                        <th class="p-2 text-center">Score</th>
                        <th class="p-2 text-center">Game</th>
                      </tr>
                    </thead>
                    <tbody>${blowoutsRows}</tbody>
                  </table>
                </div>
              </div>

              <div class="crt-box rounded overflow-visible">
                <div class="crt-box-header p-2.5 font-bold text-xs flex justify-between">
                  <span>🔍 TOP 5 CLOSEST NAILBITERS</span>
                  <span class="font-normal text-pink-600">${minYear === maxYear ? minYear : minYear + '-' + maxYear}</span>
                </div>
                <div class="table-scroll-container">
                  <table class="w-full min-w-[680px] text-xs text-left border-collapse font-sans">
                    <thead class="bg-pink-50/90 text-pink-600 font-bold border-b border-pink-200">
                      <tr>
                        <th class="p-2 text-center">Rank</th>
                        <th class="p-2">Winner</th>
                        <th class="p-2">Loser</th>
                        <th class="p-2 text-center">Margin</th>
                        <th class="p-2 text-center">Score</th>
                        <th class="p-2 text-center">Game</th>
                      </tr>
                    </thead>
                    <tbody>${nailbitersRows}</tbody>
                  </table>
                </div>
              </div>
            </div>
          `;
        }
        return;
      }

      if (isFtlm) {
        container.innerHTML = `
          <div class="bg-ftlm-cotton border border-ftlm-rule rounded-sm shadow-sm overflow-visible">
            <div class="table-scroll-container">
              <table class="w-full min-w-[680px] text-xs text-left border-collapse font-mono">
                <thead class="bg-ftlm-sheet text-ftlm-ink font-bold border-b-2 border-ftlm-green uppercase tracking-wider text-[11px]">
                  <tr id="stats-table-header"></tr>
                </thead>
                <tbody id="stats-table-body"></tbody>
              </table>
            </div>
          </div>
        `;
      } else if (isCrt) {
        container.innerHTML = `
          <div class="crt-box rounded overflow-visible">
            <div class="table-scroll-container">
              <table class="w-full min-w-[680px] text-xs text-left border-collapse font-mono">
                <thead class="crt-box-header font-bold border-b border-emerald-600">
                  <tr id="stats-table-header"></tr>
                </thead>
                <tbody id="stats-table-body"></tbody>
              </table>
            </div>
          </div>
        `;
      } else {
        container.innerHTML = `
          <div class="crt-box rounded overflow-visible">
            <div class="table-scroll-container">
              <table class="w-full min-w-[680px] text-xs text-left border-collapse font-sans">
                <thead class="crt-box-header font-bold border-b border-pink-300">
                  <tr id="stats-table-header"></tr>
                </thead>
                <tbody id="stats-table-body"></tbody>
              </table>
            </div>
          </div>
        `;
      }

      const header = document.getElementById('stats-table-header');
      const tbody = document.getElementById('stats-table-body');

      if (currentStatFilter === 'singleGameHigh' || currentStatFilter === 'singleGameLow') {
        header.innerHTML = `
          <th class="p-2.5 text-center">Rank</th>
          <th class="p-2.5">Team &amp; Owner</th>
          <th class="p-2.5 text-center">Score</th>
          <th class="p-2.5 text-center">Season</th>
          <th class="p-2.5 text-center">Stage &amp; Week</th>
          <th class="p-2.5">Opponent</th>
        `;

        let games = [];
        filteredMatchups.forEach(m => {
          if (isExact2023 || !isOneYearManager(m.homeOwner)) games.push({ score: m.homeScore, owner: m.homeOwner, team: m.homeTeam, yr: m.seasonYear, wk: m.weekNumber, opp: m.awayOwner, isPlayoff: m.isPlayoff || false });
          if (isExact2023 || !isOneYearManager(m.awayOwner)) games.push({ score: m.awayScore, owner: m.awayOwner, team: m.awayTeam, yr: m.seasonYear, wk: m.weekNumber, opp: m.homeOwner, isPlayoff: m.isPlayoff || false });
        });

        games.sort((a, b) => currentStatFilter === 'singleGameHigh' ? b.score - a.score : a.score - b.score);
        games.slice(0, 15).forEach((g, idx) => {
          const tr = document.createElement('tr');
          if (isFtlm) {
            tr.className = 'border-b border-ftlm-rule hover:bg-ftlm-sheet/70';
            const stageBadge = g.isPlayoff
              ? `<span class="px-1.5 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-bold border border-ftlm-brass rounded-sm text-[10px] font-mono">Playoffs W${g.wk}</span>`
              : `<span class="text-ftlm-muted text-xs font-mono">Week ${g.wk}</span>`;
            const scoreTone = currentStatFilter === 'singleGameHigh' ? 'text-ftlm-green' : 'text-ftlm-crimson';

            tr.innerHTML = `
              <td class="p-2.5 text-center font-bold font-mono text-ftlm-muted">${idx + 1}</td>
              <td class="p-2.5 font-bold text-ftlm-ink">
                ${g.team} <span class="text-[10px] text-ftlm-muted font-normal">[${g.owner}]</span>
              </td>
              <td class="p-2.5 text-center font-bold font-mono text-sm ${scoreTone}">${g.score.toFixed(2)}</td>
              <td class="p-2.5 text-center font-mono text-ftlm-ink">${g.yr}</td>
              <td class="p-2.5 text-center">${stageBadge}</td>
              <td class="p-2.5 text-ftlm-muted">vs ${g.opp}</td>
            `;
          } else if (isCrt) {
            tr.className = 'border-b border-emerald-950 hover:bg-emerald-950/20';
            const stageBadge = g.isPlayoff
              ? `<span class="px-1.5 py-0.5 bg-amber-950 text-amber-400 font-bold border border-amber-700 text-[10px]">Playoffs W${g.wk}</span>`
              : `<span class="text-emerald-500 text-xs">Week ${g.wk}</span>`;

            tr.innerHTML = `
              <td class="p-2.5 text-center font-bold text-emerald-400">${idx + 1}</td>
              <td class="p-2.5 font-bold text-emerald-300">
                ${g.team} <span class="text-[10px] text-emerald-600 font-normal">[${g.owner}]</span>
              </td>
              <td class="p-2.5 text-center font-black text-sm text-emerald-300 crt-glow">${g.score.toFixed(2)}</td>
              <td class="p-2.5 text-center text-emerald-500">${g.yr}</td>
              <td class="p-2.5 text-center">${stageBadge}</td>
              <td class="p-2.5 text-emerald-600">vs ${g.opp}</td>
            `;
          } else {
            tr.className = 'border-b border-pink-100 hover:bg-pink-50/90';
            const stageBadge = g.isPlayoff
              ? `<span class="px-1.5 py-0.5 bg-amber-100 text-amber-800 font-bold border border-amber-300 text-[10px]">Playoffs W${g.wk}</span>`
              : `<span class="text-pink-600 text-xs">Week ${g.wk}</span>`;

            tr.innerHTML = `
              <td class="p-2.5 text-center font-bold text-pink-600">${idx + 1}</td>
              <td class="p-2.5 font-bold text-pink-700">
                ${g.team} <span class="text-[10px] text-purple-700 font-normal">[${g.owner}]</span>
              </td>
              <td class="p-2.5 text-center font-black text-sm text-pink-700 crt-glow-pink-pink">${g.score.toFixed(2)}</td>
              <td class="p-2.5 text-center text-pink-600">${g.yr}</td>
              <td class="p-2.5 text-center">${stageBadge}</td>
              <td class="p-2.5 text-purple-700">vs ${g.opp}</td>
            `;
          }
          tbody.appendChild(tr);
        });

      } else if (currentStatFilter === 'seasonHigh') {
        header.innerHTML = `
          <th class="p-2.5 text-center">Rank</th>
          <th class="p-2.5">Team &amp; Owner</th>
          <th class="p-2.5 text-center">Points For</th>
          <th class="p-2.5 text-center">Season</th>
          <th class="p-2.5 text-center">Games</th>
        `;

        if (currentStatsStage === 'combined') {
          // If combined (default), use regular season standings pointsFor
          let list = [];
          window.LEAGUE_DATA.seasons.forEach(yr => {
            if (yr >= minYear && yr <= maxYear) {
              const sData = window.LEAGUE_DATA.seasonData[yr];
              if (sData) {
                sData.standings.forEach(st => {
                  if (isExact2023 || !isOneYearManager(st.ownerName)) {
                    list.push({ owner: st.ownerName, team: st.teamName, pf: st.pointsFor, yr: yr, games: 14 });
                  }
                });
              }
            }
          });

          list.sort((a, b) => b.pf - a.pf);
          list.slice(0, 15).forEach((g, idx) => {
            const tr = document.createElement('tr');
            if (isFtlm) {
              tr.className = 'border-b border-ftlm-rule hover:bg-ftlm-sheet/70';
              tr.innerHTML = `
                <td class="p-2.5 text-center font-bold font-mono text-ftlm-muted">${idx + 1}</td>
                <td class="p-2.5 font-bold text-ftlm-ink">
                  ${g.team} <span class="text-[10px] text-ftlm-muted font-normal">[${g.owner}]</span>
                </td>
                <td class="p-2.5 text-center font-bold font-mono text-sm text-ftlm-green">${g.pf.toFixed(1)}</td>
                <td class="p-2.5 text-center font-mono text-ftlm-ink">${g.yr}</td>
                <td class="p-2.5 text-center font-semibold text-ftlm-brass">Regular Season</td>
              `;
            } else if (isCrt) {
              tr.className = 'border-b border-emerald-950 hover:bg-emerald-950/20';
              tr.innerHTML = `
                <td class="p-2.5 text-center font-bold text-emerald-400">${idx + 1}</td>
                <td class="p-2.5 font-bold text-emerald-300">
                  ${g.team} <span class="text-[10px] text-emerald-600 font-normal">[${g.owner}]</span>
                </td>
                <td class="p-2.5 text-center font-black text-sm text-emerald-300 crt-glow">${g.pf.toFixed(1)}</td>
                <td class="p-2.5 text-center text-emerald-500">${g.yr}</td>
                <td class="p-2.5 text-center font-bold text-emerald-400">Regular Season</td>
              `;
            } else {
              tr.className = 'border-b border-pink-100 hover:bg-pink-50/90';
              tr.innerHTML = `
                <td class="p-2.5 text-center font-bold text-pink-600">${idx + 1}</td>
                <td class="p-2.5 font-bold text-pink-700">
                  ${g.team} <span class="text-[10px] text-purple-700 font-normal">[${g.owner}]</span>
                </td>
                <td class="p-2.5 text-center font-black text-sm text-pink-700 crt-glow-pink-pink">${g.pf.toFixed(1)}</td>
                <td class="p-2.5 text-center text-pink-600">${g.yr}</td>
                <td class="p-2.5 text-center font-bold text-pink-600">Regular Season</td>
              `;
            }
            tbody.appendChild(tr);
          });
        } else {
          // Sum points from filteredMatchups (respects stage filter: regular or playoffs)
          const seasonTotals = {};
          filteredMatchups.forEach(m => {
            [
              { o: m.homeOwner, t: m.homeTeam, s: m.homeScore, yr: m.seasonYear },
              { o: m.awayOwner, t: m.awayTeam, s: m.awayScore, yr: m.seasonYear }
            ].forEach(p => {
              const key = `${p.o}_${p.yr}`;
              if (!seasonTotals[key]) {
                seasonTotals[key] = { owner: p.o, team: p.t, pf: 0, yr: p.yr, games: 0 };
              }
              seasonTotals[key].pf += p.s;
              seasonTotals[key].games += 1;
            });
          });

          const list = Object.values(seasonTotals).sort((a, b) => b.pf - a.pf);
          list.slice(0, 15).forEach((g, idx) => {
            const tr = document.createElement('tr');
            if (isFtlm) {
              tr.className = 'border-b border-ftlm-rule hover:bg-ftlm-sheet/70';
              tr.innerHTML = `
                <td class="p-2.5 text-center font-bold font-mono text-ftlm-muted">${idx + 1}</td>
                <td class="p-2.5 font-bold text-ftlm-ink">
                  ${g.team} <span class="text-[10px] text-ftlm-muted font-normal">[${g.owner}]</span>
                </td>
                <td class="p-2.5 text-center font-bold font-mono text-sm text-ftlm-green">${g.pf.toFixed(1)}</td>
                <td class="p-2.5 text-center font-mono text-ftlm-ink">${g.yr}</td>
                <td class="p-2.5 text-center font-semibold text-ftlm-brass">${g.games} ${currentStatsStage === 'playoffs' ? 'Playoff' : 'Reg'} GP</td>
              `;
            } else if (isCrt) {
              tr.className = 'border-b border-emerald-950 hover:bg-emerald-950/20';
              tr.innerHTML = `
                <td class="p-2.5 text-center font-bold text-emerald-400">${idx + 1}</td>
                <td class="p-2.5 font-bold text-emerald-300">
                  ${g.team} <span class="text-[10px] text-emerald-600 font-normal">[${g.owner}]</span>
                </td>
                <td class="p-2.5 text-center font-black text-sm text-emerald-300 crt-glow">${g.pf.toFixed(1)}</td>
                <td class="p-2.5 text-center text-emerald-500">${g.yr}</td>
                <td class="p-2.5 text-center font-bold text-emerald-400">${g.games} ${currentStatsStage === 'playoffs' ? 'Playoff' : 'Reg'} GP</td>
              `;
            } else {
              tr.className = 'border-b border-pink-100 hover:bg-pink-50/90';
              tr.innerHTML = `
                <td class="p-2.5 text-center font-bold text-pink-600">${idx + 1}</td>
                <td class="p-2.5 font-bold text-pink-700">
                  ${g.team} <span class="text-[10px] text-purple-700 font-normal">[${g.owner}]</span>
                </td>
                <td class="p-2.5 text-center font-black text-sm text-pink-700 crt-glow-pink-pink">${g.pf.toFixed(1)}</td>
                <td class="p-2.5 text-center text-pink-600">${g.yr}</td>
                <td class="p-2.5 text-center font-bold text-pink-600">${g.games} ${currentStatsStage === 'playoffs' ? 'Playoff' : 'Reg'} GP</td>
              `;
            }
            tbody.appendChild(tr);
          });
        }
      }
    }


    // TAB 3: HEAD TO HEAD COMPARISON
    function getH2HBreakdown(o1, o2) {
      const h2h = window.LEAGUE_DATA.h2hData.find(item =>
        (item.owner1 === o1 && item.owner2 === o2) || (item.owner1 === o2 && item.owner2 === o1)
      );

      if (!h2h) return null;

      const isLadderGame = g => Boolean(
        g.stage === 'Consolation Round Robin' ||
        g.stage === 'Consolation Ladder' ||
        g.stage === 'Consolation Matchup' ||
        g.isConsolation ||
        g.rawTier === 'LOSERS_CONSOLATION_LADDER'
      );

      const games = [...h2h.games]
        .filter(g => !isLadderGame(g))
        .sort((a, b) => a.year !== b.year ? a.year - b.year : a.week - b.week);

      let regW1 = 0, regW2 = 0, regTies = 0;
      let playW1 = 0, playW2 = 0, playTies = 0;

      const regGames = [];
      const playGames = [];

      games.forEach(g => {
        const sData = window.LEAGUE_DATA.seasonData[g.year];
        const regWeeks = sData ? sData.settings.regularSeasonWeeks : 14;
        const isPlayoff = g.week > regWeeks;
        g.isPlayoff = isPlayoff;

        if (isPlayoff) {
          playGames.push(g);
          if (g.winner === o1) playW1++;
          else if (g.winner === o2) playW2++;
          else playTies++;
        } else {
          regGames.push(g);
          if (g.winner === o1) regW1++;
          else if (g.winner === o2) regW2++;
          else regTies++;
        }
      });

      function calcStreak(gList) {
        if (!gList || gList.length === 0) return 'None';
        let lastWinner = null;
        let streakGames = [];
        for (let i = gList.length - 1; i >= 0; i--) {
          const g = gList[i];
          if (g.winner === 'Tie') continue;
          if (lastWinner === null) {
            lastWinner = g.winner;
            streakGames.unshift(g);
          } else if (g.winner === lastWinner) {
            streakGames.unshift(g);
          } else {
            break;
          }
        }

        if (!lastWinner || streakGames.length === 0) return 'None';

        const gameTags = streakGames.map(g => {
          if (g.isPlayoff) {
            return formatPlayoffStageTag(g.stage, g.year || g.seasonYear);
          } else {
            return `Wk${g.week || g.weekNumber}'${String(g.year || g.seasonYear).slice(2)}`;
          }
        }).join(', ');

        return `${lastWinner} W${streakGames.length}; ${gameTags}`;
      }

      function calcMaxStreak(gList) {
        if (!gList || gList.length === 0) return { winner: '-', streak: 0, span: '' };
        let maxW = null, maxCount = 0, startG = null, endG = null;
        let curW = null, curCount = 0, curStart = null;
        gList.forEach(g => {
          if (g.winner === 'Tie') {
            curW = null; curCount = 0; curStart = null;
          } else if (g.winner === curW) {
            curCount++;
            if (curCount > maxCount) {
              maxCount = curCount; maxW = curW; startG = curStart; endG = g;
            }
          } else {
            curW = g.winner; curCount = 1; curStart = g;
            if (curCount > maxCount) {
              maxCount = curCount; maxW = curW; startG = curStart; endG = g;
            }
          }
        });
        if (!maxW || maxCount === 0) return { winner: '-', streak: 0, span: '' };
        return {
          winner: maxW,
          streak: maxCount,
          span: `${startG.year} W${startG.week} - ${endG.year} W${endG.week}`
        };
      }

      return {
        o1, o2,
        games,
        regW1, regW2, regTies,
        playW1, playW2, playTies,
        totW1: regW1 + playW1, totW2: regW2 + playW2, totTies: regTies + playTies,
        ovrStreak: calcStreak(games),
        regStreak: calcStreak(regGames),
        playStreak: calcStreak(playGames),
        maxStreak: calcMaxStreak(games)
      };
    }

        function initH2HSelects() {
      const o1 = document.getElementById('h2h-owner-1');
      const o2 = document.getElementById('h2h-owner-2');
      if (!o1 || !o2) return;
      o1.innerHTML = ''; o2.innerHTML = '';

      const owners = window.LEAGUE_DATA.allTimeStandings
        .map(s => s.ownerName)
        .filter(o => !isOneYearManager(o))
        .sort();

      const defaultO1 = owners.find(o => o.includes('Dylan')) || owners[0] || '';
      const defaultO2 = owners.find(o => o.includes('Phillip') || o.includes('Trace') || o.includes('Michael') || o.includes('Sean')) || owners[1] || '';

      owners.forEach(o => {
        o1.innerHTML += `<option value="${o}" ${o === defaultO1 ? 'selected' : ''}>${o}</option>`;
        o2.innerHTML += `<option value="${o}" ${o === defaultO2 ? 'selected' : ''}>${o}</option>`;
      });

      renderH2HComparison();
      renderH2HMatrix();
      renderH2HStreaks('all', 'active');
    }

    let currentStreakFilter = 'all';
    let currentStreakScope = 'active';

    function filterH2HStreaks(filterType = 'all') {
      currentStreakFilter = filterType;
      renderH2HStreaks(filterType, currentStreakScope);
    }

    function toggleStreakScope(scope = 'active') {
      currentStreakScope = scope;
      renderH2HStreaks(currentStreakFilter, scope);
    }

    function renderH2HStreaks(filterType = currentStreakFilter, scope = currentStreakScope) {
      const tbody = document.getElementById('h2h-streaks-table-body');
      if (!tbody) return;
      tbody.innerHTML = '';

      document.querySelectorAll('.streak-filter-btn').forEach(btn => {
        if (isFtlm) {
          btn.className = 'streak-filter-btn px-2.5 py-1 border border-ftlm-rule text-ftlm-ink hover:border-ftlm-green hover:text-ftlm-green bg-ftlm-cotton font-mono font-bold text-xs rounded-sm transition-colors';
        } else if (isCrt) {
          btn.className = 'streak-filter-btn px-2.5 py-1 border border-emerald-800 text-emerald-500 hover:bg-emerald-950 hover:text-emerald-300 text-xs';
        } else {
          btn.className = 'streak-filter-btn px-2.5 py-1 border border-pink-200 text-pink-600 hover:border-purple-200 bg-white font-bold text-xs';
        }
      });
      const activeBtn = document.getElementById(`streak-filter-${filterType}`);
      if (activeBtn) {
        if (isFtlm) {
          activeBtn.className = 'streak-filter-btn px-2.5 py-1 border border-ftlm-green bg-ftlm-green text-ftlm-cotton font-mono font-bold text-xs rounded-sm shadow-sm';
        } else if (isCrt) {
          activeBtn.className = 'streak-filter-btn px-2.5 py-1 border border-emerald-400 bg-emerald-900 text-emerald-300 font-bold text-xs';
        } else {
          activeBtn.className = 'streak-filter-btn px-2.5 py-1 border border-pink-400 bg-pink-100/90 text-pink-700 font-bold text-xs';
        }
      }

      document.querySelectorAll('.streak-scope-btn').forEach(btn => {
        if (isFtlm) {
          btn.className = 'streak-scope-btn px-2 py-0.5 border border-ftlm-rule text-ftlm-muted hover:border-ftlm-green hover:text-ftlm-green bg-ftlm-cotton font-mono font-bold text-[10px] rounded-sm';
        } else if (isCrt) {
          btn.className = 'streak-scope-btn px-2 py-0.5 border border-emerald-900 text-emerald-500 hover:border-emerald-700 bg-black font-bold text-[10px] rounded';
        } else {
          btn.className = 'streak-scope-btn px-2 py-0.5 border border-pink-200 text-pink-600 hover:border-purple-200 bg-white font-bold text-[10px] rounded-full';
        }
      });
      const activeScopeBtn = document.getElementById(`streak-scope-${scope}`);
      if (activeScopeBtn) {
        if (isFtlm) {
          activeScopeBtn.className = 'streak-scope-btn px-2 py-0.5 border border-ftlm-green bg-ftlm-green text-ftlm-cotton font-mono font-bold text-[10px] rounded-sm';
        } else if (isCrt) {
          activeScopeBtn.className = 'streak-scope-btn px-2 py-0.5 border border-emerald-400 bg-emerald-900 text-emerald-300 font-bold text-[10px] rounded';
        } else {
          activeScopeBtn.className = 'streak-scope-btn px-2 py-0.5 border border-pink-400 bg-pink-100/90 text-pink-700 font-bold text-[10px] rounded-full';
        }
      }

      let streaks = window.LEAGUE_DATA.h2hStreaks || [];

      if (filterType === 'active') {
        streaks = streaks.filter(s => s.active && s.type === 'overall');
      } else if (filterType === 'regular') {
        streaks = streaks.filter(s => s.type === 'regular');
      } else if (filterType === 'playoff') {
        streaks = streaks.filter(s => s.type === 'playoff');
      } else {
        streaks = streaks.filter(s => s.type === 'overall');
      }

      const seasonsList = window.LEAGUE_DATA.seasons || [];
      const latestYr = seasonsList[seasonsList.length - 1] || '2025';
      const activeSeasonStandings = (window.LEAGUE_DATA.seasonData[latestYr] && window.LEAGUE_DATA.seasonData[latestYr].standings)
        ? window.LEAGUE_DATA.seasonData[latestYr].standings.map(s => s.ownerName)
        : [];

      if (scope === 'active') {
        streaks = streaks.filter(s => activeSeasonStandings.includes(s.winner) && activeSeasonStandings.includes(s.loser));
      }

      if (streaks.length === 0) {
        tbody.innerHTML = pickMode({
          ftlm: `<tr><td colspan="6" class="p-4 text-center text-ftlm-muted italic font-broadsheet">No head-to-head streaks recorded for this filter.</td></tr>`,
          crt: `<tr><td colspan="6" class="p-4 text-center text-emerald-500 italic font-mono">No head-to-head streaks recorded for this filter.</td></tr>`,
          pride: `<tr><td colspan="6" class="p-4 text-center text-pink-600 italic font-sans">No head-to-head streaks recorded for this filter.</td></tr>`
        });
        return;
      }

      streaks.sort((a, b) => b.streak !== a.streak ? b.streak - a.streak : (b.active ? 1 : 0) - (a.active ? 1 : 0));

      const rows = [];
      let i = 0;
      let rankNumber = 1;
      let activeSurfaced = 0;

      while (i < streaks.length && rankNumber <= 20) {
        const curStreakVal = streaks[i].streak;
        let j = i;
        while (j < streaks.length && streaks[j].streak === curStreakVal) j++;
        const group = streaks.slice(i, j);
        const countWithVal = group.length;

        const activeInGroup = group.filter(s => s.active);
        const pastInGroup = group.filter(s => !s.active);

        const shouldExpandAll = rankNumber === 1 || countWithVal <= 2 || curStreakVal >= 6;

        if (shouldExpandAll) {
          for (let k = 0; k < group.length; k++) {
            const s = group[k];
            const displayRank = countWithVal > 1 ? `T-#${rankNumber}` : `#${rankNumber}`;
            rows.push({ type: 'single', rank: rankNumber, displayRank: displayRank, item: s });
            if (s.active) activeSurfaced++;
          }
        } else {
          const activeToSurface = [];
          const activeToKeepInTie = [];
          activeInGroup.forEach(s => {
            if (activeSurfaced < 10) {
              activeToSurface.push(s);
              activeSurfaced++;
            } else {
              activeToKeepInTie.push(s);
            }
          });

          activeToSurface.forEach(s => {
            rows.push({ type: 'single', rank: rankNumber, displayRank: `T-#${rankNumber}`, item: s });
          });

          const remainingTied = [...activeToKeepInTie, ...pastInGroup];
          if (remainingTied.length === 1) {
            rows.push({ type: 'single', rank: rankNumber, displayRank: `T-#${rankNumber}`, item: remainingTied[0] });
          } else if (remainingTied.length > 1) {
            rows.push({ type: 'tiedGroup', rank: rankNumber, streakVal: curStreakVal, count: remainingTied.length, items: remainingTied });
          }
        }

        rankNumber += countWithVal;
        i = j;
      }

      const finalRows = rows.filter(r => r.rank <= 20);

      finalRows.forEach((r, idx) => {
        const tr = document.createElement('tr');
        const rowPopDir = idx < Math.ceil(finalRows.length / 2) ? ' tooltip-content-bottom' : '';

        if (r.type === 'single') {
          const s = r.item;
          if (isFtlm) {
            tr.className = 'border-b border-ftlm-rule hover:bg-ftlm-sheet/70 transition-colors';

            const isTied1st = r.displayRank && r.displayRank.includes('T-') && r.rank === 1;
            const rankBadge = (r.rank === 1 || isTied1st)
              ? `<span class="text-ftlm-brass font-black font-mono text-sm">🥇 ${r.displayRank || "#1"}</span>`
              : (r.rank === 2
                ? `<span class="text-ftlm-ink font-bold font-mono text-xs">🥈 ${r.displayRank || "#2"}</span>`
                : (r.rank === 3
                  ? `<span class="text-ftlm-brass font-bold font-mono text-xs">🥉 ${r.displayRank || "#3"}</span>`
                  : `<span class="text-ftlm-muted font-bold font-mono text-xs">${r.displayRank || "#" + r.rank}</span>`));

            let gameScoreListHtml = '';
            if (s.games && s.games.length > 0) {
              gameScoreListHtml = s.games.map(g => {
                const yr = g.year || g.seasonYear;
                const wk = g.week || g.weekNumber;
                const stgTag = g.isPlayoff ? formatPlayoffStageTag(g.stage, yr) : `W${wk}`;
                const hIsW = g.homeScore >= g.awayScore;
                const wS = hIsW ? (g.homeScore || 0) : (g.awayScore || 0);
                const lS = hIsW ? (g.awayScore || 0) : (g.homeScore || 0);
                const clickAttr = yr ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${wk}, '${(s.winner || '').replace(/'/g, "\\'")}', '${(s.loser || '').replace(/'/g, "\\'")}')"` : '';
                return `<div class="py-1 border-b border-ftlm-rule flex items-center justify-between text-xs cursor-pointer hover:bg-ftlm-greenTint hover:text-ftlm-ink px-1 rounded-sm transition-colors group/row" ${clickAttr} title="Click to view matchup box score">
                  <span class="font-bold font-mono text-ftlm-green">${yr} ${stgTag}</span>
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono text-ftlm-ink font-bold">${wS.toFixed(2)} - ${lS.toFixed(2)}</span>
                    <span class="text-[9px] text-ftlm-green opacity-0 group-hover/row:opacity-100 transition-opacity font-mono font-bold">Box ➔</span>
                  </div>
                </div>`;
              }).join('');
            } else {
              gameScoreListHtml = `<div class="text-xs text-ftlm-muted italic font-broadsheet">Game-by-game scores recorded in database.</div>`;
            }

            const streakBadge = `
              <div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 border border-ftlm-green bg-ftlm-greenTint text-ftlm-green font-bold font-mono text-xs rounded-sm hover:bg-ftlm-green hover:text-ftlm-cotton transition-colors">${s.streak} WINS</span>
                <div class="tooltip-content${rowPopDir} p-3 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left min-w-[260px] z-50">
                  <div class="font-bold text-ftlm-green border-b border-ftlm-rule pb-1 mb-1.5 flex items-center justify-between">
                    <span>${s.winner}'s ${s.streak}-Game Streak</span>
                    <span class="text-[10px] text-ftlm-muted">vs ${s.loser}</span>
                  </div>
                  ${gameScoreListHtml}
                  <div class="text-[10px] text-ftlm-brass font-bold pt-1.5 mt-1 border-t border-ftlm-rule text-center">
                    Click any score to jump to matchup box score
                  </div>
                </div>
              </div>
            `;

            const statusBadge = s.active
              ? `<span class="px-2 py-0.5 bg-ftlm-greenTint text-ftlm-green border border-ftlm-green rounded-sm font-mono font-bold text-[10px]">ACTIVE STREAK</span>`
              : `<span class="text-ftlm-muted text-[10px] font-mono">Ended in ${s.endYear} W${s.endWeek}</span>`;

            const spanStr = `${s.startYear} W${s.startWeek} ➔ ${s.endYear} W${s.endWeek}`;

            tr.innerHTML = `
              <td class="p-2.5 text-center">${rankBadge}</td>
              <td class="p-2.5 font-bold text-ftlm-green cursor-pointer hover:underline" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">${s.winner}</td>
              <td class="p-2.5 font-semibold text-ftlm-ink cursor-pointer hover:underline" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">${s.loser}</td>
              <td class="p-2.5 text-center">${streakBadge}</td>
              <td class="p-2.5 text-center font-mono text-ftlm-muted">${spanStr}</td>
              <td class="p-2.5 text-center">${statusBadge}</td>
            `;
          } else if (isCrt) {
            tr.className = 'border-b border-emerald-950 hover:bg-emerald-950/40 transition-colors';

            const isTied1st = r.displayRank && r.displayRank.includes('T-') && r.rank === 1;
            const rankBadge = (r.rank === 1 || isTied1st)
              ? `<span class="text-amber-400 font-black crt-glow-amber text-sm">🥇 ${r.displayRank || "#1"}</span>`
              : (r.rank === 2
                ? `<span class="text-slate-300 font-bold text-xs">🥈 ${r.displayRank || "#2"}</span>`
                : (r.rank === 3
                  ? `<span class="text-amber-600 font-bold text-xs">🥉 ${r.displayRank || "#3"}</span>`
                  : `<span class="text-emerald-500 font-bold text-xs">${r.displayRank || "#" + r.rank}</span>`));

            let gameScoreListHtml = '';
            if (s.games && s.games.length > 0) {
              gameScoreListHtml = s.games.map(g => {
                const yr = g.year || g.seasonYear;
                const wk = g.week || g.weekNumber;
                const stgTag = g.isPlayoff ? (g.stage || 'Playoffs') : `W${wk}`;
                const hIsW = g.homeScore >= g.awayScore;
                const wS = hIsW ? (g.homeScore || 0) : (g.awayScore || 0);
                const lS = hIsW ? (g.awayScore || 0) : (g.homeScore || 0);
                const clickAttr = yr ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${wk}, '${(s.winner || '').replace(/'/g, "\\'")}', '${(s.loser || '').replace(/'/g, "\\'")}')"` : '';
                return `<div class="py-1 border-b border-emerald-900/60 flex items-center justify-between text-xs cursor-pointer hover:bg-emerald-950/80 hover:text-emerald-200 px-1 rounded transition-colors group/row" ${clickAttr} title="Click to view matchup box score">
                  <span class="font-bold text-emerald-400">${yr} ${stgTag}</span>
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono text-emerald-300 font-bold">${wS.toFixed(2)} - ${lS.toFixed(2)}</span>
                    <span class="text-[9px] text-amber-400 opacity-0 group-hover/row:opacity-100 transition-opacity font-mono font-bold">📋 Box ➔</span>
                  </div>
                </div>`;
              }).join('');
            } else {
              gameScoreListHtml = `<div class="text-xs text-emerald-600 italic font-mono">Game scores recorded in database.</div>`;
            }

            const streakBadge = `
              <div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 border border-emerald-500 bg-emerald-950 text-emerald-300 font-black text-sm crt-glow hover:bg-emerald-900 transition-all">${s.streak} WINS</span>
                <div class="tooltip-content${rowPopDir} p-3 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3 text-left min-w-[260px] z-50">
                  <div class="font-bold text-emerald-400 border-b border-emerald-800 pb-1 mb-1.5 flex items-center justify-between">
                    <span>🔥 ${s.winner}'s ${s.streak}-Game Streak</span>
                    <span class="text-[10px] text-emerald-500">vs ${s.loser}</span>
                  </div>
                  ${gameScoreListHtml}
                  <div class="text-[10px] text-amber-400 font-bold pt-1.5 mt-1 border-t border-emerald-900 text-center">
                    💡 Click any score to jump to matchup &amp; box score
                  </div>
                </div>
              </div>
            `;

            const statusBadge = s.active
              ? `<span class="px-2 py-0.5 bg-amber-950 text-amber-400 border border-amber-600 font-bold text-[10px]">🔥 ACTIVE STREAK</span>`
              : `<span class="text-emerald-700 text-[10px]">Ended in ${s.endYear} W${s.endWeek}</span>`;

            const spanStr = `${s.startYear} W${s.startWeek} ➔ ${s.endYear} W${s.endWeek}`;

            tr.innerHTML = `
              <td class="p-2.5 text-center">${rankBadge}</td>
              <td class="p-2.5 font-extrabold text-emerald-300 cursor-pointer hover:underline" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">${s.winner}</td>
              <td class="p-2.5 font-bold text-emerald-500 cursor-pointer hover:underline" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">${s.loser}</td>
              <td class="p-2.5 text-center">${streakBadge}</td>
              <td class="p-2.5 text-center font-mono text-emerald-400">${spanStr}</td>
              <td class="p-2.5 text-center">${statusBadge}</td>
            `;
          } else {
            tr.className = 'border-b border-pink-100 hover:bg-pink-50/90 transition-colors';

            const isTied1st = r.displayRank && r.displayRank.includes('T-') && r.rank === 1;
            const rankBadge = (r.rank === 1 || isTied1st)
              ? `<span class="text-amber-400 font-black crt-glow-pink-pink-amber text-sm">🥇 ${r.displayRank || "#1"}</span>`
              : (r.rank === 2
                ? `<span class="text-slate-400 font-bold text-xs">🥈 ${r.displayRank || "#2"}</span>`
                : (r.rank === 3
                  ? `<span class="text-amber-600 font-bold text-xs">🥉 ${r.displayRank || "#3"}</span>`
                  : `<span class="text-pink-600 font-bold text-xs">${r.displayRank || "#" + r.rank}</span>`));

            let gameScoreListHtml = '';
            if (s.games && s.games.length > 0) {
              gameScoreListHtml = s.games.map(g => {
                const yr = g.year || g.seasonYear;
                const wk = g.week || g.weekNumber;
                const stgTag = g.isPlayoff ? formatPlayoffStageTag(g.stage, yr) : `W${wk}`;
                const hIsW = g.homeScore >= g.awayScore;
                const wS = hIsW ? (g.homeScore || 0) : (g.awayScore || 0);
                const lS = hIsW ? (g.awayScore || 0) : (g.homeScore || 0);
                const clickAttr = yr ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${wk}, '${(s.winner || '').replace(/'/g, "\\'")}', '${(s.loser || '').replace(/'/g, "\\'")}')"` : '';
                return `<div class="py-1 border-b border-pink-100 flex items-center justify-between text-xs cursor-pointer hover:bg-pink-50 hover:text-pink-800 px-1 rounded transition-colors group/row" ${clickAttr} title="Click to view matchup box score">
                  <span class="font-bold text-pink-700">${yr} ${stgTag}</span>
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono text-purple-950 font-bold">${wS.toFixed(2)} - ${lS.toFixed(2)}</span>
                    <span class="text-[9px] text-pink-600 opacity-0 group-hover/row:opacity-100 transition-opacity font-fredoka">📋 Box ➔</span>
                  </div>
                </div>`;
              }).join('');
            } else {
              gameScoreListHtml = `<div class="text-xs text-purple-700 italic font-sans">Game-by-game scores recorded in database.</div>`;
            }

            const streakBadge = `
              <div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 border border-pink-400 bg-pink-50/90 text-pink-700 font-black text-sm rounded shadow-sm hover:bg-pink-100 transition-all">${s.streak} WINS</span>
                <div class="tooltip-content${rowPopDir} p-3 bg-white text-purple-950 rounded-2xl border-2 border-pink-300 text-xs shadow-2xl text-left min-w-[260px] z-50">
                  <div class="font-bold text-pink-700 border-b border-pink-200 pb-1 mb-1.5 flex items-center justify-between">
                    <span>🔥 ${s.winner}'s ${s.streak}-Game Streak</span>
                    <span class="text-[10px] text-pink-500">vs ${s.loser}</span>
                  </div>
                  ${gameScoreListHtml}
                  <div class="text-[10px] text-amber-600 font-bold pt-1.5 mt-1 border-t border-pink-100 text-center">
                    💡 Click any score to jump to matchup &amp; box score
                  </div>
                </div>
              </div>
            `;

            const statusBadge = s.active
              ? `<span class="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px]">🔥 ACTIVE STREAK</span>`
              : `<span class="text-purple-800/60 text-[10px]">Ended in ${s.endYear} W${s.endWeek}</span>`;

            const spanStr = `${s.startYear} W${s.startWeek} ➔ ${s.endYear} W${s.endWeek}`;

            tr.innerHTML = `
              <td class="p-2.5 text-center">${rankBadge}</td>
              <td class="p-2.5 font-extrabold text-pink-700 cursor-pointer hover:underline" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">${s.winner}</td>
              <td class="p-2.5 font-bold text-pink-600 cursor-pointer hover:underline" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">${s.loser}</td>
              <td class="p-2.5 text-center">${streakBadge}</td>
              <td class="p-2.5 text-center font-sans text-pink-600">${spanStr}</td>
              <td class="p-2.5 text-center">${statusBadge}</td>
            `;
          }
        } else {
          if (isFtlm) {
            tr.className = 'border-b border-ftlm-rule hover:bg-ftlm-sheet/70 transition-colors';

            const popoverListHtml = r.items.map(s => `
              <div class="py-1 border-b border-ftlm-rule flex items-center justify-between text-xs cursor-pointer hover:bg-ftlm-greenTint p-1 rounded-sm" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">
                <div>
                  <span class="font-bold text-ftlm-green">${s.winner}</span>
                  <span class="text-[10px] text-ftlm-ink"> vs ${s.loser}</span>
                  <span class="text-[10px] text-ftlm-muted font-mono block">${s.startYear} W${s.startWeek} ➔ ${s.endYear} W${s.endWeek}</span>
                </div>
                ${s.active ? '<span class="text-[9px] bg-ftlm-greenTint text-ftlm-green border border-ftlm-green rounded-sm px-1 font-mono font-bold">ACTIVE</span>' : ''}
              </div>
            `).join('');

            const multiStreakBadge = `
              <div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 border border-ftlm-green bg-ftlm-greenTint text-ftlm-green font-bold font-mono text-xs rounded-sm hover:bg-ftlm-green hover:text-ftlm-cotton transition-colors">${r.streakVal} WINS EACH</span>
                <div class="tooltip-content${rowPopDir} p-3 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl text-left min-w-[280px] z-50">
                  <div class="font-bold text-ftlm-green border-b border-ftlm-rule pb-1 mb-1.5 flex items-center justify-between">
                    <span>${r.count} Tied Streaks (${r.streakVal} Wins Each)</span>
                    <span class="text-[10px] text-ftlm-muted font-mono">Rank #${r.rank}</span>
                  </div>
                  ${popoverListHtml}
                  <div class="text-[10px] text-ftlm-brass font-bold pt-1.5 mt-1 border-t border-ftlm-rule text-center">
                    Click any rivalry to view game log
                  </div>
                </div>
              </div>
            `;

            tr.innerHTML = `
              <td class="p-2.5 text-center"><span class="text-ftlm-muted font-bold font-mono text-xs">#${r.rank}</span></td>
              <td class="p-2.5 font-bold text-ftlm-ink" colspan="2">
                <div class="tooltip-trigger inline-block cursor-pointer">
                  <span>${r.count} tied with ${r.streakVal} wins</span>
                  <div class="tooltip-content${rowPopDir} p-3 bg-ftlm-cotton text-ftlm-ink rounded-sm border-2 border-ftlm-green text-xs shadow-xl space-y-1.5 text-left min-w-[280px] z-50">
                    <div class="font-bold text-ftlm-green border-b border-ftlm-rule pb-1 mb-1 flex items-center justify-between">
                      <span>${r.count} Tied Streaks (${r.streakVal} Wins Each)</span>
                      <span class="text-[9px] text-ftlm-muted font-mono">Rank #${r.rank}</span>
                    </div>
                    ${popoverListHtml}
                  </div>
                </div>
              </td>
              <td class="p-2.5 text-center">${multiStreakBadge}</td>
              <td class="p-2.5 text-center font-mono text-ftlm-muted text-[11px]">${r.count} Rivals Tied</td>
              <td class="p-2.5 text-center"><span class="px-2 py-0.5 bg-ftlm-sheet border border-ftlm-rule text-ftlm-muted font-mono font-bold text-[10px] rounded-sm">MULTI-TIE</span></td>
            `;
          } else if (isCrt) {
            tr.className = 'border-b border-emerald-950 hover:bg-emerald-950/40 transition-colors';

            const popoverListHtml = r.items.map(s => `
              <div class="py-1 border-b border-emerald-900/40 flex items-center justify-between text-xs cursor-pointer hover:bg-emerald-950/60 p-1 rounded" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">
                <div>
                  <span class="font-bold text-emerald-300">${s.winner}</span>
                  <span class="text-[10px] text-emerald-500"> vs ${s.loser}</span>
                  <span class="text-[10px] text-emerald-600 block">${s.startYear} W${s.startWeek} ➔ ${s.endYear} W${s.endWeek}</span>
                </div>
                ${s.active ? '<span class="text-[9px] bg-amber-950 text-amber-400 border border-amber-700 px-1 font-bold">🔥 ACTIVE</span>' : ''}
              </div>
            `).join('');

            const multiStreakBadge = `
              <div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 border border-emerald-500 bg-emerald-900 text-emerald-300 font-black text-xs rounded hover:bg-emerald-800 transition-all">${r.streakVal} WINS EACH</span>
                <div class="tooltip-content${rowPopDir} p-3 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3 text-left min-w-[280px] z-50">
                  <div class="font-bold text-emerald-400 border-b border-emerald-800 pb-1 mb-1.5 flex items-center justify-between">
                    <span>🤝 ${r.count} Tied Streaks (${r.streakVal} Wins Each)</span>
                    <span class="text-[10px] text-emerald-500">Rank #${r.rank}</span>
                  </div>
                  ${popoverListHtml}
                  <div class="text-[10px] text-amber-400 font-bold pt-1.5 mt-1 border-t border-emerald-900 text-center">
                    🔍 Click any rivalry to view game log
                  </div>
                </div>
              </div>
            `;

            tr.innerHTML = `
              <td class="p-2.5 text-center"><span class="text-emerald-500 font-bold text-xs">#${r.rank}</span></td>
              <td class="p-2.5 font-bold text-emerald-300" colspan="2">
                <div class="tooltip-trigger inline-block cursor-pointer">
                  <span>🤝 ${r.count} tied with ${r.streakVal} wins</span>
                  <div class="tooltip-content${rowPopDir} p-3 bg-[#020b05] text-emerald-100 rounded border-2 border-emerald-500 text-xs shadow-2xl p-3 space-y-1.5 text-left min-w-[280px] z-50">
                    <div class="font-bold text-emerald-400 border-b border-emerald-800 pb-1 mb-1 flex items-center justify-between">
                      <span>🤝 ${r.count} Tied Streaks (${r.streakVal} Wins Each)</span>
                      <span class="text-[9px] text-emerald-500">Rank #${r.rank}</span>
                    </div>
                    ${popoverListHtml}
                  </div>
                </div>
              </td>
              <td class="p-2.5 text-center">${multiStreakBadge}</td>
              <td class="p-2.5 text-center font-mono text-emerald-400">-</td>
              <td class="p-2.5 text-center"><span class="text-emerald-700 text-[10px] font-bold">${r.count} Historical Rivalries</span></td>
            `;
          } else {
            tr.className = 'border-b border-pink-100 hover:bg-pink-50/90 transition-colors';

            const popoverListHtml = r.items.map(s => `
              <div class="py-1 border-b border-pink-200/40 flex items-center justify-between text-xs cursor-pointer hover:bg-pink-100 p-1 rounded" data-winner="${encodeURIComponent(s.winner)}" data-loser="${encodeURIComponent(s.loser)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-winner')), decodeURIComponent(this.getAttribute('data-loser')))">
                <div>
                  <span class="font-bold text-pink-700">${s.winner}</span>
                  <span class="text-[10px] text-pink-600"> vs ${s.loser}</span>
                  <span class="text-[10px] text-purple-700 block">${s.startYear} W${s.startWeek} ➔ ${s.endYear} W${s.endWeek}</span>
                </div>
                ${s.active ? '<span class="text-[9px] bg-amber-100 text-amber-800 border border-amber-300 px-1 font-bold">🔥 ACTIVE</span>' : ''}
              </div>
            `).join('');

            const multiStreakBadge = `
              <div class="tooltip-trigger inline-block cursor-pointer">
                <span class="px-2 py-0.5 border border-pink-400 bg-pink-100 text-pink-700 font-black text-xs rounded shadow-sm hover:bg-pink-200 transition-all">${r.streakVal} WINS EACH</span>
                <div class="tooltip-content${rowPopDir} p-3 bg-white text-purple-950 rounded-2xl border-2 border-pink-300 text-xs shadow-2xl text-left min-w-[280px] z-50">
                  <div class="font-bold text-pink-700 border-b border-pink-200 pb-1 mb-1.5 flex items-center justify-between">
                    <span>🤝 ${r.count} Tied Streaks (${r.streakVal} Wins Each)</span>
                    <span class="text-[10px] text-pink-500">Rank #${r.rank}</span>
                  </div>
                  ${popoverListHtml}
                  <div class="text-[10px] text-amber-600 font-bold pt-1.5 mt-1 border-t border-pink-100 text-center">
                    🔍 Hover / Click any rivalry to view game log
                  </div>
                </div>
              </div>
            `;

            tr.innerHTML = `
              <td class="p-2.5 text-center"><span class="text-pink-600 font-bold text-xs">#${r.rank}</span></td>
              <td class="p-2.5 font-bold text-pink-700" colspan="2">
                <div class="tooltip-trigger inline-block cursor-pointer">
                  <span>🤝 ${r.count} tied with ${r.streakVal} wins</span>
                  <div class="tooltip-content${rowPopDir} p-3 bg-white text-purple-950 rounded-2xl border-2 border-pink-300 text-xs shadow-2xl space-y-1.5 text-left min-w-[280px] z-50">
                    <div class="font-bold text-pink-700 border-b border-pink-200 pb-1 mb-1 flex items-center justify-between">
                      <span>🤝 ${r.count} Tied Streaks (${r.streakVal} Wins Each)</span>
                      <span class="text-[9px] text-pink-600">Rank #${r.rank}</span>
                    </div>
                    ${popoverListHtml}
                    <div class="text-[10px] text-amber-600 font-bold pt-1 border-t border-pink-200 text-center">
                      🔍 Hover / Click any streak to inspect game log
                    </div>
                  </div>
                </div>
              </td>
              <td class="p-2.5 text-center">${multiStreakBadge}</td>
              <td class="p-2.5 text-center font-sans text-pink-600 text-[11px]">${r.count} Rivals Tied</td>
              <td class="p-2.5 text-center"><span class="px-2 py-0.5 bg-white border border-pink-200 text-pink-600 font-bold text-[10px]">🤝 MULTI-TIE</span></td>
            `;
          }
        }
        tbody.appendChild(tr);
      });
    }

    function renderH2HComparison() {
      const o1 = document.getElementById('h2h-owner-1').value;
      const o2 = document.getElementById('h2h-owner-2').value;
      const banner = document.getElementById('h2h-summary-banner');
      const tbody = document.getElementById('h2h-game-log-body');
      const label = document.getElementById('h2h-matchup-count-label');

      if (o1 === o2) {
        banner.innerHTML = pickMode({
          ftlm: `<p class="text-ftlm-brass font-bold font-broadsheet text-center">Select two different managers to examine their rivalry dossier.</p>`,
          crt: `<p class="text-amber-400 font-bold text-center">&gt; SELECT TWO DIFFERENT OWNERS FOR H2H QUERY.</p>`,
          pride: `<p class="text-pink-600 font-bold text-center font-fredoka">Select two different owners for H2H query.</p>`
        });
        tbody.innerHTML = ''; label.innerText = '0 Games';
        return;
      }

      const b = getH2HBreakdown(o1, o2);
      if (!b) {
        banner.innerHTML = pickMode({
          ftlm: `<p class="text-ftlm-muted italic font-broadsheet text-center">No matchup history found between ${o1} and ${o2}.</p>`,
          crt: `<p class="text-emerald-600 italic text-center">&gt; NO MATCHUP HISTORY FOUND BETWEEN ${o1} AND ${o2}.</p>`,
          pride: `<p class="text-purple-600 italic text-center font-fredoka">No matchup history found between ${o1} and ${o2}.</p>`
        });
        tbody.innerHTML = ''; label.innerText = '0 Games';
        return;
      }

      banner.innerHTML = buildH2HComparisonBannerHtml({
        breakdown: b,
        theme: theme
      });

      label.innerText = `${b.games.length} Games Played (${b.games.filter(g => !g.isPlayoff).length} Reg, ${b.games.filter(g => g.isPlayoff).length} Playoff)`;
      tbody.innerHTML = buildH2HGameLogRows({
        games: b.games,
        theme: theme
      });
    }

    function selectH2HMatchup(o1, o2) {
      const sel1 = document.getElementById('h2h-owner-1');
      const sel2 = document.getElementById('h2h-owner-2');
      if (sel1 && sel2) {
        const opt1 = Array.from(sel1.options).find(o => o.value === o1 || o.value.toLowerCase() === (o1 || '').toLowerCase());
        const opt2 = Array.from(sel2.options).find(o => o.value === o2 || o.value.toLowerCase() === (o2 || '').toLowerCase());
        if (opt1) sel1.value = opt1.value;
        else sel1.value = o1;
        if (opt2) sel2.value = opt2.value;
        else sel2.value = o2;
        renderH2HComparison();
        const targetSection = document.getElementById('h2h-compare-section');
        if (targetSection) {
          targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    }

    function jumpToH2H(o1, o2) {
      if (typeof switchTab === 'function') switchTab('h2h');
      else if (typeof window.switchTab === 'function') window.switchTab('h2h');
      selectH2HMatchup(o1, o2);
    }

        let currentMatrixFilter = 'all';
    let currentMatrixScope = 'active';

    function filterH2HMatrix(filterType = 'all') {
      currentMatrixFilter = filterType;
      renderH2HMatrix(filterType, currentMatrixScope);
    }

    function toggleMatrixScope(scope = 'active') {
      currentMatrixScope = scope;
      renderH2HMatrix(currentMatrixFilter, scope);
    }

    function renderH2HMatrix(filterType = currentMatrixFilter, scope = currentMatrixScope) {
      const header = document.getElementById('h2h-matrix-header');
      const tbody = document.getElementById('h2h-matrix-body');
      if (!header || !tbody) return;
      header.innerHTML = ''; tbody.innerHTML = '';

      document.querySelectorAll('.matrix-filter-btn').forEach(btn => {
        if (isFtlm) {
          btn.className = 'matrix-filter-btn px-2 py-0.5 border border-ftlm-rule text-ftlm-ink hover:border-ftlm-green hover:text-ftlm-green bg-ftlm-cotton font-mono font-bold text-[10px] rounded-sm';
        } else if (isCrt) {
          btn.className = 'matrix-filter-btn px-2 py-0.5 border border-emerald-900 text-emerald-500 hover:border-emerald-700 bg-black font-bold text-[10px]';
        } else {
          btn.className = 'matrix-filter-btn px-2 py-0.5 border border-pink-200 text-pink-600 hover:border-purple-200 bg-white font-bold text-[10px] rounded-full';
        }
      });
      const activeBtn = document.getElementById(`matrix-filter-${filterType}`);
      if (activeBtn) {
        if (isFtlm) {
          activeBtn.className = 'matrix-filter-btn px-2 py-0.5 border border-ftlm-green bg-ftlm-green text-ftlm-cotton font-mono font-bold text-[10px] rounded-sm';
        } else if (isCrt) {
          activeBtn.className = 'matrix-filter-btn px-2 py-0.5 border border-emerald-400 bg-emerald-900 text-emerald-300 font-bold text-[10px]';
        } else {
          activeBtn.className = 'matrix-filter-btn px-2 py-0.5 border border-pink-400 bg-pink-100/90 text-pink-700 font-bold text-[10px] rounded-full';
        }
      }

      document.querySelectorAll('.matrix-scope-btn').forEach(btn => {
        if (isFtlm) {
          btn.className = 'matrix-scope-btn px-2 py-0.5 border border-ftlm-rule text-ftlm-muted hover:border-ftlm-green hover:text-ftlm-green bg-ftlm-cotton font-mono font-bold text-[10px] rounded-sm';
        } else if (isCrt) {
          btn.className = 'matrix-scope-btn px-2 py-0.5 border border-emerald-900 text-emerald-500 hover:border-emerald-700 bg-black font-bold text-[10px] rounded';
        } else {
          btn.className = 'matrix-scope-btn px-2 py-0.5 border border-pink-200 text-pink-600 hover:border-purple-200 bg-white font-bold text-[10px] rounded-full';
        }
      });
      const activeScopeBtn = document.getElementById(`matrix-scope-${scope}`);
      if (activeScopeBtn) {
        if (isFtlm) {
          activeScopeBtn.className = 'matrix-scope-btn px-2 py-0.5 border border-ftlm-green bg-ftlm-green text-ftlm-cotton font-mono font-bold text-[10px] rounded-sm';
        } else if (isCrt) {
          activeScopeBtn.className = 'matrix-scope-btn px-2 py-0.5 border border-emerald-400 bg-emerald-900 text-emerald-300 font-bold text-[10px] rounded';
        } else {
          activeScopeBtn.className = 'matrix-scope-btn px-2 py-0.5 border border-pink-400 bg-pink-100/90 text-pink-700 font-bold text-[10px] rounded-full';
        }
      }

      const seasonsList = window.LEAGUE_DATA.seasons || [];
      const latestYr = seasonsList[seasonsList.length - 1] || '2025';
      const activeSeasonStandings = (window.LEAGUE_DATA.seasonData[latestYr] && window.LEAGUE_DATA.seasonData[latestYr].standings)
        ? window.LEAGUE_DATA.seasonData[latestYr].standings.map(s => s.ownerName)
        : [];

      let owners = window.LEAGUE_DATA.allTimeStandings.map(s => s.ownerName);
      if (scope === 'active') {
        owners = owners.filter(o => activeSeasonStandings.includes(o));
      } else {
        owners = owners.filter(o => !isOneYearManager(o));
      }
      owners.sort();

      let headerTr = pickMode({
        ftlm: '<tr class="bg-ftlm-sheet text-ftlm-ink border-b-2 border-ftlm-green font-mono font-bold text-[11px] uppercase"><th class="sticky left-0 z-20 bg-ftlm-sheet p-2 text-left border-r border-ftlm-rule">MANAGER</th>',
        crt: '<tr class="bg-emerald-950 text-emerald-400 font-bold"><th class="p-2 text-left">OWNER</th>',
        pride: '<tr class="bg-pink-50/90 text-pink-600 font-bold"><th class="p-2 text-left">OWNER</th>'
      });
      owners.forEach(o => { headerTr += `<th class="p-1.5 text-center">${o.slice(0, 4)}</th>`; });
      headerTr += '</tr>';
      header.innerHTML = headerTr;

      owners.forEach(o1 => {
        let tr = pickMode({
          ftlm: `<tr class="border-b border-ftlm-rule"><td class="sticky left-0 z-10 p-1.5 font-bold font-mono text-left text-ftlm-ink bg-ftlm-cotton border-r border-ftlm-rule">${o1}</td>`,
          crt: `<tr class="border-b border-emerald-950"><td class="p-1.5 font-bold text-left text-emerald-300 bg-black/60">${o1}</td>`,
          pride: `<tr class="border-b border-pink-100"><td class="p-1.5 font-bold text-left text-pink-700 bg-white/60">${o1}</td>`
        });
        owners.forEach(o2 => {
          if (o1 === o2) {
            tr += pickMode({
              ftlm: `<td class="p-1.5 text-ftlm-muted bg-ftlm-sheet font-mono">-</td>`,
              crt: `<td class="p-1.5 text-emerald-800 bg-black">-</td>`,
              pride: `<td class="p-1.5 text-pink-600/40 bg-white">-</td>`
            });
          } else {
            const b = getH2HBreakdown(o1, o2);
            if (b) {
              let w1 = b.totW1, w2 = b.totW2;
              if (filterType === 'regular') { w1 = b.regW1; w2 = b.regW2; }
              else if (filterType === 'playoff') { w1 = b.playW1; w2 = b.playW2; }

              const cellTotalStr = `${w1}-${w2}`;
              const diff = w1 - w2;
              
              let cellClass = '';
              let diffBadge = '';
              
              if (isFtlm) {
                if (diff >= 7) {
                  cellClass = 'bg-ftlm-green text-ftlm-cotton font-bold border border-ftlm-green';
                  diffBadge = `<span class="text-[9px] text-ftlm-cotton/90 block font-mono font-bold leading-none mt-0.5">+${diff}</span>`;
                } else if (diff >= 4) {
                  cellClass = 'bg-ftlm-greenTint text-ftlm-green font-bold border border-ftlm-green/40';
                  diffBadge = `<span class="text-[9px] text-ftlm-green block font-mono font-semibold leading-none mt-0.5">+${diff}</span>`;
                } else if (diff >= 2) {
                  cellClass = 'bg-ftlm-greenTint/60 text-ftlm-green font-semibold';
                } else if (diff === 1) {
                  cellClass = 'text-ftlm-green font-medium';
                } else if (diff === 0) {
                  cellClass = 'text-ftlm-muted bg-ftlm-sheet/70 font-normal';
                } else if (diff <= -7) {
                  cellClass = 'bg-ftlm-crimson text-ftlm-cotton font-bold border border-ftlm-crimson';
                  diffBadge = `<span class="text-[9px] text-ftlm-cotton/90 block font-mono font-bold leading-none mt-0.5">${diff}</span>`;
                } else if (diff <= -4) {
                  cellClass = 'bg-ftlm-crimsonTint text-ftlm-crimson font-bold border border-ftlm-crimson/40';
                  diffBadge = `<span class="text-[9px] text-ftlm-crimson block font-mono font-semibold leading-none mt-0.5">${diff}</span>`;
                } else {
                  cellClass = 'text-ftlm-crimson font-normal';
                }
              } else if (isCrt) {
                if (diff >= 7) {
                  cellClass = 'bg-emerald-900/90 text-emerald-100 font-black border-2 border-emerald-400 shadow-[0_0_10px_rgba(0,255,102,0.4)] crt-glow';
                  diffBadge = `<span class="text-[9px] text-amber-300 block font-bold leading-none mt-0.5">+${diff}</span>`;
                } else if (diff >= 4) {
                  cellClass = 'bg-emerald-950/80 text-emerald-200 font-bold border border-emerald-500/70';
                  diffBadge = `<span class="text-[9px] text-emerald-400/90 block font-semibold leading-none mt-0.5">+${diff}</span>`;
                } else if (diff >= 2) {
                  cellClass = 'bg-emerald-950/40 text-emerald-300 font-semibold';
                } else if (diff === 1) {
                  cellClass = 'text-emerald-300 font-normal';
                } else if (diff === 0) {
                  cellClass = 'text-emerald-600 bg-black/40 font-normal';
                } else if (diff <= -7) {
                  cellClass = 'bg-red-950/90 text-red-200 font-bold border-2 border-red-500 shadow-[0_0_8px_rgba(239,68,68,0.35)]';
                  diffBadge = `<span class="text-[9px] text-red-400 block font-bold leading-none mt-0.5">${diff}</span>`;
                } else if (diff <= -4) {
                  cellClass = 'bg-red-950/50 text-red-300 font-medium border border-red-800/60';
                  diffBadge = `<span class="text-[9px] text-red-400/80 block font-normal leading-none mt-0.5">${diff}</span>`;
                } else {
                  cellClass = 'text-red-400/80 font-normal';
                }
              } else {
                // Pride matrix cells should not contain conditional borders
                if (diff >= 7) {
                  cellClass = 'bg-pink-200 text-purple-950 font-black';
                  diffBadge = `<span class="text-[9px] text-pink-700 block font-bold leading-none mt-0.5">+${diff}</span>`;
                } else if (diff >= 4) {
                  cellClass = 'bg-pink-100 text-pink-800 font-bold';
                  diffBadge = `<span class="text-[9px] text-pink-600 block font-semibold leading-none mt-0.5">+${diff}</span>`;
                } else if (diff >= 2) {
                  cellClass = 'bg-pink-50 text-pink-700 font-semibold';
                } else if (diff === 1) {
                  cellClass = 'text-pink-600 font-normal';
                } else if (diff === 0) {
                  cellClass = 'text-purple-700/60 bg-purple-50/40 font-normal';
                } else if (diff <= -7) {
                  cellClass = 'bg-rose-100 text-rose-950 font-bold';
                  diffBadge = `<span class="text-[9px] text-rose-700 block font-bold leading-none mt-0.5">${diff}</span>`;
                } else if (diff <= -4) {
                  cellClass = 'bg-rose-50 text-rose-800 font-medium';
                  diffBadge = `<span class="text-[9px] text-rose-600 block font-normal leading-none mt-0.5">${diff}</span>`;
                } else {
                  cellClass = 'text-rose-500 font-normal';
                }
              }

              tr += `
                <td class="p-1.5 ${cellClass} cursor-pointer ${pickMode({ ftlm: 'hover:opacity-85 rounded-sm font-mono', crt: 'hover:bg-emerald-800/70 rounded-sm', pride: 'hover:bg-pink-100 rounded-lg' })} transition-colors text-center" data-o1="${encodeURIComponent(o1)}" data-o2="${encodeURIComponent(o2)}" onclick="selectH2HMatchup(decodeURIComponent(this.getAttribute('data-o1')), decodeURIComponent(this.getAttribute('data-o2')))" title="Click to view ${o1} vs ${o2} rivalry log">
                  <span class="font-bold">${cellTotalStr}</span>
                  ${diffBadge}
                </td>
              `;
            } else {
              tr += `<td class="p-1.5 ${pickMode({ ftlm: 'text-ftlm-muted font-mono', crt: 'text-emerald-800', pride: 'text-pink-600/40' })}">0-0</td>`;
            }
          }
        });
        tr += '</tr>';
        tbody.innerHTML += tr;
      });
    }


    // TAB 4: CHAMPS
    function getPlayoffMatchupResult(yr, stage) {
      return sharedGetPlayoffMatchupResult(window.LEAGUE_DATA, yr, stage);
    }


    window.dynastySortField = '1st';
    window.dynastySortAsc = false;

    window.sortDynastyLeaderboard = function(field) {
      if (window.dynastySortField === field) {
        window.dynastySortAsc = !window.dynastySortAsc;
      } else {
        window.dynastySortField = field;
        window.dynastySortAsc = false;
        if (field === 'ownerName') window.dynastySortAsc = true;
      }
      renderChamps();
      if (currentSeason === 'allTime' && currentSeasonsSubTab === 'playoff') {
        renderStandings();
      }
    };

    function renderChamps() {
      const tbody = document.getElementById('champs-leaderboard-body');
      const grid = document.getElementById('champs-timeline-grid');
      const statGrid = document.getElementById('champs-stat-records-grid');
      if (tbody) tbody.innerHTML = '';
      if (grid) grid.innerHTML = '';
      if (statGrid) statGrid.innerHTML = '';

      const champsSub = document.getElementById('champs-subtitle');
      if (champsSub) {
        const cCount = (window.LEAGUE_DATA.championships || []).length;
        champsSub.textContent = isModernEraFilter
          ? `${cCount} Concluded Seasons of ${config.cupName} Champions, Dynasty Finishes, and Modern Era Records (2022+).`
          : `${cCount} Seasons of ${config.cupName} Champions, Dynasty Finishes, and All-Time Franchise Records.`;
      }
      const pLabel = document.getElementById('champs-playoff-records-label');
      if (pLabel) {
        if (isFtlm) {
          pLabel.textContent = isModernEraFilter ? 'Modern Playoff Records (2022+)' : 'All-Time Playoff Records';
        } else {
          pLabel.textContent = isModernEraFilter ? '>_ MODERN_PLAYOFF_RECORDS (2022+)' : '>_ ALL-TIME_PLAYOFF_RECORDS';
        }
      }

      // Filter out 1-year managers and sort Dynasty Leaderboard
      const leaderboard = window.LEAGUE_DATA.allTimeStandings.filter(s => !isOneYearManager(s.ownerName)).slice();
      const sortF = window.dynastySortField || '1st';
      const sortAsc = window.dynastySortAsc || false;

      leaderboard.sort((a, b) => {
        const cA = a.championships || {}, cB = b.championships || {};
        let valA = 0, valB = 0;

        if (sortF === '1st') { valA = cA['1st'] || 0; valB = cB['1st'] || 0; }
        else if (sortF === '2nd') { valA = cA['2nd'] || 0; valB = cB['2nd'] || 0; }
        else if (sortF === '3rd') { valA = cA['3rd'] || 0; valB = cB['3rd'] || 0; }
        else if (sortF === '4th') { valA = cA['4th'] || 0; valB = cB['4th'] || 0; }
        else if (sortF === '5th_6th') {
          valA = (a.finishes && a.finishes['5th_6th'] ? a.finishes['5th_6th'].length : 0);
          valB = (b.finishes && b.finishes['5th_6th'] ? b.finishes['5th_6th'].length : 0);
        }
        else if (sortF === '7th_12th') {
          valA = (a.finishes && a.finishes['7th_12th'] ? a.finishes['7th_12th'].length : 0);
          valB = (b.finishes && b.finishes['7th_12th'] ? b.finishes['7th_12th'].length : 0);
        }
        else if (sortF === 'playoffWins') { valA = a.playoffWins || 0; valB = b.playoffWins || 0; }
        else if (sortF === 'playoffPct') { valA = a.playoffPct || 0; valB = b.playoffPct || 0; }
        else if (sortF === 'scoringTitles') { valA = cA.scoringTitles || 0; valB = cB.scoringTitles || 0; }
        else if (sortF === 'coachingEfficiency') { valA = a.coachingEfficiency || 0; valB = b.coachingEfficiency || 0; }
        else if (sortF === 'dOhs') { valA = a.dOhs || 0; valB = b.dOhs || 0; }
        else if (sortF === 'ownerName') {
          return sortAsc ? a.ownerName.localeCompare(b.ownerName) : b.ownerName.localeCompare(a.ownerName);
        }

        if (valA !== valB) {
          return sortAsc ? valA - valB : valB - valA;
        }
        // Default secondary tiebreakers
        if ((cB['1st'] || 0) !== (cA['1st'] || 0)) return (cB['1st'] || 0) - (cA['1st'] || 0);
        if ((cB['2nd'] || 0) !== (cA['2nd'] || 0)) return (cB['2nd'] || 0) - (cA['2nd'] || 0);
        if ((cB['3rd'] || 0) !== (cA['3rd'] || 0)) return (cB['3rd'] || 0) - (cA['3rd'] || 0);
        if ((cB['4th'] || 0) !== (cA['4th'] || 0)) return (cB['4th'] || 0) - (cA['4th'] || 0);
        if ((b.playoffWins || 0) !== (a.playoffWins || 0)) return (b.playoffWins || 0) - (a.playoffWins || 0);
        return b.winPct - a.winPct;
      });

      if (tbody) {
        tbody.innerHTML = buildDynastyLeaderboardRows({
          leaderboard,
          championships: window.LEAGUE_DATA.championships,
          theme: theme
        });
      }

      // FTLM 20+ Year Classic Era / Legacy Ledger (2005–present Yahoo Podiums)
      const legacyBody = document.getElementById('ftlm-legacy-podiums-body');
      if (legacyBody && Array.isArray(window.LEAGUE_DATA.legacyPodiums)) {
        legacyBody.innerHTML = window.LEAGUE_DATA.legacyPodiums.map(p => {
          const fmt = (team, owner) => owner
            ? `<span class="font-bold text-ftlm-ink">${escapeHtml(team)}</span> <span class="text-[10px] text-ftlm-muted">(${escapeHtml(owner)})</span>`
            : `<span class="text-ftlm-muted">${escapeHtml(team || '—')}</span>`;
          const badge = p.hasFullSeasonData
            ? `<span class="px-1.5 py-0.5 rounded-sm text-[10px] font-mono font-bold bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule">FULL STATS</span>`
            : `<span class="px-1.5 py-0.5 rounded-sm text-[10px] font-mono font-semibold bg-ftlm-brassTint text-ftlm-brass border border-ftlm-brassRule">CLASSIC ERA</span>`;
          return `
            <tr class="border-b border-ftlm-rowRule hover:bg-ftlm-hover/70 transition-colors">
              <td class="p-2 text-center font-mono font-bold text-ftlm-green">${p.seasonYear}</td>
              <td class="p-2">${fmt(p.firstTeam, p.firstOwner)}</td>
              <td class="p-2">${fmt(p.secondTeam, p.secondOwner)}</td>
              <td class="p-2">${fmt(p.thirdTeam, p.thirdOwner)}</td>
              <td class="p-2 text-center">${badge}</td>
            </tr>
          `;
        }).join('');
      }

      // Yearly Cards with Title Roster and Ring Recipients
      if (grid) {
        const champs = [...window.LEAGUE_DATA.championships].reverse();
        const rostersData = window.LEAGUE_DATA.championshipRosters || {};

        champs.forEach(c => {
          const yr = c.seasonYear;
          const titleWk = yr >= 2021 ? 17 : 16;
          const scOwner = c.scoringChampOwner || '-';
          const scTeam = c.scoringChampTeam || '-';
          const scPF = c.scoringChampPF ? c.scoringChampPF.toFixed(1) : '-';
          const rData = rostersData[yr] || null;

          let rosterHtml = '';
          if (rData) {
            const startersHtml = rData.starters.map(s => {
              const rBadge = getPlayerRingBadgeHtml(s.player);
              return pickMode({
                ftlm: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-ftlm-rowRule"><span class="text-ftlm-ink font-bold"><span class="text-ftlm-brass font-mono font-semibold w-9 inline-block">${s.pos}</span>${s.player}${rBadge}</span><span class="text-[10px] text-ftlm-muted font-mono">${s.acq || 'Draft'}</span></div>`,
                crt: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-emerald-950"><span class="text-emerald-400 font-bold"><span class="text-amber-400 font-normal w-9 inline-block">${s.pos}</span>${s.player}${rBadge}</span><span class="text-[10px] text-emerald-600">${s.acq || 'Draft'}</span></div>`,
                pride: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-pink-100"><span class="text-purple-950 font-bold"><span class="text-pink-600 font-normal w-9 inline-block">${s.pos}</span>${s.player}${rBadge}</span><span class="text-[10px] text-pink-600">${s.acq || 'Draft'}</span></div>`
              });
            }).join('');

            const benchHtml = rData.bench.map(b => {
              const rBadge = getPlayerRingBadgeHtml(b.player);
              return pickMode({
                ftlm: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-ftlm-rowRule"><span class="text-ftlm-ink font-medium"><span class="text-ftlm-muted font-mono font-normal w-9 inline-block">${b.pos || 'BN'}</span>${b.player}${rBadge}</span><span class="text-[10px] text-ftlm-muted font-mono">${b.acq || 'FA/Trade'}</span></div>`,
                crt: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-emerald-950"><span class="text-emerald-300 font-medium"><span class="text-emerald-600 font-normal w-9 inline-block">${b.pos || 'BN'}</span>${b.player}${rBadge}</span><span class="text-[10px] text-emerald-600">${b.acq || 'FA/Trade'}</span></div>`,
                pride: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-pink-100"><span class="text-purple-900 font-medium"><span class="text-purple-600 font-normal w-9 inline-block">${b.pos || 'BN'}</span>${b.player}${rBadge}</span><span class="text-[10px] text-purple-700">${b.acq || 'FA/Trade'}</span></div>`
              });
            }).join('');

            const draftedHtml = rData.draftedContributors.map(d => {
              const rBadge = getPlayerRingBadgeHtml(d.player);
              return pickMode({
                ftlm: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-ftlm-rowRule"><span class="text-ftlm-slate"><span class="text-ftlm-muted font-mono font-normal w-9 inline-block">${d.pos || 'D'}</span>${d.player}${rBadge}</span><span class="text-[10px] text-ftlm-brass font-mono">${d.draftInfo}</span></div>`,
                crt: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-emerald-950"><span class="text-emerald-400/80"><span class="text-emerald-700 font-normal w-9 inline-block">${d.pos || 'D'}</span>${d.player}${rBadge}</span><span class="text-[10px] text-amber-500/80">${d.draftInfo}</span></div>`,
                pride: `<div class="flex items-center justify-between py-0.5 text-[11px] border-b border-pink-100"><span class="text-purple-900/80"><span class="text-purple-600 font-normal w-9 inline-block">${d.pos || 'D'}</span>${d.player}${rBadge}</span><span class="text-[10px] text-amber-700">${d.draftInfo}</span></div>`
              });
            }).join('');

            rosterHtml = pickMode({
              ftlm: `
              <div class="mt-3 pt-2 border-t border-ftlm-rule">
                <button onclick="toggleTitleRoster(${yr})" id="title-roster-btn-${yr}" class="w-full text-center py-1.5 px-2 bg-ftlm-sheet hover:bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-colors">
                  VIEW TITLE ROSTER (${rData.totalRingsAwarded || (rData.starters.length + rData.bench.length + rData.draftedContributors.length)} Players) ▾
                </button>
                <div id="title-roster-collapse-${yr}" class="hidden mt-2 p-2.5 bg-ftlm-cotton border border-ftlm-rule rounded-sm space-y-2 text-left font-mono">
                  <div>
                    <div class="text-[10px] font-bold text-ftlm-brass uppercase tracking-widest border-b border-ftlm-rule pb-0.5 mb-1">Title Game Starters</div>
                    ${startersHtml}
                  </div>
                  ${rData.bench && rData.bench.length > 0 ? `
                  <div>
                    <div class="text-[10px] font-bold text-ftlm-green uppercase tracking-widest border-b border-ftlm-rule pb-0.5 mb-1 mt-2">Bench Roster</div>
                    ${benchHtml}
                  </div>` : ''}
                  ${rData.draftedContributors && rData.draftedContributors.length > 0 ? `
                  <div>
                    <div class="text-[10px] font-bold text-ftlm-muted uppercase tracking-widest border-b border-ftlm-rule pb-0.5 mb-1 mt-2">Drafted Contributors</div>
                    ${draftedHtml}
                  </div>` : ''}
                </div>
              </div>
            `,
              crt: `
              <div class="mt-3 pt-2 border-t border-emerald-900">
                <button onclick="toggleTitleRoster(${yr})" id="title-roster-btn-${yr}" class="w-full text-center py-1.5 px-2 bg-emerald-950/80 hover:bg-emerald-900 text-amber-300 border border-emerald-700 rounded text-[10px] font-bold tracking-wider uppercase transition-all">
                  💍 VIEW TITLE ROSTER &amp; RING CEREMONY (${rData.totalRingsAwarded || (rData.starters.length + rData.bench.length + rData.draftedContributors.length)} Rings) ▾
                </button>
                <div id="title-roster-collapse-${yr}" class="hidden mt-2 p-2.5 bg-black/90 border border-emerald-800 rounded space-y-2 text-left font-mono">
                  <div>
                    <div class="text-[10px] font-bold text-amber-400 uppercase tracking-widest border-b border-amber-900/60 pb-0.5 mb-1">🌟 TITLE GAME STARTERS</div>
                    ${startersHtml}
                  </div>
                  ${rData.bench && rData.bench.length > 0 ? `
                  <div>
                    <div class="text-[10px] font-bold text-emerald-400 uppercase tracking-widest border-b border-emerald-900/60 pb-0.5 mb-1 mt-2">🛡️ BENCH ROSTER</div>
                    ${benchHtml}
                  </div>` : ''}
                  ${rData.draftedContributors && rData.draftedContributors.length > 0 ? `
                  <div>
                    <div class="text-[10px] font-bold text-amber-500/90 uppercase tracking-widest border-b border-amber-900/60 pb-0.5 mb-1 mt-2">🎯 DRAFTED RING RECIPIENTS</div>
                    ${draftedHtml}
                  </div>` : ''}
                </div>
              </div>
            `,
              pride: `
              <div class="mt-3 pt-2 border-t border-pink-200">
                <button onclick="toggleTitleRoster(${yr})" id="title-roster-btn-${yr}" class="w-full text-center py-1.5 px-2 bg-pink-50 hover:bg-pink-100 text-purple-950 border border-pink-300 rounded-xl text-[10px] font-bold tracking-wider uppercase transition-all shadow-sm">
                  💍 VIEW TITLE ROSTER &amp; RING CEREMONY (${rData.totalRingsAwarded || (rData.starters.length + rData.bench.length + rData.draftedContributors.length)} Rings) ▾
                </button>
                <div id="title-roster-collapse-${yr}" class="hidden mt-2 p-2.5 bg-white border border-pink-200 rounded-xl space-y-2 text-left font-sans shadow-sm">
                  <div>
                    <div class="text-[10px] font-bold text-amber-800 uppercase tracking-widest border-b border-pink-100 pb-0.5 mb-1">🌟 TITLE GAME STARTERS</div>
                    ${startersHtml}
                  </div>
                  ${rData.bench && rData.bench.length > 0 ? `
                  <div>
                    <div class="text-[10px] font-bold text-purple-900 uppercase tracking-widest border-b border-pink-100 pb-0.5 mb-1 mt-2">🛡️ BENCH ROSTER</div>
                    ${benchHtml}
                  </div>` : ''}
                  ${rData.draftedContributors && rData.draftedContributors.length > 0 ? `
                  <div>
                    <div class="text-[10px] font-bold text-amber-800 uppercase tracking-widest border-b border-pink-100 pb-0.5 mb-1 mt-2">🎯 DRAFTED RING RECIPIENTS</div>
                    ${draftedHtml}
                  </div>` : ''}
                </div>
              </div>
            `
            });
          }

          const sData = window.LEAGUE_DATA.seasonData && window.LEAGUE_DATA.seasonData[String(yr)];
          let champEffBadge = '';
          let scEffBadge = '';
          if (sData && sData.standings) {
            const cStanding = sData.standings.find(st => st.rank === 1 || st.ownerName === c.firstOwner);
            if (cStanding && cStanding.coachingEfficiency) {
              champEffBadge = pickMode({
                ftlm: `<span class="ml-1.5 px-1.5 py-0.5 bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule rounded-sm text-[10px] font-bold font-mono">${Number(cStanding.coachingEfficiency).toFixed(1)}% EFF</span>`,
                crt: `<span class="ml-1.5 px-1.5 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-600 rounded text-[10px] font-bold font-mono">🧠 ${Number(cStanding.coachingEfficiency).toFixed(1)}% EFF</span>`,
                pride: `<span class="ml-1.5 px-2 py-0.5 bg-pink-100 text-purple-900 border border-pink-300 rounded-full text-[10px] font-bold">🧠 ${Number(cStanding.coachingEfficiency).toFixed(1)}% EFF</span>`
              });
            }
            const scStanding = sData.standings.find(st => st.isScoringChamp || st.ownerName === c.scoringChampOwner);
            if (scStanding && scStanding.coachingEfficiency) {
              scEffBadge = pickMode({
                ftlm: `<span class="ml-1.5 px-1.5 py-0.5 bg-ftlm-greenTint text-ftlm-green border border-ftlm-greenRule rounded-sm text-[10px] font-bold font-mono">${Number(scStanding.coachingEfficiency).toFixed(1)}% EFF</span>`,
                crt: `<span class="ml-1.5 px-1.5 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-600 rounded text-[10px] font-bold font-mono">🧠 ${Number(scStanding.coachingEfficiency).toFixed(1)}% EFF</span>`,
                pride: `<span class="ml-1.5 px-2 py-0.5 bg-pink-100 text-purple-900 border border-pink-300 rounded-full text-[10px] font-bold">🧠 ${Number(scStanding.coachingEfficiency).toFixed(1)}% EFF</span>`
              });
            }
          }

          const div = document.createElement('div');
          div.className = pickMode({
            ftlm: 'bg-ftlm-cotton p-4 rounded-sm flex flex-col justify-between shadow-sm border border-ftlm-rule',
            crt: 'crt-box p-4 rounded flex flex-col justify-between shadow-md bg-black/60 border border-emerald-900',
            pride: 'crt-box p-4 rounded-2xl flex flex-col justify-between shadow-md bg-white border-2 border-pink-200'
          });

          div.innerHTML = pickMode({
            ftlm: `
            <div>
              <div class="flex items-center justify-between mb-3 border-b-2 border-ftlm-green pb-2">
                <span class="text-2xl font-editorial font-black text-ftlm-ink">${yr}</span>
                <span class="px-2 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-mono font-bold border border-ftlm-brassRule rounded-sm text-[10px]">Season ${yr}</span>
              </div>

              <!-- 1st Place / ${config.cupName} Champion -->
              <div class="mb-3 p-3 bg-ftlm-greenTint border border-ftlm-greenRule rounded-sm">
                <span class="text-[10px] uppercase font-bold text-ftlm-green block font-mono">🥇 ${config.cupName} CHAMPION</span>
                <span class="text-base font-editorial font-bold text-ftlm-ink block mt-0.5">${c.firstTeam}</span>
                <div class="flex items-center mt-1">
                  <span class="text-xs text-ftlm-muted font-bold">[${c.firstOwner}]</span>
                  ${champEffBadge}
                </div>
                <button type="button" onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.firstOwner || '').replace(/'/g, "\\'")}', '${(c.secondOwner || '').replace(/'/g, "\\'")}')" class="mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 px-2 bg-ftlm-green hover:bg-ftlm-greenHover text-ftlm-cotton border border-ftlm-green rounded-sm text-[10px] font-mono font-bold tracking-wider uppercase transition-colors cursor-pointer">
                  JUMP TO TITLE GAME ➔
                </button>
              </div>

              <!-- 2nd and 3rd Podium Finishers -->
              <div class="space-y-1.5 text-xs border-t border-b border-ftlm-rowRule py-2.5 my-2 text-ftlm-ink font-mono">
                <div class="flex justify-between items-center group cursor-pointer hover:text-ftlm-green" onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.firstOwner || '').replace(/'/g, "\\'")}', '${(c.secondOwner || '').replace(/'/g, "\\'")}')" title="Jump to Title Game Matchup">
                  <span class="text-ftlm-slate font-bold">🥈 2nd Place:</span>
                  <span class="font-bold text-ftlm-ink">${c.secondTeam} <span class="text-[10px] text-ftlm-muted font-normal">[${c.secondOwner}]</span> <span class="text-[9px] text-ftlm-green opacity-0 group-hover:opacity-100 transition-opacity">Box ➔</span></span>
                </div>
                <div class="flex justify-between items-center ${c.thirdOwner ? 'group cursor-pointer hover:text-ftlm-green' : ''}" ${c.thirdOwner ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.thirdOwner || '').replace(/'/g, "\\'")}', '${(c.fourthOwner || '').replace(/'/g, "\\'")}')" title="Jump to 3rd Place Matchup"` : ''}>
                  <span class="text-ftlm-brass font-bold">🥉 3rd Place:</span>
                  <span class="font-bold text-ftlm-ink">${c.thirdTeam} <span class="text-[10px] text-ftlm-muted font-normal">[${c.thirdOwner}]</span> ${c.thirdOwner ? '<span class="text-[9px] text-ftlm-green opacity-0 group-hover:opacity-100 transition-opacity">Box ➔</span>' : ''}</span>
                </div>
              </div>

              <!-- Regular Season Scoring Champion (Below the Podium) -->
              <div class="mt-2.5 p-2.5 bg-ftlm-sheet border border-ftlm-rule rounded-sm text-xs flex items-center justify-between font-mono">
                <div>
                  <span class="text-[10px] font-bold text-ftlm-brass block uppercase">SCORING CHAMPION</span>
                  <div class="flex items-center mt-0.5">
                    <span class="font-bold text-ftlm-ink text-xs">${scTeam} <span class="text-[10px] text-ftlm-muted font-normal">[${scOwner}]</span></span>
                    ${scEffBadge}
                  </div>
                </div>
                <span class="font-mono font-black text-ftlm-green text-sm">${scPF} pts</span>
              </div>

              <!-- Championship Title Roster -->
              ${rosterHtml}
            </div>
          `,
            crt: `
            <div>
              <div class="flex items-center justify-between mb-3 border-b border-emerald-900 pb-2">
                <span class="text-2xl font-black text-emerald-300 crt-glow">${yr}</span>
                <span class="px-2 py-0.5 bg-amber-950 text-amber-300 font-bold border border-amber-600 rounded text-[10px]">🏆 Season ${yr}</span>
              </div>

              <!-- 1st Place / ${config.cupName} Champion -->
              <div class="mb-3 p-3 bg-emerald-950/80 border border-emerald-500 rounded">
                <span class="text-[10px] uppercase font-bold text-amber-400 block font-mono">🥇 ${config.cupName} CHAMPION</span>
                <span class="text-base font-black text-emerald-300 crt-glow block mt-0.5">${c.firstTeam}</span>
                <div class="flex items-center mt-1">
                  <span class="text-xs text-emerald-400 font-bold">[${c.firstOwner}]</span>
                  ${champEffBadge}
                </div>
                <button type="button" onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.firstOwner || '').replace(/'/g, "\\'")}', '${(c.secondOwner || '').replace(/'/g, "\\'")}')" class="mt-2 w-full flex items-center justify-center gap-1.5 py-1 px-2 bg-emerald-900/60 hover:bg-emerald-800 text-amber-300 border border-amber-500/50 hover:border-amber-400 rounded text-[10px] font-bold tracking-wider uppercase transition-all shadow-sm cursor-pointer">
                  🏆 JUMP TO TITLE GAME ➔
                </button>
              </div>

              <!-- 2nd and 3rd Podium Finishers -->
              <div class="space-y-1.5 text-xs border-t border-b border-emerald-900 py-2.5 my-2 text-emerald-400 font-mono">
                <div class="flex justify-between items-center group cursor-pointer hover:text-emerald-200" onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.firstOwner || '').replace(/'/g, "\\'")}', '${(c.secondOwner || '').replace(/'/g, "\\'")}')" title="Jump to Title Game Matchup">
                  <span class="text-slate-300 font-bold">🥈 2nd Place:</span>
                  <span class="font-bold text-emerald-300">${c.secondTeam} <span class="text-[10px] text-emerald-500 font-normal">[${c.secondOwner}]</span> <span class="text-[9px] text-amber-400 opacity-0 group-hover:opacity-100 transition-opacity">📋 Box ➔</span></span>
                </div>
                <div class="flex justify-between items-center ${c.thirdOwner ? 'group cursor-pointer hover:text-emerald-200' : ''}" ${c.thirdOwner ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.thirdOwner || '').replace(/'/g, "\\'")}', '${(c.fourthOwner || '').replace(/'/g, "\\'")}')" title="Jump to 3rd Place Matchup"` : ''}>
                  <span class="text-amber-600 font-bold">🥉 3rd Place:</span>
                  <span class="font-bold text-emerald-300">${c.thirdTeam} <span class="text-[10px] text-emerald-500 font-normal">[${c.thirdOwner}]</span> ${c.thirdOwner ? '<span class="text-[9px] text-amber-400 opacity-0 group-hover:opacity-100 transition-opacity">📋 Box ➔</span>' : ''}</span>
                </div>
              </div>

              <!-- Regular Season Scoring Champion (Below the Podium) -->
              <div class="mt-2.5 p-2.5 bg-black border border-emerald-800 rounded text-xs flex items-center justify-between font-mono">
                <div>
                  <span class="text-[10px] font-extrabold text-emerald-400 block">🎯 SCORING CHAMPION</span>
                  <div class="flex items-center mt-0.5">
                    <span class="font-bold text-emerald-300 text-xs">${scTeam} <span class="text-[10px] text-emerald-500 font-normal">[${scOwner}]</span></span>
                    ${scEffBadge}
                  </div>
                </div>
                <span class="font-mono font-black text-emerald-300 text-sm crt-glow">${scPF} pts</span>
              </div>

              <!-- Championship Title Roster -->
              ${rosterHtml}
            </div>
          `,
            pride: `
            <div>
              <div class="flex items-center justify-between mb-3 border-b-2 border-pink-100 pb-2">
                <span class="text-2xl font-black font-fredoka rainbow-text">${yr}</span>
                <span class="px-2.5 py-0.5 bg-amber-100 text-amber-900 font-bold border border-amber-300 rounded-full text-[10px]">🏆 Season ${yr}</span>
              </div>

              <!-- 1st Place / ${config.cupName} Champion -->
              <div class="mb-3 p-3 bg-amber-50/90 border-2 border-amber-300 rounded-xl">
                <span class="text-[10px] uppercase font-bold text-amber-800 block">🥇 ${config.cupName} CHAMPION</span>
                <span class="text-base font-black text-purple-950 block mt-0.5">${c.firstTeam}</span>
                <div class="flex items-center mt-1">
                  <span class="text-xs text-pink-600 font-bold">[${c.firstOwner}]</span>
                  ${champEffBadge}
                </div>
                <button type="button" onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.firstOwner || '').replace(/'/g, "\\'")}', '${(c.secondOwner || '').replace(/'/g, "\\'")}')" class="mt-2 w-full flex items-center justify-center gap-1.5 py-1 px-2.5 bg-amber-200/80 hover:bg-amber-300 text-amber-950 border border-amber-400 rounded-lg text-[10px] font-bold tracking-wider uppercase transition-all shadow-sm cursor-pointer">
                  🏆 JUMP TO TITLE GAME ➔
                </button>
              </div>

              <!-- 2nd and 3rd Podium Finishers -->
              <div class="space-y-1.5 text-xs border-t border-b border-pink-100 py-2.5 my-2 text-purple-950">
                <div class="flex justify-between items-center group cursor-pointer hover:text-purple-700" onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.firstOwner || '').replace(/'/g, "\\'")}', '${(c.secondOwner || '').replace(/'/g, "\\'")}')" title="Jump to Title Game Matchup">
                  <span class="text-slate-600 font-bold">🥈 2nd Place:</span>
                  <span class="font-bold text-purple-950">${c.secondTeam} <span class="text-[10px] text-pink-600 font-normal">[${c.secondOwner}]</span> <span class="text-[9px] text-pink-600 opacity-0 group-hover:opacity-100 transition-opacity">📋 Box ➔</span></span>
                </div>
                <div class="flex justify-between items-center ${c.thirdOwner ? 'group cursor-pointer hover:text-purple-700' : ''}" ${c.thirdOwner ? `onclick="event.stopPropagation(); window.jumpToMatchup(${yr}, ${titleWk}, '${(c.thirdOwner || '').replace(/'/g, "\\'")}', '${(c.fourthOwner || '').replace(/'/g, "\\'")}')" title="Jump to 3rd Place Matchup"` : ''}>
                  <span class="text-amber-800 font-bold">🥉 3rd Place:</span>
                  <span class="font-bold text-purple-950">${c.thirdTeam} <span class="text-[10px] text-pink-600 font-normal">[${c.thirdOwner}]</span> ${c.thirdOwner ? '<span class="text-[9px] text-pink-600 opacity-0 group-hover:opacity-100 transition-opacity">📋 Box ➔</span>' : ''}</span>
                </div>
              </div>

              <!-- Regular Season Scoring Champion (Below the Podium) -->
              <div class="mt-2.5 p-2.5 bg-pink-50/80 border border-pink-300 rounded-xl text-xs flex items-center justify-between">
                <div>
                  <span class="text-[10px] font-extrabold text-pink-700 block">🎯 SCORING CHAMPION</span>
                  <div class="flex items-center mt-0.5">
                    <span class="font-bold text-purple-950 text-xs">${scTeam} <span class="text-[10px] text-pink-600 font-normal">[${scOwner}]</span></span>
                    ${scEffBadge}
                  </div>
                </div>
                <span class="font-mono font-black text-pink-700 text-sm">${scPF} pts</span>
              </div>

              <!-- Championship Title Roster -->
              ${rosterHtml}
            </div>
          `
          });
          grid.appendChild(div);
        });
      }

      // Render All-Time Player Rings Leaderboard in Champs Tab
      const ringsGrid = document.getElementById('champs-player-rings-grid');
      if (ringsGrid) {
        ringsGrid.innerHTML = '';
        const topRingWinners = (window.LEAGUE_DATA.allTimePlayerRings || []).slice(0, 12);
        topRingWinners.forEach((item, idx) => {
          const div = document.createElement('div');
          div.className = pickMode({
            ftlm: 'bg-ftlm-cotton p-3 rounded-sm text-left tooltip-trigger cursor-pointer border border-ftlm-rule hover:border-ftlm-brassRule transition-colors shadow-sm',
            crt: 'crt-box p-3 rounded text-left tooltip-trigger cursor-pointer hover:border-amber-400 transition-all shadow-md bg-black/80',
            pride: 'crt-box p-3 rounded-2xl text-left tooltip-trigger cursor-pointer hover:border-amber-400 transition-all shadow-md bg-white border-2 border-pink-200'
          });

          const ringBadgeHtml = getPlayerRingBadgeHtml(item.player);
          const yearsListStr = item.rings.map(r => `${r.year}`).join(', ');

          div.innerHTML = pickMode({
            ftlm: `
            <div class="flex items-center justify-between border-b border-ftlm-rowRule pb-1 mb-1.5">
              <span class="text-[11px] font-bold text-ftlm-ink font-mono">#${idx + 1} ${item.player}</span>
              <span class="px-1.5 py-0.5 bg-ftlm-brassTint text-ftlm-brass font-black border border-ftlm-brassRule rounded-sm text-xs font-mono">💍 ${item.ringsCount}</span>
            </div>
            <p class="text-[11px] text-ftlm-green font-bold truncate">${item.rings[0].role} (${item.rings[0].year})</p>
            <p class="text-[10px] text-ftlm-muted italic mt-0.5 truncate">Championships: ${yearsListStr}</p>
            ${ringBadgeHtml}
          `,
            crt: `
            <div class="flex items-center justify-between border-b border-emerald-900 pb-1 mb-1.5">
              <span class="text-[11px] font-bold text-amber-400 font-mono">#${idx + 1} ${item.player}</span>
              <span class="px-1.5 py-0.5 bg-amber-950 text-amber-300 font-black border border-amber-600 rounded text-xs">💍 ${item.ringsCount}</span>
            </div>
            <p class="text-[11px] text-emerald-300 font-bold truncate">${item.rings[0].role} (${item.rings[0].year})</p>
            <p class="text-[10px] text-emerald-500 italic mt-0.5 truncate">Championships: ${yearsListStr}</p>
            ${ringBadgeHtml}
          `,
            pride: `
            <div class="flex items-center justify-between border-b border-pink-100 pb-1 mb-1.5">
              <span class="text-[11px] font-bold text-purple-950 font-sans">#${idx + 1} ${item.player}</span>
              <span class="px-1.5 py-0.5 bg-amber-100 text-amber-900 font-black border border-amber-300 rounded-lg text-xs">💍 ${item.ringsCount}</span>
            </div>
            <p class="text-[11px] text-pink-700 font-bold truncate">${item.rings[0].role} (${item.rings[0].year})</p>
            <p class="text-[10px] text-purple-700 italic mt-0.5 truncate">Championships: ${yearsListStr}</p>
            ${ringBadgeHtml}
          `
          });
          ringsGrid.appendChild(div);
        });
      }

      // Populate Playoff Single-Game & Streak Record Cards at bottom of Champs Tab
      if (statGrid) {
        const topApex = getStatCardTop5('juggernaut', 'playoffs')[0];
        const topPotato = getStatCardTop5('featherweight', 'playoffs')[0];
        const topMass = getStatCardTop5('cakewalk', 'playoffs')[0];
        const topNail = getStatCardTop5('nailbiter', 'playoffs')[0];
        const topGut = getStatCardTop5('gutpunch', 'playoffs')[0];
        const topCrim = getStatCardTop5('criminal', 'playoffs')[0];
        const topVic = getStatCardTop5('victoryLap', 'playoffs')[0];
        const topDump = getStatCardTop5('dumpsterFire', 'playoffs')[0];

        const cardDefs = [
          { title: 'APEX PREDATOR', key: 'juggernaut', subtitle: 'Highest playoff score', data: topApex ? { val: topApex.valStr, owner: topApex.owner, team: topApex.team, sub: topApex.sub, year: topApex.year, week: topApex.week, homeOwner: topApex.homeOwner, awayOwner: topApex.awayOwner } : null },
          { title: 'POTATO BOWL', key: 'featherweight', subtitle: 'Lowest playoff score', data: topPotato ? { val: topPotato.valStr, owner: topPotato.owner, team: topPotato.team, sub: topPotato.sub, year: topPotato.year, week: topPotato.week, homeOwner: topPotato.homeOwner, awayOwner: topPotato.awayOwner } : null },
          { title: 'MASSACRE', key: 'cakewalk', subtitle: 'Largest playoff blowout', data: topMass ? { val: topMass.valStr, owner: topMass.owner, team: topMass.team, sub: topMass.sub, year: topMass.year, week: topMass.week, homeOwner: topMass.homeOwner, awayOwner: topMass.awayOwner } : null },
          { title: 'NAILBITER', key: 'nailbiter', subtitle: 'Closest playoff win', data: topNail ? { val: topNail.valStr, owner: topNail.owner, team: topNail.team, sub: topNail.sub, year: topNail.year, week: topNail.week, homeOwner: topNail.homeOwner, awayOwner: topNail.awayOwner } : null },
          { title: 'GUT PUNCH', key: 'gutpunch', subtitle: 'Highest losing playoff score', data: topGut ? { val: topGut.valStr, owner: topGut.owner, team: topGut.team, sub: topGut.sub, year: topGut.year, week: topGut.week, homeOwner: topGut.homeOwner, awayOwner: topGut.awayOwner } : null },
          { title: 'CRIMINAL', key: 'criminal', subtitle: 'Low score in playoff win', data: topCrim ? { val: topCrim.valStr, owner: topCrim.owner, team: topCrim.team, sub: topCrim.sub, year: topCrim.year, week: topCrim.week, homeOwner: topCrim.homeOwner, awayOwner: topCrim.awayOwner } : null },
          { title: 'VICTORY LAP', key: 'victoryLap', subtitle: 'Playoff make streak', data: topVic ? { val: topVic.valStr, owner: topVic.owner, team: topVic.team, sub: topVic.sub } : null },
          { title: 'DUMPSTER FIRE', key: 'dumpsterFire', subtitle: 'Playoff drought streak', data: topDump ? { val: topDump.valStr, owner: topDump.owner, team: topDump.team, sub: topDump.sub } : null }
        ];

        cardDefs.forEach((card, idx) => {
          const div = document.createElement('div');
          div.className = pickMode({
            ftlm: 'bg-ftlm-cotton p-3 rounded-sm text-center tooltip-trigger cursor-pointer border border-ftlm-rule hover:border-ftlm-green transition-colors shadow-sm',
            crt: 'crt-box p-3 rounded text-center tooltip-trigger cursor-pointer hover:border-emerald-400 transition-all shadow-md',
            pride: 'crt-box p-3 rounded text-center tooltip-trigger cursor-pointer hover:border-pink-400 transition-all shadow-md'
          });
          const rowPopDir = idx < 4 ? ' tooltip-content-bottom' : '';
          const val = card.data ? card.data.val : '-';
          const team = card.data ? card.data.team : '-';
          const owner = card.data ? card.data.owner : '-';
          const sub = card.data ? card.data.sub : '';

          if (card.data && card.data.year && card.data.week) {
            div.onclick = (e) => {
              if (e.target.closest('.tooltip-content')) return;
              window.jumpToMatchup && window.jumpToMatchup(card.data.year, card.data.week, card.data.homeOwner, card.data.awayOwner);
            };
            div.title = `Click to jump to ${card.data.year} Week ${card.data.week} Playoff Matchup`;
          }

          let popoverHtml = buildStatCardTop5Popover(card.title, card.key, 'playoffs', rowPopDir);
          if (idx % 4 >= 2) {
            popoverHtml = popoverHtml.replace('tooltip-content', 'tooltip-content tooltip-content-right');
          } else if (idx % 4 === 0) {
            popoverHtml = popoverHtml.replace('tooltip-content', 'tooltip-content tooltip-content-left');
          }

          div.innerHTML = pickMode({
            ftlm: `
            <div class="text-[11px] font-bold text-ftlm-green border-b border-ftlm-rowRule pb-1 mb-2 flex items-center justify-between font-mono">
              <span>${card.title}</span>
              <span class="text-[9px] text-ftlm-brass font-normal">${card.data && card.data.year ? 'Click to Jump ➔' : 'Top 5'}</span>
            </div>
            <p class="text-xl font-black font-mono text-ftlm-ink">${val}</p>
            <p class="text-xs font-bold text-ftlm-ink truncate mt-1">${team} <span class="text-[10px] text-ftlm-muted font-normal">[${owner}]</span></p>
            <p class="text-[10px] text-ftlm-muted italic mt-0.5 truncate">${sub}</p>
            ${popoverHtml}
          `,
            crt: `
            <div class="text-[11px] font-bold text-emerald-400 border-b border-emerald-900 pb-1 mb-2 flex items-center justify-between font-mono">
              <span>&gt; ${card.title}</span>
              <span class="text-[9px] text-emerald-600 font-normal">${card.data && card.data.year ? 'Click to Jump 📋' : 'Top 5 🔍'}</span>
            </div>
            <p class="text-xl font-black text-emerald-300 crt-glow">${val}</p>
            <p class="text-xs font-bold text-emerald-400 truncate mt-1">${team} <span class="text-[10px] text-emerald-600 font-normal">[${owner}]</span></p>
            <p class="text-[10px] text-emerald-500 italic mt-0.5 truncate">${sub}</p>
            ${popoverHtml}
          `,
            pride: `
            <div class="text-[11px] font-bold text-pink-600 border-b border-pink-200 pb-1 mb-2 flex items-center justify-between">
              <span>${card.title}</span>
              <span class="text-[9px] text-purple-700 font-normal">${card.data && card.data.year ? 'Click to Jump 📋' : 'Hover Top 5 🔍'}</span>
            </div>
            <p class="text-xl font-black text-pink-700 crt-glow-pink-pink">${val}</p>
            <p class="text-xs font-bold text-purple-900 truncate mt-1">${team} <span class="text-[10px] text-pink-600 font-normal">[${owner}]</span></p>
            <p class="text-[10px] text-pink-600 italic mt-0.5 truncate">${sub}</p>
            ${popoverHtml}
          `
          });
          statGrid.appendChild(div);
        });
      }
    }

        // TAB 5: TEAMS / FRANCHISE PROFILES
    // TAB 5: TEAMS / FRANCHISE PROFILES
    let currentFranchiseOwner = null;

    function initTeamOwnerSelect() {
      const btnContainer = document.getElementById('team-owner-buttons');
      const leagueData = window.LEAGUE_DATA;
      let owners = (leagueData.allTimeStandings || [])
        .map(s => s.ownerName)
        .filter(o => !isOneYearManager(o));
      owners.sort();

      if (!currentFranchiseOwner || !owners.includes(currentFranchiseOwner)) {
        currentFranchiseOwner = owners[0] || (isPride ? 'Trace Bakulich' : 'Dylan');
      }

      if (btnContainer) {
        btnContainer.innerHTML = owners.map(o => {
          const isActive = o === currentFranchiseOwner;
          const activeClass = pickMode({
            ftlm: 'bg-ftlm-green border-ftlm-green text-ftlm-cotton font-mono font-bold shadow-sm',
            crt: 'bg-emerald-950 border-emerald-400 text-emerald-300 font-extrabold shadow-[0_0_8px_rgba(0,255,102,0.3)]',
            pride: 'bg-pink-100/90 border-pink-400 text-pink-700 font-black shadow-sm font-fredoka'
          });
          const inactiveClass = pickMode({
            ftlm: 'bg-ftlm-cotton border-ftlm-rule text-ftlm-ink hover:border-ftlm-green hover:text-ftlm-green font-mono font-semibold',
            crt: 'bg-black/80 border-emerald-900 text-emerald-600 hover:border-emerald-700 hover:text-emerald-400 font-bold',
            pride: 'bg-white border-pink-200 text-purple-700 hover:border-purple-300 hover:text-pink-600 font-bold font-fredoka'
          });
          const radiusClass = pickMode({ ftlm: 'rounded-sm', crt: 'rounded', pride: 'rounded-xl' });
          return `<button type="button" data-owner="${encodeURIComponent(o)}" onclick="selectFranchiseByName(decodeURIComponent(this.getAttribute('data-owner')))" class="px-3 py-1.5 text-xs ${radiusClass} border transition-all ${isActive ? activeClass : inactiveClass}">${o}</button>`;
        }).join('');
      }

      renderFranchiseProfile();
    }

    function selectFranchiseByName(owner) {
      if (isOneYearManager(owner)) return;
      currentFranchiseOwner = owner;
      switchTab('teams');
      initTeamOwnerSelect();
    }

    function selectManagerProfile(ownerName) {
      selectFranchiseByName(ownerName);
    }

    function renderFranchiseProfile() {
      const owner = currentFranchiseOwner;
      const card = document.getElementById('franchise-profile-card');
      if (!owner || !card) return;

      card.innerHTML = buildFranchiseProfileHtml({
        owner,
        allTimeStandings: window.LEAGUE_DATA.allTimeStandings,
        seasons: window.LEAGUE_DATA.seasons,
        seasonData: window.LEAGUE_DATA.seasonData,
        draftProfiles: window.LEAGUE_DATA.draftProfiles || {},
        championships: window.LEAGUE_DATA.championships || [],
        theme: theme,
        allMatchups: window.LEAGUE_DATA.allMatchups || []
      });

      let availableDraftYears = [];
      window.LEAGUE_DATA.seasons.forEach(yr => {
        if (!isConcludedSeason(yr, window.LEAGUE_DATA.seasonData, window.LEAGUE_DATA.championships)) return;
        const sData = window.LEAGUE_DATA.seasonData[yr];
        if (sData && sData.draftPicks && sData.draftPicks.some(p => p.ownerName === owner && p.player && p.player !== 'Empty / Bye')) {
          availableDraftYears.push(yr);
        }
      });
      availableDraftYears.sort((a, b) => b - a);

      if (availableDraftYears.length > 0) {
        window.renderFranchiseDraftYear(owner, availableDraftYears[0]);
      }
    }

    window.renderFranchiseDraftYear = function(owner, forcedYear) {
      const container = document.getElementById('franchise-draft-picks-container');
      if (!container || !forcedYear) return;

      // Update button active classes
      document.querySelectorAll('.franchise-draft-year-btn').forEach(btn => {
        btn.className = isCrt
          ? 'franchise-draft-year-btn px-2.5 py-1 text-xs rounded border transition-all bg-black border-emerald-900 text-emerald-600 hover:border-emerald-700 hover:text-emerald-400 font-bold'
          : 'franchise-draft-year-btn px-2.5 py-1 text-xs rounded-xl border transition-all bg-white border-pink-200 text-purple-700 hover:border-purple-300 hover:text-pink-600 font-bold font-fredoka';
      });
      const activeBtn = document.getElementById(`btn-franchise-draft-${forcedYear}`);
      if (activeBtn) {
        activeBtn.className = isCrt
          ? 'franchise-draft-year-btn px-2.5 py-1 text-xs rounded border transition-all bg-emerald-950 border-emerald-400 text-emerald-300 font-extrabold shadow-[0_0_6px_rgba(0,255,102,0.3)]'
          : 'franchise-draft-year-btn px-2.5 py-1 text-xs rounded-xl border transition-all bg-pink-100/90 border-pink-400 text-pink-700 font-black shadow-sm font-fredoka';
      }

      const sData = window.LEAGUE_DATA.seasonData[forcedYear];
      if (!sData || !sData.draftPicks) {
        container.innerHTML = isCrt
          ? `<div class="p-4 text-center text-xs text-emerald-500 font-mono">No draft records found for ${forcedYear}.</div>`
          : `<div class="p-4 text-center text-xs text-purple-600 font-sans">No draft records found for ${forcedYear}.</div>`;
        return;
      }

      const ownerPicks = sData.draftPicks
        .filter(p => p.ownerName === owner && p.player && p.player !== 'Empty / Bye')
        .sort((a, b) => (a.overallPick || 0) - (b.overallPick || 0));

      if (ownerPicks.length === 0) {
        container.innerHTML = isCrt
          ? `<div class="p-4 text-center text-xs text-emerald-500 font-mono">No draft picks recorded for ${owner} in ${forcedYear}.</div>`
          : `<div class="p-4 text-center text-xs text-purple-600 font-sans">No draft picks recorded for ${owner} in ${forcedYear}.</div>`;
        return;
      }

      let pickRows = ownerPicks.map(p => {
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

      container.innerHTML = isCrt ? `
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
    };


    // TAB 6: DRAFT ORDER PAGE
    function initDraftTab() {
      const container = document.getElementById('draft-season-selector');
      if (!container) return;
      container.innerHTML = '';
      const availableDraftYears = Array.from(new Set([
        ...Object.keys(window.LEAGUE_DATA.draftOrders).map(Number),
        ...window.LEAGUE_DATA.seasons.map(Number)
      ])).sort((a, b) => b - a);

      availableDraftYears.forEach(yr => {
        const btn = document.createElement('button');
        btn.id = `btn-draft-${yr}`;
        btn.onclick = () => selectDraftSeason(yr);
        btn.className = isCrt
          ? `px-2.5 py-1 text-xs font-bold transition-all border ${yr === currentDraftSeason ? 'bg-emerald-900 text-emerald-300 border-emerald-400' : 'bg-black text-emerald-600 border-emerald-900 hover:border-emerald-700'}`
          : `px-2.5 py-1 text-xs font-bold transition-all border ${yr === currentDraftSeason ? 'bg-pink-100/90 text-pink-700 border-pink-400' : 'bg-white text-purple-700 border-pink-200 hover:border-purple-200'}`;
        btn.innerText = yr;
        container.appendChild(btn);
      });

      renderDraftPage();
    }

    function selectDraftSeason(yr) {
      currentDraftSeason = yr;
      document.querySelectorAll('#draft-season-selector button').forEach(btn => {
        btn.className = isCrt
          ? 'px-2.5 py-1 text-xs font-bold transition-all border bg-black text-emerald-600 border-emerald-900 hover:border-emerald-700'
          : 'px-2.5 py-1 text-xs font-bold transition-all border bg-white text-purple-700 border-pink-200 hover:border-purple-200';
      });
      const activeBtn = document.getElementById(`btn-draft-${yr}`);
      if (activeBtn) {
        activeBtn.className = isCrt
          ? 'px-2.5 py-1 text-xs font-bold transition-all border bg-emerald-900 text-emerald-300 border-emerald-400'
          : 'px-2.5 py-1 text-xs font-bold transition-all border bg-pink-100/90 text-pink-700 border-pink-400';
      }
      renderDraftPage();
    }

    function renderDraftPage() {
      const tbody = document.getElementById('draft-table-body');
      const title = document.getElementById('draft-table-title') || document.getElementById('draft-order-title');
      const grid = document.getElementById('draft-insights-grid');
      if (!tbody || !title || !grid) return;

      tbody.innerHTML = ''; grid.innerHTML = '';
      title.innerText = `${currentDraftSeason} Official Draft Order`;

      const yrInt = parseInt(currentDraftSeason);
      let draftList = window.LEAGUE_DATA.draftOrders ? window.LEAGUE_DATA.draftOrders[currentDraftSeason] : null;
      const champ = window.LEAGUE_DATA.championships.find(c => c.seasonYear === yrInt);

      if (!draftList) {
        if (yrInt === 2018 && window.LEAGUE_DATA.seasonData['2018']) {
          const sStandings = window.LEAGUE_DATA.seasonData['2018'].standings || [];
          const picksR1 = window.LEAGUE_DATA.seasonData['2018'].draftPicks ? window.LEAGUE_DATA.seasonData['2018'].draftPicks.slice(0, 10) : [];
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
      }

      if (!draftList || draftList.length === 0) {
        grid.innerHTML = isCrt ? `
          <div class="crt-box p-3 rounded col-span-1 sm:col-span-3 text-center">
            <span class="text-[10px] uppercase font-bold text-amber-400 block">⚠️ ${currentDraftSeason} DRAFT LOG PENDING</span>
            <span class="text-xs text-emerald-500 block mt-1">Official standings & matchup history intact.</span>
          </div>
        ` : `
          <div class="crt-box p-3 rounded-2xl col-span-1 sm:col-span-3 text-center bg-white border-2 border-pink-200">
            <span class="text-[10px] uppercase font-bold text-amber-800 block">⚠️ ${currentDraftSeason} DRAFT LOG PENDING</span>
            <span class="text-xs text-purple-700 block mt-1">Official standings & matchup history intact.</span>
          </div>
        `;
        renderPlayerDraftPicks();
        return;
      }

      const prevYear = yrInt - 1;

      let champDraftPick = '-';
      if (champ) {
        const champPickObj = draftList.find(d => d.ownerName === champ.firstOwner);
        if (champPickObj) {
          champDraftPick = `Pick #${champPickObj.pick} (${champ.firstOwner})`;
        } else {
          champDraftPick = `${champ.firstOwner} (${champ.firstTeam})`;
        }
      }

      const rData = (window.LEAGUE_DATA.championshipRosters || {})[currentDraftSeason] || null;

      let titleProvenanceHtml = '';
      if (rData && champ) {
        const startersItems = rData.starters.map(s => {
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

        const benchItems = rData.bench.map(b => {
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

        const draftedItems = rData.draftedContributors.map(d => {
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

        titleProvenanceHtml = isCrt ? `
          <div class="mt-3 p-3 bg-black/90 border-2 border-emerald-600 rounded text-left font-mono">
            <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-emerald-800 pb-2 mb-3 gap-1">
              <div>
                <div class="text-[10px] font-bold text-amber-400 tracking-widest uppercase">&gt;_ CHAMPION TITLE ROSTER &amp; DRAFT PROVENANCE</div>
                <div class="text-sm font-black text-emerald-300 crt-glow">🏆 ${champ.firstTeam} <span class="text-xs text-emerald-400 font-normal">[${champ.firstOwner}]</span></div>
              </div>
              <span class="px-2 py-0.5 bg-amber-950 text-amber-300 font-bold border border-amber-600 rounded text-xs">${rData.totalRingsAwarded || (rData.starters.length + rData.bench.length + rData.draftedContributors.length)} Championship Rings Awarded</span>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <!-- Starters -->
              <div class="bg-[#030e06] p-2.5 rounded border border-emerald-800">
                <div class="text-[10px] font-black text-amber-400 uppercase tracking-wider border-b border-amber-900/60 pb-1 mb-1.5 flex items-center justify-between">
                  <span>🌟 TITLE GAME STARTERS</span>
                  <span class="text-[9px] text-emerald-400">${rData.starters.length} Players</span>
                </div>
                ${startersItems}
              </div>

              <!-- Bench -->
              <div class="bg-[#030e06] p-2.5 rounded border border-emerald-800">
                <div class="text-[10px] font-black text-emerald-400 uppercase tracking-wider border-b border-emerald-900/60 pb-1 mb-1.5 flex items-center justify-between">
                  <span>🛡️ BENCH ROSTER</span>
                  <span class="text-[9px] text-emerald-400">${rData.bench.length} Players</span>
                </div>
                ${benchItems}
              </div>

              <!-- Drafted Contributors -->
              <div class="bg-[#030e06] p-2.5 rounded border border-emerald-800">
                <div class="text-[10px] font-black text-amber-500 uppercase tracking-wider border-b border-amber-900/60 pb-1 mb-1.5 flex items-center justify-between">
                  <span>🎯 DRAFTED NO LONGER ON TEAM</span>
                  <span class="text-[9px] text-amber-400">${rData.draftedContributors.length} Players</span>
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
              <span class="px-2.5 py-0.5 bg-amber-100 text-amber-900 font-bold border border-amber-300 rounded-full text-xs">${rData.totalRingsAwarded || (rData.starters.length + rData.bench.length + rData.draftedContributors.length)} Championship Rings Awarded</span>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
              <!-- Starters -->
              <div class="bg-pink-50/60 p-2.5 rounded-xl border border-pink-200">
                <div class="text-[10px] font-black text-amber-800 uppercase tracking-wider border-b border-pink-200 pb-1 mb-1.5 flex items-center justify-between">
                  <span>🌟 TITLE GAME STARTERS</span>
                  <span class="text-[9px] text-pink-700 font-bold">${rData.starters.length} Players</span>
                </div>
                ${startersItems}
              </div>

              <!-- Bench -->
              <div class="bg-pink-50/60 p-2.5 rounded-xl border border-pink-200">
                <div class="text-[10px] font-black text-purple-900 uppercase tracking-wider border-b border-pink-200 pb-1 mb-1.5 flex items-center justify-between">
                  <span>🛡️ BENCH ROSTER</span>
                  <span class="text-[9px] text-pink-700 font-bold">${rData.bench.length} Players</span>
                </div>
                ${benchItems}
              </div>

              <!-- Drafted Contributors -->
              <div class="bg-pink-50/60 p-2.5 rounded-xl border border-pink-200">
                <div class="text-[10px] font-black text-amber-800 uppercase tracking-wider border-b border-pink-200 pb-1 mb-1.5 flex items-center justify-between">
                  <span>🎯 DRAFTED NO LONGER ON TEAM</span>
                  <span class="text-[9px] text-amber-800 font-bold">${rData.draftedContributors.length} Players</span>
                </div>
                ${draftedItems}
              </div>
            </div>
          </div>
        `;
      }

      grid.innerHTML = isCrt ? `
        <div class="crt-box p-4 rounded text-center col-span-1 sm:col-span-3">
          <span class="text-xs uppercase font-extrabold text-amber-400 tracking-wider block font-mono">🏆 CHAMPION DRAFT SLOT</span>
          <span class="text-lg font-black text-emerald-300 crt-glow block mt-1">${champDraftPick}</span>
          <span class="text-xs text-emerald-400 italic">${currentDraftSeason} ${config.cupName} Winner (${champ ? champ.firstTeam : ''})</span>
          ${titleProvenanceHtml}
        </div>
      ` : `
        <div class="crt-box p-4 rounded-2xl text-center col-span-1 sm:col-span-3 bg-white border-2 border-pink-200 shadow-sm">
          <span class="text-xs uppercase font-black text-amber-800 tracking-wider block font-fredoka">🏆 CHAMPION DRAFT SLOT</span>
          <span class="text-lg font-black text-purple-950 block mt-1">${champDraftPick}</span>
          <span class="text-xs text-pink-600 font-bold italic">${currentDraftSeason} ${config.cupName} Winner (${champ ? champ.firstTeam : ''})</span>
          ${titleProvenanceHtml}
        </div>
      `;

      draftList.forEach(item => {
        const tr = document.createElement('tr');
        tr.className = isCrt
          ? 'border-b border-emerald-950 hover:bg-emerald-950/20'
          : 'border-b border-pink-100 hover:bg-pink-50/80 transition-colors';

        const prevFinishStr = (item.prevRank === 'New' || item.prevRank === 'Inaugural Draft')
          ? `<span class="${isCrt ? 'text-emerald-400' : 'text-pink-600'} font-bold">${item.prevRank === 'Inaugural Draft' ? 'Inaugural Draft' : 'New Expansion Team'}</span>`
          : `<span class="font-bold">#${item.prevRank} in ${prevYear} (${item.prevRecord})</span>`;

        const dp = (window.LEAGUE_DATA.draftProfiles || {})[item.ownerName];
        const archetypeBadge = dp ? (isCrt
          ? `<div class="mt-1"><span class="inline-block px-2 py-0.5 rounded text-[10px] font-mono border ${dp.reachColor || 'border-emerald-700 bg-emerald-950 text-emerald-300'} font-bold">🎯 ${dp.archetype}</span></div>`
          : `<div class="mt-1"><span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-fredoka border ${dp.reachColor || 'border-pink-300 bg-pink-50 text-pink-700'} font-bold shadow-xs">🎯 ${dp.archetype}</span></div>`
        ) : '';

        tr.innerHTML = isCrt ? `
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
        tbody.appendChild(tr);
      });

      renderPlayerDraftPicks();
    }

    function getPlayerRingInfo(playerName) {
      return sharedGetPlayerRingInfo(window.LEAGUE_DATA, playerName);
    }

    function getPlayerRingBadgeHtml(playerName) {
      return sharedGetPlayerRingBadgeHtml({
        playerName,
        leagueData: window.LEAGUE_DATA,
        theme: theme
      });
    }

    function toggleTitleRoster(yr) {
      const el = document.getElementById(`title-roster-collapse-${yr}`);
      const btn = document.getElementById(`title-roster-btn-${yr}`);
      if (el) {
        el.classList.toggle('hidden');
        if (btn) {
          btn.innerText = el.classList.contains('hidden') ? '💍 VIEW TITLE ROSTER & RING CEREMONY ▾' : '💍 HIDE TITLE ROSTER ▴';
        }
      }
    }

    function renderPlayerDraftPicks() {
      const pTitle = document.getElementById('player-draft-title');
      const roundSel = document.getElementById('draft-round-select');
      const pTbody = document.getElementById('player-draft-table-body');
      if (!pTbody || !pTitle) return;

      pTitle.innerText = `>_ PLAYER_DRAFT_RESULTS (${currentDraftSeason})`;

      const sData = window.LEAGUE_DATA.seasonData[currentDraftSeason];
      const picks = (sData && sData.draftPicks) ? sData.draftPicks : [];

      const maxRounds = picks.length > 0 ? Math.max(...picks.map(p => p.round)) : 16;
      let roundOptions = '<option value="all">All Rounds</option>';
      for (let r = 1; r <= maxRounds; r++) {
        roundOptions += `<option value="${r}">Round ${r}</option>`;
      }
      roundSel.innerHTML = roundOptions;

      filterPlayerDraftPicks();
    }

    function getPlayerLifetimeDraftPopover(playerName, rowPopDir = '') {
      return sharedGetPlayerLifetimeDraftPopover({
        playerName,
        rowPopDir,
        leagueData: window.LEAGUE_DATA,
        theme: theme
      });
    }

    function filterPlayerDraftPicks() {
      const pTbody = document.getElementById('player-draft-table-body');
      const searchInput = document.getElementById('draft-search-input');
      const roundSel = document.getElementById('draft-round-select');
      if (!pTbody) return;

      const searchVal = (searchInput && searchInput.value) ? searchInput.value : '';
      const roundVal = (roundSel && roundSel.value) ? roundSel.value : 'all';

      pTbody.innerHTML = '';
      const sData = window.LEAGUE_DATA.seasonData[currentDraftSeason];
      const picks = (sData && sData.draftPicks) ? sData.draftPicks : [];

      if (picks.length === 0) {
        pTbody.innerHTML = isCrt
          ? `<tr><td colspan="4" class="p-4 text-center text-emerald-600 italic">No player draft records ingested for ${currentDraftSeason}.</td></tr>`
          : `<tr><td colspan="4" class="p-4 text-center text-purple-700 italic">No player draft records ingested for ${currentDraftSeason}.</td></tr>`;
        return;
      }

      const filtered = filterDraftPicks(picks, { searchVal, roundVal });

      if (filtered.length === 0) {
        pTbody.innerHTML = isCrt
          ? `<tr><td colspan="4" class="p-4 text-center text-emerald-600 italic">No picks matching filter query.</td></tr>`
          : `<tr><td colspan="4" class="p-4 text-center text-purple-700 italic">No picks matching filter query.</td></tr>`;
        return;
      }

      filtered.forEach((p, idx) => {
        const tr = document.createElement('tr');
        tr.className = isCrt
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

        tr.innerHTML = isCrt ? `
          <td class="p-2.5 text-center font-black text-emerald-300">Pick #${p.overallPick}</td>
          <td class="p-2.5 text-center">${roundBadge}</td>
          <td class="p-2.5 font-bold text-emerald-200">
            <div class="tooltip-trigger inline-block cursor-pointer">
              <span class="hover:underline hover:text-emerald-300 transition-colors">${p.player}</span>
              ${popoverHtml}
            </div>
            ${getPlayerRingBadgeHtml(p.player)}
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
            ${getPlayerRingBadgeHtml(p.player)}
          </td>
          <td class="p-2.5">
            <span class="font-bold text-purple-950">${p.teamName}</span>
            <span class="text-[10px] text-pink-600 block font-bold">[${p.ownerName}]</span>
          </td>
        `;
        pTbody.appendChild(tr);
      });
    }


    let leagueLineupsData = null;
    let lineupsLoadingPromise = null;

    async function loadY2KLineups() {
      if (leagueLineupsData) return leagueLineupsData;
      if (lineupsLoadingPromise) return lineupsLoadingPromise;
      if (!config.lineupsPath) {
        leagueLineupsData = [];
        return leagueLineupsData;
      }
      lineupsLoadingPromise = (async () => {
        try {
          let res = await fetch(config.lineupsPath);
          if (!res.ok) {
            res = await fetch(`public/${config.lineupsPath}`);
          }
          if (res.ok) {
            const parsed = await res.json();
            leagueLineupsData = Array.isArray(parsed)
              ? parsed
              : (Array.isArray(parsed?.lineups)
                  ? parsed.lineups
                  : (parsed && typeof parsed === 'object' ? Object.values(parsed).flat().filter(Boolean) : []));
          } else {
            leagueLineupsData = [];
          }
        } catch {
          leagueLineupsData = [];
        }
        return leagueLineupsData;
      })();
      return lineupsLoadingPromise;
    }

    window.managerialSelectedSeason = 'allTime';

    window.onManagerialSeasonChange = function(val) {
      window.managerialSelectedSeason = val;
      renderManagerialProwess();
    };

    async function renderManagerialProwess() {
      const container = document.getElementById('managerial-prowess-container');
      if (!container) return;

      const selSeason = window.managerialSelectedSeason || 'allTime';
      let leaderboard = [];

      if (selSeason === 'allTime') {
        leaderboard = window.LEAGUE_DATA.allTimeStandings
          .filter(s => !isOneYearManager(s.ownerName))
          .map(s => ({
            ownerName: s.ownerName,
            teamName: s.teamName,
            games: (s.wins + s.losses) || 1,
            record: `${s.wins}-${s.losses}`,
            actualPF: Number((s.pointsFor || 0).toFixed(1)),
            optimalPF: (s.optimalPF !== undefined && s.optimalPF !== null) ? Number(s.optimalPF.toFixed(1)) : Number(((s.pointsFor || 0) / (s.coachingEfficiency ? (s.coachingEfficiency / 100) : 0.90)).toFixed(1)),
            coachingEfficiency: s.coachingEfficiency || 90.0,
            pointsLeftOnBench: Number((((s.optimalPF !== undefined && s.optimalPF !== null ? s.optimalPF : ((s.pointsFor || 0) / (s.coachingEfficiency ? (s.coachingEfficiency / 100) : 0.90)))) - (s.pointsFor || 0)).toFixed(1)),
            benchPFPerGame: Number((((((s.optimalPF !== undefined && s.optimalPF !== null ? s.optimalPF : ((s.pointsFor || 0) / (s.coachingEfficiency ? (s.coachingEfficiency / 100) : 0.90)))) - (s.pointsFor || 0))) / ((s.wins + s.losses) || 1)).toFixed(1)),
            dOhCount: s.dOhs || 0,
            dOhRate: s.losses > 0 ? Number(((s.dOhs || 0) / s.losses * 100).toFixed(1)) : 0,
            mostPainfulDOh: (s.dOhDetails && s.dOhDetails.length > 0) ? s.dOhDetails[0] : null
          }))
          .sort((a, b) => b.coachingEfficiency - a.coachingEfficiency);
      } else if ((selSeason === 2026 || selSeason === '2026') && !(window.LEAGUE_DATA.seasonData['2026']?.standings?.some(s => (s.wins + s.losses) > 0))) {
        leaderboard = [];
      } else {
        const lineups = await loadY2KLineups();
        const seasonLineups = lineups.filter(m => String(m.seasonYear) === String(selSeason) && !m.isPlayoff && m.week <= 14);
        const allTeamLineups = [];
        seasonLineups.forEach(m => {
          if (m.homeTeam) allTeamLineups.push(m.homeTeam);
          if (m.awayTeam) allTeamLineups.push(m.awayTeam);
        });

        if (allTeamLineups.length > 0) {
          leaderboard = computeManagerialLeaderboard(allTeamLineups);
        } else {
          // Fallback to season standings
          const sData = window.LEAGUE_DATA.seasonData[String(selSeason)];
          if (sData && sData.standings) {
            leaderboard = sData.standings
              .filter(s => !isOneYearManager(s.ownerName))
              .map(s => ({
                ownerName: s.ownerName,
                teamName: s.teamName,
                games: (s.wins + s.losses) || 1,
                record: `${s.wins}-${s.losses}`,
                actualPF: Number((s.pointsFor || 0).toFixed(1)),
                optimalPF: (s.optimalPF !== undefined && s.optimalPF !== null) ? Number(s.optimalPF.toFixed(1)) : Number(((s.pointsFor || 0) / (s.coachingEfficiency ? (s.coachingEfficiency / 100) : 0.90)).toFixed(1)),
                coachingEfficiency: s.coachingEfficiency || 90.0,
                pointsLeftOnBench: Number((((s.optimalPF !== undefined && s.optimalPF !== null ? s.optimalPF : ((s.pointsFor || 0) / (s.coachingEfficiency ? (s.coachingEfficiency / 100) : 0.90)))) - (s.pointsFor || 0)).toFixed(1)),
                benchPFPerGame: Number((((((s.optimalPF !== undefined && s.optimalPF !== null ? s.optimalPF : ((s.pointsFor || 0) / (s.coachingEfficiency ? (s.coachingEfficiency / 100) : 0.90)))) - (s.pointsFor || 0))) / ((s.wins + s.losses) || 1)).toFixed(1)),
                dOhCount: s.dOhs || 0,
                dOhRate: s.losses > 0 ? Number(((s.dOhs || 0) / s.losses * 100).toFixed(1)) : 0,
                mostPainfulDOh: (s.dOhDetails && s.dOhDetails.length > 0) ? s.dOhDetails[0] : null
              }))
              .sort((a, b) => b.coachingEfficiency - a.coachingEfficiency);
          }
        }
      }

      container.innerHTML = buildManagerialProwessHtml({
        leaderboard,
        theme: theme,
        selectedSeason: selSeason,
        seasons: window.LEAGUE_DATA.seasons
      });
    }

    // TAB 7: ANALYTICS
    function renderAnalytics() {
      if (document.getElementById('managerial-prowess-container')) {
        renderManagerialProwess();
      }
      const tbody = document.getElementById('luck-index-table-body');
      if (!tbody) return;
      tbody.innerHTML = '';

      // Filter out Nick and Torin from All-Time Analytics
      let list = window.LEAGUE_DATA.allTimeStandings
        .filter(st => !isOneYearManager(st.ownerName))
        .map(st => ({
          owner: st.ownerName,
          actualW: st.wins,
          expW: st.expWins || roundVal(st.wins - st.luck),
          luck: st.luck || 0
        }));

      list.sort((a, b) => b.luck - a.luck);
      list.forEach(item => {
        const tr = document.createElement('tr');
        tr.className = pickMode({
          ftlm: 'border-b border-ftlm-rowRule hover:bg-ftlm-hover/70 transition-colors',
          crt: 'border-b border-emerald-950 hover:bg-emerald-950/20',
          pride: 'border-b border-pink-100 hover:bg-pink-50/90/20'
        });
        const luckColor = pickMode({
          ftlm: item.luck > 0 ? 'text-ftlm-green font-bold font-mono' : (item.luck < 0 ? 'text-ftlm-crimson font-bold font-mono' : 'text-ftlm-muted font-mono'),
          crt: item.luck > 0 ? 'text-emerald-400 font-bold' : (item.luck < 0 ? 'text-red-500 font-bold' : 'text-emerald-700'),
          pride: item.luck > 0 ? 'text-pink-600 font-bold' : (item.luck < 0 ? 'text-red-500 font-bold' : 'text-purple-800/60')
        });
        tr.innerHTML = pickMode({
          ftlm: `
          <td class="p-2 font-bold text-ftlm-ink">${item.owner}</td>
          <td class="p-2 text-center font-bold font-mono text-ftlm-ink">${item.actualW}</td>
          <td class="p-2 text-center font-mono text-ftlm-muted">${item.expW}</td>
          <td class="p-2 text-center ${luckColor}">${item.luck > 0 ? '+' + item.luck : item.luck}</td>
        `,
          crt: `
          <td class="p-2 font-bold text-emerald-300">${item.owner}</td>
          <td class="p-2 text-center font-bold text-emerald-300">${item.actualW}</td>
          <td class="p-2 text-center text-emerald-600">${item.expW}</td>
          <td class="p-2 text-center ${luckColor}">${item.luck > 0 ? '+' + item.luck : item.luck}</td>
        `,
          pride: `
          <td class="p-2 font-bold text-pink-700">${item.owner}</td>
          <td class="p-2 text-center font-bold text-pink-700">${item.actualW}</td>
          <td class="p-2 text-center text-purple-700">${item.expW}</td>
          <td class="p-2 text-center ${luckColor}">${item.luck > 0 ? '+' + item.luck : item.luck}</td>
        `
        });
        tbody.appendChild(tr);
      });
    }

    function renderAnalyticsCharts() {
      const textColor = isFtlm ? (theme.charts?.textColor || '#191d19') : (isCrt ? '#00ff66' : '#831843');
      const gridColor = isFtlm ? (theme.charts?.gridColor || 'rgba(22, 66, 44, 0.14)') : (isCrt ? 'rgba(0, 255, 102, 0.15)' : 'rgba(244, 114, 182, 0.25)');
      const chartFont = isFtlm ? (theme.charts?.font || 'JetBrains Mono') : (isCrt ? 'Courier Prime' : 'Plus Jakarta Sans');

      const luckCanvas = document.getElementById('luckChart');
      const luckCtx = luckCanvas && typeof luckCanvas.getContext === 'function' ? luckCanvas.getContext('2d') : null;
      if (luckCtx) {
        const luckData = window.LEAGUE_DATA.allTimeStandings
          .filter(st => !isOneYearManager(st.ownerName))
          .map(st => ({
            owner: st.ownerName,
            luck: st.luck || 0
          })).sort((a, b) => b.luck - a.luck);

        if (luckChartInstance) luckChartInstance.destroy();
        luckChartInstance = new Chart(luckCtx, {
          type: 'bar',
          data: {
            labels: luckData.map(d => d.owner),
            datasets: [{
              label: 'Luck Score (Actual W - Exp W)',
              data: luckData.map(d => d.luck),
              backgroundColor: luckData.map(d => d.luck >= 0
                ? (isFtlm ? (theme.charts?.positiveBar || '#1f5a3c') : (isCrt ? '#00ff66' : '#ec4899'))
                : (isFtlm ? (theme.charts?.negativeBar || '#9b2626') : (isCrt ? '#ff3333' : '#f43f5e'))),
              borderRadius: isFtlm ? 2 : (isCrt ? 2 : 6)
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { ticks: { color: textColor, font: { family: chartFont } }, grid: { display: false } },
              y: { ticks: { color: textColor, font: { family: chartFont } }, grid: { color: gridColor } }
            }
          }
        });
      }

      const pfPaCanvas = document.getElementById('pfPaChart');
      const pfPaCtx = pfPaCanvas && typeof pfPaCanvas.getContext === 'function' ? pfPaCanvas.getContext('2d') : null;
      if (!pfPaCtx) return;
      const pfPaData = window.LEAGUE_DATA.allTimeStandings
        .filter(st => !isOneYearManager(st.ownerName))
        .map(st => {
          const totalGames = (st.wins + st.losses) || 1;
          const avgPfG = parseFloat((st.pointsFor / totalGames).toFixed(2));
          const avgPaG = parseFloat((st.pointsAgainst / totalGames).toFixed(2));
          return {
            x: avgPfG,
            y: avgPaG,
            owner: st.ownerName,
            seasons: st.seasonsCount,
            games: totalGames
          };
        });

      if (pfPaChartInstance) pfPaChartInstance.destroy();
      pfPaChartInstance = new Chart(pfPaCtx, {
        type: 'scatter',
        data: {
          datasets: [{
            label: 'Per-Game Scoring (PF/G vs PA/G)',
            data: pfPaData,
            backgroundColor: isFtlm ? (theme.charts?.scatterBg || '#16422c') : (isCrt ? '#00ff66' : '#ec4899'),
            borderColor: isFtlm ? (theme.charts?.scatterBorder || '#855a16') : (isCrt ? '#66ff99' : '#db2777'),
            borderWidth: 1.5,
            pointRadius: 7,
            pointHoverRadius: 10
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.raw.owner}: ${ctx.raw.x} PF/G | ${ctx.raw.y} PA/G (${ctx.raw.seasons} Seasons, ${ctx.raw.games} Games)`
              }
            }
          },
          scales: {
            x: { title: { display: true, text: 'Average Points Scored Per Game (PF / G)', color: textColor, font: { family: chartFont, weight: 'bold' } }, ticks: { color: textColor, font: { family: chartFont } }, grid: { color: gridColor } },
            y: { title: { display: true, text: 'Average Points Allowed Per Game (PA / G)', color: textColor, font: { family: chartFont, weight: 'bold' } }, ticks: { color: textColor, font: { family: chartFont } }, grid: { color: gridColor } }
          }
        }
      });
    }

    // WEEKLY MATCHUP HUBS LOGIC
    currentMatchupSeason = 2026;
    let currentMatchupWeek = 1;
    let currentMatchupMode = 'preview'; // 'preview' or 'recap'
    let currentMatchupManager = 'all';

    function populateMatchupManagerDropdown() {
      const select = document.getElementById('matchup-manager-select');
      if (!select) return;
      const sData = window.LEAGUE_DATA.seasonData[currentMatchupSeason];
      let owners = [];
      if (sData && sData.standings) {
        owners = sData.standings.map(st => st.ownerName);
      } else {
        owners = window.LEAGUE_DATA.allOwners || [];
      }
      const prevVal = currentMatchupManager;
      select.innerHTML = '<option value="all">ALL MANAGERS (WEEKLY GRID)</option>';
      owners.forEach(o => {
        const opt = document.createElement('option');
        opt.value = o;
        opt.textContent = `👤 ${o.toUpperCase()}`;
        if (o === prevVal) opt.selected = true;
        select.appendChild(opt);
      });
      if (!owners.includes(prevVal) && prevVal !== 'all') {
        currentMatchupManager = 'all';
        select.value = 'all';
      }
    }

    window.onMatchupManagerChange = function() {
      const select = document.getElementById('matchup-manager-select');
      if (select) {
        currentMatchupManager = select.value;
      }
      renderMatchupsTab();
    };

    function populateMatchupSeasonDropdown() {
      const seasonSelect = document.getElementById('matchup-season-select');
      if (seasonSelect) {
        const availableSeasons = [...(window.LEAGUE_DATA.seasons || [])].sort((a, b) => b - a);
        if (!availableSeasons.includes(Number(currentMatchupSeason))) {
          currentMatchupSeason = availableSeasons[0] || 2026;
        }
        seasonSelect.innerHTML = availableSeasons.map(yr => {
          const label = yr === 2026 ? '2026 SEASON (OFFICIAL SCHEDULE)' : `${yr} SEASON`;
          return `<option value="${yr}" ${Number(yr) === Number(currentMatchupSeason) ? 'selected' : ''}>${label}</option>`;
        }).join('');
      }
    }

    function updateMatchupModeButtons(mode) {
      const previewBtn = document.getElementById('matchup-mode-preview');
      const recapBtn = document.getElementById('matchup-mode-recap');
      if (previewBtn && recapBtn) {
        if (isFtlm) {
          const ftlmActive = 'matchup-mode-btn px-4 py-1 text-xs font-mono font-bold uppercase tracking-wider transition-colors bg-ftlm-green text-ftlm-cotton border border-ftlm-green rounded-sm shadow-sm';
          const ftlmIdle = 'matchup-mode-btn px-4 py-1 text-xs font-mono font-bold uppercase tracking-wider transition-colors text-ftlm-muted hover:text-ftlm-green border border-transparent rounded-sm';
          if (mode === 'preview') {
            previewBtn.className = ftlmActive;
            recapBtn.className = ftlmIdle;
          } else {
            recapBtn.className = ftlmActive;
            previewBtn.className = ftlmIdle;
          }
        } else if (isCrt) {
          if (mode === 'preview') {
            previewBtn.className = 'matchup-mode-btn px-4 py-1 text-xs font-bold transition-all bg-emerald-900 text-emerald-300 border border-emerald-500';
            recapBtn.className = 'matchup-mode-btn px-4 py-1 text-xs font-bold transition-all text-emerald-600 hover:text-emerald-300 border border-transparent';
          } else {
            recapBtn.className = 'matchup-mode-btn px-4 py-1 text-xs font-bold transition-all bg-emerald-900 text-emerald-300 border border-emerald-500';
            previewBtn.className = 'matchup-mode-btn px-4 py-1 text-xs font-bold transition-all text-emerald-600 hover:text-emerald-300 border border-transparent';
          }
        } else {
          if (mode === 'preview') {
            previewBtn.className = 'matchup-mode-btn px-4 py-1 text-xs font-bold transition-all bg-pink-500 text-white rounded-lg shadow-sm font-fredoka';
            recapBtn.className = 'matchup-mode-btn px-4 py-1 text-xs font-bold transition-all text-purple-700 hover:text-pink-700 rounded-lg font-fredoka';
          } else {
            recapBtn.className = 'matchup-mode-btn px-4 py-1 text-xs font-bold transition-all bg-pink-500 text-white rounded-lg shadow-sm font-fredoka';
            previewBtn.className = 'matchup-mode-btn px-4 py-1 text-xs font-bold transition-all text-purple-700 hover:text-pink-700 rounded-lg font-fredoka';
          }
        }
      }
    }

    function initMatchupsTab() {
      const sData = window.LEAGUE_DATA.seasonData[currentMatchupSeason] || {};
      const defState = getWeeklyMatchupDefaultState({
        season: currentMatchupSeason,
        seasonData: sData,
        weeklyCommentary: window.LEAGUE_DATA.weeklyCommentary,
        now: new Date(),
        regularSeasonWeeks: sData.settings?.regularSeasonWeeks || 14,
        allMatchups: window.LEAGUE_DATA.allMatchups || []
      });
      currentMatchupWeek = defState.week;
      currentMatchupMode = defState.mode;

      populateMatchupSeasonDropdown();
      updateMatchupModeButtons(currentMatchupMode);
      populateMatchupManagerDropdown();
      renderWeekPills();
      renderMatchupsTab();
    }

    function onMatchupSeasonChange() {
      const seasonSelect = document.getElementById('matchup-season-select');
      if (seasonSelect) currentMatchupSeason = parseInt(seasonSelect.value) || 2026;
      const sData = window.LEAGUE_DATA.seasonData[currentMatchupSeason] || {};
      const defState = getWeeklyMatchupDefaultState({
        season: currentMatchupSeason,
        seasonData: sData,
        weeklyCommentary: window.LEAGUE_DATA.weeklyCommentary,
        now: new Date(),
        regularSeasonWeeks: sData.settings?.regularSeasonWeeks || 14,
        allMatchups: window.LEAGUE_DATA.allMatchups || []
      });
      currentMatchupWeek = defState.week;
      currentMatchupMode = defState.mode;
      switchMatchupMode(currentMatchupMode);
      populateMatchupManagerDropdown();
      renderWeekPills();
      renderMatchupsTab();
    }

    function switchMatchupWeek(wk) {
      currentMatchupWeek = wk;
      const sData = window.LEAGUE_DATA.seasonData[currentMatchupSeason];
      const seasonKey = String(currentMatchupSeason);
      const weekKey = String(wk);
      const commEntry = window.LEAGUE_DATA.weeklyCommentary?.[seasonKey]?.[weekKey];
      const scheduleGames = (sData?.schedule || sData?.schedule2026 || []).filter(m => Number(m.weekNumber || m.week) === Number(wk));
      const weekGames = scheduleGames.length > 0
        ? scheduleGames
        : (window.LEAGUE_DATA.allMatchups || []).filter(m =>
            Number(m.seasonYear || m.year) === Number(currentMatchupSeason) &&
            Number(m.weekNumber || m.week) === Number(wk)
          );
      const isCompletedWeek = weekGames.length > 0 && weekGames.some(m => Number(m.homeScore || 0) > 0 || Number(m.awayScore || 0) > 0);

      if (isCompletedWeek || Number(currentMatchupSeason) < 2026) {
        currentMatchupMode = 'recap';
      } else if (commEntry && commEntry.mode) {
        currentMatchupMode = commEntry.mode;
      } else {
        currentMatchupMode = 'preview';
      }
      switchMatchupMode(currentMatchupMode);
    }

    function switchMatchupMode(mode) {
      currentMatchupMode = mode;
      updateMatchupModeButtons(mode);
      renderMatchupsTab();
    }

    function renderWeekPills() {
      const container = document.getElementById('matchup-week-pills-container');
      if (!container) return;

      const sData = window.LEAGUE_DATA.seasonData[currentMatchupSeason];
      const maxWeeks = sData ? (sData.settings.regularSeasonWeeks + (sData.playoffMatchups && sData.playoffMatchups.length ? 3 : 0)) : 17;

      let html = '';
      for (let w = 1; w <= maxWeeks; w++) {
        const isActive = (w === currentMatchupWeek);
        const isPlayoff = sData && w > sData.settings.regularSeasonWeeks;

        const activeClass = pickMode({
          ftlm: isActive
            ? 'bg-ftlm-green text-ftlm-cotton border-ftlm-green font-bold shadow-sm'
            : 'bg-ftlm-cotton text-ftlm-ink hover:border-ftlm-green hover:text-ftlm-green border-ftlm-rule font-semibold',
          crt: isActive
            ? 'bg-emerald-900 text-emerald-300 border-emerald-400 font-black shadow-[0_0_8px_rgba(52,211,153,0.5)]'
            : 'bg-black/80 text-emerald-600 hover:text-emerald-300 border-emerald-900 font-bold',
          pride: isActive
            ? 'bg-pink-100/90 text-pink-700 border-pink-400 font-black shadow-[0_0_12px_rgba(236,72,153,0.6)]'
            : 'bg-white/80 text-purple-700 hover:text-pink-700 border-pink-200 font-bold'
        });

        const fontClass = (isFtlm || isCrt) ? 'font-mono' : 'font-sans';
        const radiusClass = isFtlm ? 'rounded-sm' : 'rounded';
        const label = isPlayoff ? `P-W${w}` : `W${w}`;
        html += `<button onclick="switchMatchupWeek(${w})" class="px-2 py-1 text-xs border ${radiusClass} transition-all ${fontClass} ${activeClass}">${label}</button>`;
      }
      container.innerHTML = html;
    }

    window.toggleMatchupLineupBox = function(mId) {
      const content = document.getElementById(`matchup-lineup-content-${mId}`);
      const arrow = document.getElementById(`matchup-lineup-arrow-${mId}`);
      if (content) {
        if (content.classList.contains('hidden')) {
          content.classList.remove('hidden');
          if (arrow) arrow.innerText = '▲';
        } else {
          content.classList.add('hidden');
          if (arrow) arrow.innerText = '▼';
        }
      }
    };

    let matchupShowReportScores = false;

    function toggleMatchupReportDetails() {
      matchupShowReportScores = !matchupShowReportScores;
      const label = document.getElementById('matchup-toggle-report-label');
      const btn = document.getElementById('matchup-toggle-report');
      if (label) {
        label.innerText = matchupShowReportScores ? 'ON' : 'OFF';
      }
      if (btn) {
        if (matchupShowReportScores) {
          if (isFtlm) {
            btn.classList.add('bg-ftlm-green', 'border-ftlm-green', 'text-ftlm-cotton');
          } else if (isCrt) {
            btn.classList.add('bg-emerald-900', 'border-emerald-400', 'text-amber-300');
          } else {
            btn.classList.add('bg-pink-100', 'border-pink-500', 'text-pink-800');
          }
        } else {
          if (isFtlm) {
            btn.classList.remove('bg-ftlm-green', 'border-ftlm-green', 'text-ftlm-cotton');
          } else if (isCrt) {
            btn.classList.remove('bg-emerald-900', 'border-emerald-400', 'text-amber-300');
          } else {
            btn.classList.remove('bg-pink-100', 'border-pink-500', 'text-pink-800');
          }
        }
      }
      renderMatchupsTab();
    }

    function copyMatchupsReportText() {
      const season = currentMatchupSeason;
      const week = currentMatchupWeek;
      const mode = currentMatchupMode;
      const sData = window.LEAGUE_DATA.seasonData[season];
      const regWeeks = sData?.settings?.regularSeasonWeeks || 14;
      const isPlayoffWeek = week > regWeeks;

      let mList = [];
      if (season === 2026 && sData && sData.schedule2026) {
        mList = sData.schedule2026.filter(m => (m.weekNumber || m.week) === week);
      } else {
        mList = (window.LEAGUE_DATA.allMatchups || []).filter(m => (m.seasonYear || m.year) === season && (m.weekNumber || m.week) === week);
      }

      const customComm = window.LEAGUE_DATA.weeklyCommentary?.[String(season)]?.[String(week)];
      const rankMap = window.currentRankMap || getWeeklyRankMap({
        season,
        week,
        mode,
        sData,
        allMatchups: window.LEAGUE_DATA.allMatchups,
        commentary: customComm
      });
      const sortedM = sortMatchupsByStandingRank(mList, rankMap);

      let text = `# 🏈 ${season} ${leagueDisplayName}: Week ${week} ${isPlayoffWeek ? 'Playoff ' : ''}${mode.toUpperCase()}\n\n`;

      sortedM.forEach((m, idx) => {
        const rawHomeOwner = m.homeOwner;
        const rawAwayOwner = m.awayOwner;
        const rawHomeTeam = m.homeTeam;
        const rawAwayTeam = m.awayTeam;
        const rawHomeScore = Number(m.homeScore || 0);
        const rawAwayScore = Number(m.awayScore || 0);

        const infoHome = rankMap[rawHomeOwner] || { rank: 99, rec: '0-0' };
        const infoAway = rankMap[rawAwayOwner] || { rank: 99, rec: '0-0' };
        const rHome = (typeof infoHome.rank === 'number') ? infoHome.rank : parseInt(infoHome.rank, 10);
        const rAway = (typeof infoAway.rank === 'number') ? infoAway.rank : parseInt(infoAway.rank, 10);
        const awayIsHigher = (!isNaN(rAway) && !isNaN(rHome)) ? (rAway < rHome) : false;

        const o1 = awayIsHigher ? rawAwayOwner : rawHomeOwner;
        const o2 = awayIsHigher ? rawHomeOwner : rawAwayOwner;
        const t1 = awayIsHigher ? rawAwayTeam : rawHomeTeam;
        const t2 = awayIsHigher ? rawHomeTeam : rawAwayTeam;
        const s1 = awayIsHigher ? rawAwayScore : rawHomeScore;
        const s2 = awayIsHigher ? rawHomeScore : rawAwayScore;

        const customM = customComm?.matchups?.find(cm =>
          (cm.homeOwner === o1 && cm.awayOwner === o2) || (cm.homeOwner === o2 && cm.awayOwner === o1)
        );

        const stakes = computeMatchupStakes({
          o1,
          o2,
          season,
          week,
          customM,
          allMatchups: window.LEAGUE_DATA.allMatchups
        });

        const isWinner1 = s1 > s2;
        const isWinner2 = s2 > s1;

        text += `### Matchup #${idx + 1}: ${t1} (${o1}) vs ${t2} (${o2})\n`;
        text += `- **H2H**: ${stakes.h2hFull}\n`;
        text += `- **Streak**: ${stakes.streakFull}\n`;
        text += `- **Playoffs**: ${stakes.playoffFull}\n`;
        if (mode === 'recap') {
          text += `- **Result**: ${isWinner1 ? `${t1} def. ${t2}` : (isWinner2 ? `${t2} def. ${t1}` : 'Tie')} (${s1.toFixed(2)} - ${s2.toFixed(2)})\n`;
        }
        let writeupText = null;
        if (mode === 'recap') {
          writeupText = customM?.recapWriteup || (customComm?.mode === 'recap' ? customM?.writeup : null);
          if (!writeupText) {
            writeupText = 'Draft recap in progress. Full editorial writeup pending weekly review.';
          }
        } else {
          writeupText = customM?.previewWriteup || (customComm?.mode === 'preview' ? customM?.writeup : null);
        }
        if (writeupText) {
          text += `- **Notes**: ${writeupText}\n`;
        }
        text += `\n`;
      });

      navigator.clipboard.writeText(text).then(() => {
        const btn = document.getElementById('matchup-copy-report');
        if (btn) {
          const origHtml = btn.innerHTML;
          btn.innerHTML = '<span>✅ Copied!</span>';
          setTimeout(() => { btn.innerHTML = origHtml; }, 2000);
        }
      }).catch(err => {
        console.error('Failed to copy report: ', err);
      });
    }

    async function renderMatchupsTab() {
      populateMatchupManagerDropdown();
      const pillsContainer = document.getElementById('matchup-week-pills-container');
      const container = document.getElementById('matchups-cards-container');
      const heading = document.getElementById('matchup-title-heading');
      const badge = document.getElementById('matchup-mode-badge');
      if (!container) return;

      // Use cached lineups if already loaded; load in background without blocking initial rendering
      const lineups = leagueLineupsData || [];
      if (!leagueLineupsData && config.lineupsPath) {
        loadY2KLineups().then(loaded => {
          if (loaded && loaded.length > 0 && currentTab === 'matchups') {
            renderMatchupsTab();
          }
        });
      }
      const sData = window.LEAGUE_DATA.seasonData[currentMatchupSeason];
      const regWeeks = sData ? sData.settings.regularSeasonWeeks : 14;
      const isPlayoffWeek = currentMatchupWeek > regWeeks;
      const isRecap = (currentMatchupMode === 'recap');

      const seasonKey = String(currentMatchupSeason);
      const weekKey = String(currentMatchupWeek);
      const customComm = (window.LEAGUE_DATA.weeklyCommentary && window.LEAGUE_DATA.weeklyCommentary[seasonKey] && window.LEAGUE_DATA.weeklyCommentary[seasonKey][weekKey]) ? window.LEAGUE_DATA.weeklyCommentary[seasonKey][weekKey] : null;

      // Dynamic Weekly Rank Map: pre-season order for W1 preview, entered standings for W>1 preview, updated standings for recap
      const rankMap = getWeeklyRankMap({
        season: currentMatchupSeason,
        week: currentMatchupWeek,
        mode: currentMatchupMode,
        sData,
        allMatchups: window.LEAGUE_DATA.allMatchups,
        commentary: customComm
      });
      window.currentRankMap = rankMap;

      if (currentMatchupManager !== 'all') {
        // Manager single-view: show all season games for this manager
        if (pillsContainer) pillsContainer.classList.add('hidden');
        if (heading) {
          heading.innerHTML = isFtlm
            ? `${currentMatchupManager.toUpperCase()} — ${currentMatchupSeason} COMPLETE SCHEDULE &amp; LOG`
            : `👤 ${currentMatchupManager.toUpperCase()} — ${currentMatchupSeason} COMPLETE SCHEDULE &amp; LOG`;
        }
        if (badge) {
          badge.innerHTML = pickMode({
            ftlm: `<span class="text-ftlm-green font-mono font-bold">ALL GAMES</span>`,
            crt: `<span class="text-emerald-400 font-mono">📅 ALL GAMES</span>`,
            pride: `<span class="text-pink-600 font-bold font-fredoka">📅 ALL GAMES</span>`
          });
        }
        const sMatchups = (currentMatchupSeason === 2026 && sData && sData.schedule2026)
          ? sData.schedule2026
          : window.LEAGUE_DATA.allMatchups;
        container.innerHTML = buildManagerSeasonGameLogHtml({
          owner: currentMatchupManager,
          season: currentMatchupSeason,
          matchups: sMatchups,
          rankMap,
          commentary: customComm,
          lineups,
          theme: theme
        });
      } else {
        // Weekly Grid view
        if (pillsContainer) pillsContainer.classList.remove('hidden');
        renderWeekPills();
        if (heading) {
          heading.innerHTML = isFtlm
            ? `${currentMatchupSeason} ${leagueDisplayName.toUpperCase()}: WEEK ${currentMatchupWeek} ${isPlayoffWeek ? 'PLAYOFF ' : ''}${currentMatchupMode.toUpperCase()}`
            : `🏈 ${currentMatchupSeason} ${leagueDisplayName.toUpperCase()}: WEEK ${currentMatchupWeek} ${isPlayoffWeek ? 'PLAYOFF ' : ''}${currentMatchupMode.toUpperCase()}`;
        }
        if (badge) {
          if (isFtlm) {
            badge.innerHTML = currentMatchupMode === 'preview'
              ? `<span class="text-ftlm-green font-mono font-bold">PRE-GAME PREVIEW</span>`
              : `<span class="text-ftlm-brass font-mono font-bold">POST-GAME RECAP</span>`;
          } else if (isCrt) {
            badge.innerHTML = currentMatchupMode === 'preview'
              ? `<span class="text-emerald-400">⚡ PRE-GAME PREVIEW</span>`
              : `<span class="text-amber-400">📊 POST-GAME RECAP</span>`;
          } else {
            badge.innerHTML = currentMatchupMode === 'preview'
              ? `<span class="text-pink-600 font-bold font-fredoka">⚡ PRE-GAME PREVIEW</span>`
              : `<span class="text-amber-500 font-bold font-fredoka">📊 POST-GAME RECAP</span>`;
          }
        }

        let mList = [];
        if (currentMatchupSeason === 2026 && sData && sData.schedule2026) {
          mList = sData.schedule2026.filter(m => Number(m.weekNumber || m.week) === Number(currentMatchupWeek));
        }
        if (mList.length === 0) {
          mList = (window.LEAGUE_DATA.allMatchups || []).filter(m =>
            Number(m.seasonYear || m.year) === Number(currentMatchupSeason) &&
            Number(m.weekNumber || m.week) === Number(currentMatchupWeek)
          );
        }

        const wireStripHtml = customComm?.wireIds ? buildMatchupWireStripHtml(customComm) : '';
        container.innerHTML = wireStripHtml + buildWeeklyMatchupsGridHtml({
          matchups: mList,
          rankMap,
          season: currentMatchupSeason,
          week: currentMatchupWeek,
          mode: currentMatchupMode,
          commentary: customComm,
          lineups,
          allMatchups: window.LEAGUE_DATA.allMatchups,
          showReportScores: matchupShowReportScores,
          theme: theme
        });
      }
    }

    function getSourceLabel(tab, subTab, season, owner) {
      if (tab === 'seasons') {
        if (subTab === 'stats') return `Records & Badges (${season})`;
        if (subTab === 'doh') return `DOH Leaderboard (${season})`;
        if (subTab === 'playoff') return `Playoff Bracket (${season})`;
        return `Seasons (${season})`;
      }
      if (tab === 'champs') return 'Championships & Rings';
      if (tab === 'h2h') return 'Head-to-Head Hub';
      if (tab === 'teams') return owner ? `${owner} Franchise` : 'Teams';
      if (tab === 'draft') return 'Draft History';
      if (tab === 'stats') return 'Career Stats';
      if (tab === 'challenges') return 'Challenges & Bounties';
      return tab ? tab.charAt(0).toUpperCase() + tab.slice(1) : 'Previous View';
    }

    function updateMatchupReturnUI() {
      const hist = window.matchupReturnHistory;
      let banner = document.getElementById('matchup-return-banner');
      let floatingBtn = document.getElementById('matchup-return-floating-btn');

      if (!hist || currentTab !== 'matchups') {
        if (banner) banner.classList.add('hidden');
        if (floatingBtn) floatingBtn.classList.add('hidden');
        return;
      }

      const bannerHtml = pickMode({
        ftlm: `
        <div class="flex items-center justify-between px-4 py-2.5 bg-ftlm-brassTint border-2 border-ftlm-brassRule text-ftlm-ink rounded-sm font-mono text-xs mb-5 shadow-sm">
          <div class="flex items-center gap-2">
            <span class="text-ftlm-brass font-bold">↩ DEEPLINK ACTIVE:</span>
            <span>Jumped from <span class="font-bold text-ftlm-green underline">${hist.sourceLabel}</span></span>
          </div>
          <button type="button" onclick="window.returnFromMatchupJump()" class="px-3 py-1.5 bg-ftlm-cotton hover:bg-ftlm-green hover:text-ftlm-cotton text-ftlm-green border border-ftlm-green rounded-sm text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer">
            <span>↩ Return to ${hist.sourceLabel}</span>
            <kbd class="px-1.5 py-0.5 bg-ftlm-sheet text-ftlm-muted border border-ftlm-rule rounded-sm text-[10px]">Esc</kbd>
          </button>
        </div>
      `,
        crt: `
        <div class="flex items-center justify-between px-4 py-2.5 bg-amber-950/80 border-2 border-amber-500/80 text-amber-300 rounded font-mono text-xs mb-5 shadow-[0_0_20px_rgba(245,158,11,0.3)]">
          <div class="flex items-center gap-2">
            <span class="text-amber-400 font-bold">↩ DEEPLINK ACTIVE:</span>
            <span>Jumped from <span class="font-bold text-amber-200 underline">${hist.sourceLabel}</span></span>
          </div>
          <button type="button" onclick="window.returnFromMatchupJump()" class="px-3 py-1.5 bg-amber-900 hover:bg-amber-800 text-amber-200 border border-amber-400 rounded text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm cursor-pointer">
            <span>↩ Return to ${hist.sourceLabel}</span>
            <kbd class="px-1.5 py-0.5 bg-black text-amber-300 border border-amber-600 rounded text-[10px]">Esc</kbd>
          </button>
        </div>
      `,
        pride: `
        <div class="flex items-center justify-between px-4 py-3 bg-amber-50/95 border-2 border-amber-300 text-amber-950 rounded-2xl text-xs mb-5 shadow-sm font-sans">
          <div class="flex items-center gap-2">
            <span class="text-amber-700 font-extrabold">↩ DEEPLINK ACTIVE:</span>
            <span>Jumped from <span class="font-bold text-purple-900 underline">${hist.sourceLabel}</span></span>
          </div>
          <button type="button" onclick="window.returnFromMatchupJump()" class="px-3.5 py-1.5 bg-amber-200 hover:bg-amber-300 text-amber-950 border border-amber-400 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm cursor-pointer">
            <span>↩ Return to ${hist.sourceLabel}</span>
            <kbd class="px-1.5 py-0.5 bg-white text-amber-900 border border-amber-300 rounded text-[10px]">Esc</kbd>
          </button>
        </div>
      `
      });

      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'matchup-return-banner';
        const tabMatchups = document.getElementById('tab-matchups');
        if (tabMatchups) tabMatchups.insertBefore(banner, tabMatchups.firstChild);
      }
      banner.innerHTML = bannerHtml;
      banner.classList.remove('hidden');

      const floatingBtnHtml = pickMode({
        ftlm: `
        <button type="button" onclick="window.returnFromMatchupJump()" class="flex items-center gap-2 px-4 py-2.5 bg-ftlm-cotton text-ftlm-green border-2 border-ftlm-green rounded-sm shadow-lg font-mono text-xs font-bold hover:bg-ftlm-green hover:text-ftlm-cotton transition-colors cursor-pointer">
          <span>↩ Return to ${hist.sourceLabel}</span>
          <kbd class="px-1.5 py-0.5 bg-ftlm-sheet text-ftlm-muted border border-ftlm-rule rounded-sm text-[10px]">Esc</kbd>
        </button>
      `,
        crt: `
        <button type="button" onclick="window.returnFromMatchupJump()" class="flex items-center gap-2 px-4 py-2.5 bg-black/95 text-amber-300 border-2 border-amber-400 rounded-lg shadow-[0_0_25px_rgba(245,158,11,0.6)] font-mono text-xs font-bold hover:bg-amber-950 hover:border-amber-300 hover:scale-105 transition-all cursor-pointer">
          <span>↩ Return to ${hist.sourceLabel}</span>
          <kbd class="px-1.5 py-0.5 bg-amber-950 text-amber-400 border border-amber-600 rounded text-[10px]">Esc</kbd>
        </button>
      `,
        pride: `
        <button type="button" onclick="window.returnFromMatchupJump()" class="flex items-center gap-2 px-4 py-2.5 bg-white/95 text-pink-700 border-2 border-pink-400 rounded-full shadow-[0_4px_20px_rgba(236,72,153,0.35)] font-sans text-xs font-extrabold hover:bg-pink-50 hover:border-pink-500 hover:scale-105 transition-all cursor-pointer">
          <span>↩ Return to ${hist.sourceLabel}</span>
          <kbd class="px-1.5 py-0.5 bg-pink-100 text-pink-700 border border-pink-300 rounded text-[10px]">Esc</kbd>
        </button>
      `
      });

      if (!floatingBtn) {
        floatingBtn = document.createElement('div');
        floatingBtn.id = 'matchup-return-floating-btn';
        floatingBtn.className = 'fixed bottom-6 right-6 z-50';
        document.body.appendChild(floatingBtn);
      }
      floatingBtn.innerHTML = floatingBtnHtml;
      floatingBtn.classList.remove('hidden');
    }

    function returnFromMatchupJump() {
      if (!window.matchupReturnHistory) return;
      const hist = window.matchupReturnHistory;
      window.matchupReturnHistory = null;
      updateMatchupReturnUI();

      switchTab(hist.tab);

      if (hist.tab === 'seasons') {
        if (hist.season && typeof selectSeason === 'function') {
          selectSeason(hist.season);
        }
        if (hist.seasonsSubTab && typeof switchSeasonsSubTab === 'function') {
          switchSeasonsSubTab(hist.seasonsSubTab);
        }
      } else if (hist.tab === 'teams') {
        if (hist.franchiseOwner && typeof selectFranchiseByName === 'function') {
          selectFranchiseByName(hist.franchiseOwner);
        }
      }

      if (typeof window !== 'undefined' && window.history && window.history.replaceState) {
        window.history.replaceState(null, null, `#${hist.tab}`);
      }

      if (typeof hist.scrollY === 'number') {
        setTimeout(() => {
          window.scrollTo({ top: hist.scrollY, behavior: 'smooth' });
        }, 100);
      }
    }

    async function jumpToMatchup(season, week, owner1 = null, owner2 = null, options = {}) {
      if (!season || !week) return;
      const s = parseInt(season);
      const w = parseInt(week);
      if (isNaN(s) || isNaN(w)) return;

      // Save previous location for Return button & hotkey
      if (currentTab !== 'matchups') {
        const sLabel = getSourceLabel(currentTab, currentSeasonsSubTab, currentSeason, currentFranchiseOwner);
        window.matchupReturnHistory = {
          tab: currentTab,
          seasonsSubTab: typeof currentSeasonsSubTab !== 'undefined' ? currentSeasonsSubTab : null,
          season: typeof currentSeason !== 'undefined' ? currentSeason : null,
          franchiseOwner: typeof currentFranchiseOwner !== 'undefined' ? currentFranchiseOwner : null,
          scrollY: window.scrollY || window.pageYOffset || 0,
          sourceLabel: sLabel
        };
      }

      // Switch to matchups tab without running default preview init (prevents preview flash & racing lineup re-render)
      switchTab('matchups', { skipMatchupsInit: true });

      // Update Return navigation UI
      updateMatchupReturnUI();

      currentMatchupSeason = s;
      currentMatchupWeek = w;
      currentMatchupManager = 'all';
      // Box score buttons always target completed matchup box scores, so toggle directly to recap mode
      currentMatchupMode = options.mode || 'recap';

      // Synchronize UI dropdowns, toggle buttons & pills
      populateMatchupSeasonDropdown();
      const seasonSelect = document.getElementById('matchup-season-select');
      if (seasonSelect) seasonSelect.value = String(s);

      const managerSelect = document.getElementById('matchup-manager-select');
      if (managerSelect) managerSelect.value = 'all';

      updateMatchupModeButtons(currentMatchupMode);

      // Update URL hash with history entry for browser Back button
      if (typeof window !== 'undefined' && window.history) {
        let newHash = `#matchups?season=${s}&week=${w}`;
        if (owner1) newHash += `&o1=${encodeURIComponent(owner1)}`;
        if (owner2) newHash += `&o2=${encodeURIComponent(owner2)}`;
        if (window.history.pushState) {
          window.history.pushState({ isMatchupJump: true }, null, newHash);
        } else if (window.history.replaceState) {
          window.history.replaceState(null, null, newHash);
        }
      }

      // Ensure lineups are loaded before rendering so the Box Score & Best Ball drawer is immediately available
      if (!leagueLineupsData && config.lineupsPath) {
        await loadY2KLineups();
      }

      // Render the matchups tab
      await renderMatchupsTab();

      // Find the card and scroll + pulse + open drawer
      setTimeout(() => {
        let card = null;
        if (owner1 && owner2) {
          const key1 = `${s}-w${w}-${[owner1, owner2].sort().join('-')}`;
          card = document.querySelector(`[data-matchup-key="${key1.replace(/"/g, '\\"')}"]`);
        }
        if (!card && owner1) {
          card = document.querySelector(`[data-season="${s}"][data-week="${w}"][data-owner1="${owner1.replace(/"/g, '\\"')}"]`)
              || document.querySelector(`[data-season="${s}"][data-week="${w}"][data-owner2="${owner1.replace(/"/g, '\\"')}"]`);
        }
        if (!card && owner2) {
          card = document.querySelector(`[data-season="${s}"][data-week="${w}"][data-owner1="${owner2.replace(/"/g, '\\"')}"]`)
              || document.querySelector(`[data-season="${s}"][data-week="${w}"][data-owner2="${owner2.replace(/"/g, '\\"')}"]`);
        }
        if (!card) {
          card = document.querySelector(`[data-season="${s}"][data-week="${w}"]`);
        }

        if (card) {
          if (typeof card.scrollIntoView === 'function') {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          if (isFtlm) {
            card.classList.add('ring-4', 'ring-ftlm-green', 'shadow-lg', 'transition-all', 'duration-500');
            setTimeout(() => {
              card.classList.remove('ring-4', 'ring-ftlm-green', 'shadow-lg');
            }, 3500);
          } else if (isCrt) {
            card.classList.add('ring-4', 'ring-amber-400', 'shadow-[0_0_30px_rgba(245,158,11,0.8)]', 'transition-all', 'duration-500');
            setTimeout(() => {
              card.classList.remove('ring-4', 'ring-amber-400', 'shadow-[0_0_30px_rgba(245,158,11,0.8)]');
            }, 3500);
          } else {
            card.classList.add('ring-4', 'ring-pink-500', 'shadow-[0_0_30px_rgba(236,72,153,0.8)]', 'transition-all', 'duration-500');
            setTimeout(() => {
              card.classList.remove('ring-4', 'ring-pink-500', 'shadow-[0_0_30px_rgba(236,72,153,0.8)]');
            }, 3500);
          }

          if (card.id && card.id.startsWith('matchup-card-')) {
            const mId = card.id.replace('matchup-card-', '');
            const content = document.getElementById(`matchup-lineup-content-${mId}`);
            if (content && content.classList.contains('hidden') && typeof window.toggleMatchupLineupBox === 'function') {
              window.toggleMatchupLineupBox(mId);
            }
          }
        }
      }, 150);
    }

// Bind top-level event handlers safely to window
if (typeof jumpToMatchup === "function") window.jumpToMatchup = jumpToMatchup;
if (typeof returnFromMatchupJump === "function") window.returnFromMatchupJump = returnFromMatchupJump;
if (typeof switchTab === "function") window.switchTab = switchTab;
if (typeof switchSeasonsSubTab === "function") window.switchSeasonsSubTab = switchSeasonsSubTab;
if (typeof selectSeason === "function") window.selectSeason = selectSeason;
if (typeof sortStandings === "function") window.sortStandings = sortStandings;
if (typeof sortWeeklyBadges === "function") window.sortWeeklyBadges = sortWeeklyBadges;
if (typeof renderStatsTable === "function") window.renderStatsTable = renderStatsTable;
if (typeof onStatsSeasonChange === "function") window.onStatsSeasonChange = onStatsSeasonChange;
if (typeof filterStats === "function") window.filterStats = filterStats;
if (typeof switchMatchupMode === "function") window.switchMatchupMode = switchMatchupMode;
if (typeof switchMatchupWeek === "function") window.switchMatchupWeek = switchMatchupWeek;
if (typeof onMatchupSeasonChange === "function") window.onMatchupSeasonChange = onMatchupSeasonChange;
if (typeof filterH2HStreaks === "function") window.filterH2HStreaks = filterH2HStreaks;
if (typeof filterH2HMatrix === "function") window.filterH2HMatrix = filterH2HMatrix;
if (typeof toggleMatrixScope === "function") window.toggleMatrixScope = toggleMatrixScope;
if (typeof toggleStreakScope === "function") window.toggleStreakScope = toggleStreakScope;
if (typeof selectH2HMatchup === "function") window.selectH2HMatchup = selectH2HMatchup;
if (typeof renderH2HComparison === "function") window.renderH2HComparison = renderH2HComparison;
if (typeof renderFranchiseProfile === "function") window.renderFranchiseProfile = renderFranchiseProfile;
if (typeof selectFranchiseByName === "function") window.selectFranchiseByName = selectFranchiseByName;
if (typeof selectManagerProfile === "function") window.selectManagerProfile = selectManagerProfile;
if (typeof selectDraftSeason === "function") window.selectDraftSeason = selectDraftSeason;
if (typeof filterPlayerDraftPicks === "function") window.filterPlayerDraftPicks = filterPlayerDraftPicks;
if (typeof toggleTitleRoster === "function") window.toggleTitleRoster = toggleTitleRoster;
if (typeof updateNavIndicator === "function") window.updateNavIndicator = updateNavIndicator;
if (typeof renderStandings === "function") window.renderStandings = renderStandings;
if (typeof renderStatRecords === "function") window.renderStatRecords = renderStatRecords;
if (typeof initH2HSelects === "function") window.initH2HSelects = initH2HSelects;
if (typeof renderChamps === "function") window.renderChamps = renderChamps;
if (typeof initTeamOwnerSelect === "function") window.initTeamOwnerSelect = initTeamOwnerSelect;
if (typeof renderAnalytics === "function") window.renderAnalytics = renderAnalytics;
if (typeof initDraftTab === "function") window.initDraftTab = initDraftTab;
if (typeof initMatchupsTab === "function") window.initMatchupsTab = initMatchupsTab;
if (typeof renderMatchupsTab === "function") window.renderMatchupsTab = renderMatchupsTab;
if (typeof renderLucideIcons === "function") window.renderLucideIcons = renderLucideIcons;
if (typeof jumpToH2H === "function") window.jumpToH2H = jumpToH2H;
if (typeof toggleMatchupReportDetails === "function") window.toggleMatchupReportDetails = toggleMatchupReportDetails;
if (typeof copyMatchupsReportText === "function") window.copyMatchupsReportText = copyMatchupsReportText;
if (typeof setModernEraFilter === "function") window.setModernEraFilter = setModernEraFilter;
if (typeof toggleModernEra === "function") window.toggleModernEra = toggleModernEra;
if (typeof selectRecordCategory === "function") window.selectRecordCategory = selectRecordCategory;
if (typeof renderWireTab === "function") window.renderWireTab = renderWireTab;
if (typeof openWireEntry === "function") window.openWireEntry = openWireEntry;
if (typeof setWireCategoryFilter === "function") window.setWireCategoryFilter = setWireCategoryFilter;
if (typeof setWireSeasonFilter === "function") window.setWireSeasonFilter = setWireSeasonFilter;
if (typeof setWireOwnerFilter === "function") window.setWireOwnerFilter = setWireOwnerFilter;
if (typeof setWireSearchQuery === "function") window.setWireSearchQuery = setWireSearchQuery;

    // Bootstrap when ready
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initApp);
      } else {
        initApp();
      }
    }

    return {
      initApp,
      switchTab,
      selectSeason,
      setModernEraFilter,
      toggleStreakScope,
      toggleMatrixScope,
      renderWireTab,
      openWireEntry
    };

}
