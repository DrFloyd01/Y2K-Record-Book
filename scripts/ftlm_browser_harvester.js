/**
 * ============================================================================
 * For the Love of Money (FTLM) — 1-Paste Yahoo Fantasy Browser Harvester
 * ============================================================================
 * Run this directly inside your Chrome or Safari DevTools Console while signed
 * into https://football.fantasysports.yahoo.com/f1/10211
 *
 * Pure vanilla JS IIFE (no import/export statements) so it pastes cleanly in
 * any browser console. When globalThis.__FTLM_HARVESTER_TEST_MODE__ === true,
 * exposes parser helpers on globalThis.__FTLM_HARVESTER_LIB__ without HUD UI.
 */

(function initFtlmBrowserHarvester() {
  'use strict';

  function normalizeText(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/\u00a0/g, ' ')
      .replace(/\u00e2\u0080\u0099|â€™/g, '’')
      .replace(/\u00e2\u0080\u0098|â€˜/g, '‘')
      .replace(/\u00e2\u0080\u009c|â€œ/g, '“')
      .replace(/\u00e2\u0080\u009d|â€\x9d/g, '”')
      .replace(/\u00e2\u0080\u0094|â€”/g, '—')
      .replace(/\u00e2\u0080\u0093|â€“/g, '–')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function looksLikePii(str) {
    const t = normalizeText(str);
    if (!t) return true;
    const lower = t.toLowerCase();
    const stripped = t.replace(/\s*commissioner$/i, '').trim().toLowerCase();
    if (!stripped || stripped === '--hidden--' || stripped === 'hidden' || stripped === 'private' || stripped === '--' || /^--?hidden--?$/i.test(stripped)) {
      return true;
    }
    if (t.includes('@') || lower.includes('mailto:') || lower.includes('tel:')) {
      return true;
    }
    // Phone-like patterns e.g. 555-123-4567, (555) 123-4567, 555.123.4567
    if (/(?:\(\d{3}\)|\b\d{3})[\s.-]*\d{3}[\s.-]*\d{4}\b/.test(t)) {
      return true;
    }
    return false;
  }

  function extractTeamIdFromHref(href) {
    if (!href) return null;
    const m = String(href).match(/(?:\/archive\/nfl\/\d+|\/(?:\d{4}\/)?f1\/\d+)\/(\d+)(?:[/?#]|$)/i);
    if (m) return parseInt(m[1], 10);
    return null;
  }

  function parseRosterPositionsStr(raw) {
    const text = normalizeText(raw);
    if (!text) return { formatted: '', counts: {} };

    const counts = {};
    const order = [];
    const tokens = text.split(',').map(s => normalizeText(s)).filter(Boolean);

    tokens.forEach(tok => {
      const multi = tok.match(/^([A-Z0-9/+_-]+)\s*x\s*(\d+)$/i);
      if (multi) {
        const slot = multi[1].toUpperCase();
        const cnt = parseInt(multi[2], 10) || 1;
        if (!counts[slot]) order.push(slot);
        counts[slot] = (counts[slot] || 0) + cnt;
      } else {
        const slot = tok.toUpperCase();
        if (!counts[slot]) order.push(slot);
        counts[slot] = (counts[slot] || 0) + 1;
      }
    });

    const formatted = order.map(slot => `${slot} x${counts[slot]}`).join(', ');
    return { formatted, counts };
  }

  function parseSettingsDoc(doc, year, leagueId) {
    const rows = [...doc.querySelectorAll('#settings-table tr, table tr')];
    const kv = {};

    rows.forEach(tr => {
      const cells = [...tr.querySelectorAll('th, td')];
      if (cells.length >= 2) {
        const k = normalizeText(cells[0].textContent).replace(/:$/, '').toLowerCase();
        const v = normalizeText(cells[1].textContent);
        if (k && !(k in kv)) {
          kv[k] = v;
        }
      }
    });

    const leagueName = kv['league name'] || 'For the Love of Money';
    const teamCount = parseInt((kv['max teams'] || '').replace(/[^\d]/g, ''), 10) || 12;
    const scoringType = kv['scoring type'] || 'Head-to-Head';
    const waiverType = kv['waiver type'] || '';
    const usesFaab = /\bfab\b|\bfaab\b/i.test(waiverType);

    let faabBudget = null;
    const faabKey = Object.keys(kv).find(k => /faab|fab|acquisition budget|waiver budget/i.test(k));
    if (faabKey) {
      const num = parseInt((kv[faabKey] || '').replace(/[^\d]/g, ''), 10);
      if (!Number.isNaN(num) && num > 0) faabBudget = num;
    }

    const playoffsRaw = kv['playoffs'] || '';
    const poTeamMatch = playoffsRaw.match(/(\d+)\s*teams?/i);
    const playoffTeamCount = poTeamMatch ? parseInt(poTeamMatch[1], 10) : 6;

    let playoffWeeks = [];
    const wkSegmentMatch = playoffsRaw.match(/weeks?\s+([\d,\s&and\-to]+)/i);
    if (wkSegmentMatch) {
      const seg = wkSegmentMatch[1];
      const rangeMatch = seg.match(/^(\d+)\s*(?:-|to)\s*(\d+)$/i);
      if (rangeMatch) {
        const start = parseInt(rangeMatch[1], 10);
        const end = parseInt(rangeMatch[2], 10);
        if (start >= 10 && end >= start && end <= 18) {
          for (let w = start; w <= end; w++) playoffWeeks.push(w);
        }
      } else {
        playoffWeeks = [...seg.matchAll(/\d+/g)]
          .map(m => parseInt(m[0], 10))
          .filter(n => n >= 10 && n <= 18);
      }
    }

    const defaultRegWeeks = year >= 2021 ? 14 : 13;
    const defaultLastWeek = year >= 2021 ? 17 : 16;
    const regularSeasonWeeks = playoffWeeks.length > 0
      ? Math.min(...playoffWeeks) - 1
      : defaultRegWeeks;
    const lastWeek = playoffWeeks.length > 0
      ? Math.max(...playoffWeeks)
      : defaultLastWeek;

    const playoffReseedingRaw = kv['playoff reseeding'] || '';
    const playoffReseeding = /^yes|true$/i.test(playoffReseedingRaw);

    const rosterPositionsRaw = kv['roster positions'] || '';
    const rosterParsed = parseRosterPositionsStr(rosterPositionsRaw);

    return {
      seasonYear: year,
      leagueId: String(leagueId || ''),
      leagueName,
      teamCount,
      scoringType,
      usesFaab,
      faabBudget,
      playoffsRaw,
      playoffTeamCount,
      playoffWeeks,
      firstWeek: 1,
      regularSeasonWeeks,
      lastWeek,
      playoffReseedingRaw,
      playoffReseeding,
      rosterPositionsRaw,
      rosterPositions: rosterParsed.formatted,
      rosterCounts: rosterParsed.counts
    };
  }

  function detectCurrentWeek(doc) {
    const flyout = doc.querySelector('.flyout-title');
    if (flyout) {
      const m = normalizeText(flyout.textContent).match(/Week\s*(\d+)/i);
      if (m) return parseInt(m[1], 10);
    }
    const html = doc.documentElement ? doc.documentElement.outerHTML : (doc.body ? doc.body.innerHTML : '');
    const jm = html.match(/"current_week"\s*:\s*"?(\d+)"?/i);
    if (jm) return parseInt(jm[1], 10);
    return null;
  }

  function parseStandingsDoc(doc, year) {
    const currentWeek = detectCurrentWeek(doc);
    let table = doc.getElementById('standingstable');

    if (!table) {
      const tables = [...doc.querySelectorAll('table')];
      table = tables.find(t => {
        const hdrText = normalizeText([...t.querySelectorAll('thead th, thead td')].map(c => c.textContent).join(' ')).toLowerCase();
        return hdrText.includes('team') && (hdrText.includes('w-l') || hdrText.includes('pf'));
      }) || null;
    }

    if (!table) {
      return { currentWeek, standings: [] };
    }

    const ths = [...table.querySelectorAll('thead tr:last-child th, thead th, thead td')];
    const headers = ths.map(th => normalizeText(th.textContent).toLowerCase());

    const findCol = (regex, fallback) => {
      const idx = headers.findIndex(h => regex.test(h));
      return idx !== -1 ? idx : fallback;
    };

    const rankCol = findCol(/\brank\b/, 0);
    const teamCol = findCol(/\bteam\b/, 1);
    const wltCol = findCol(/w-l|record/, 2);
    const pfCol = findCol(/^(?:pf|pts\s*for|points\s*for)$/, 3);
    const paCol = findCol(/^(?:pa|pts\s*against|points\s*against)$/, 4);
    const streakCol = findCol(/streak/, 5);
    const movesCol = findCol(/moves/, -1);

    const standings = [];
    const rows = [...table.querySelectorAll('tbody tr')];

    rows.forEach((tr, idx) => {
      const cells = [...tr.querySelectorAll('td')];
      if (cells.length < 4) return;

      const rankRaw = normalizeText(cells[rankCol]?.textContent || '');
      const clinchedPlayoffs = rankRaw.includes('*');
      const rankNum = parseInt(rankRaw.replace(/[^\d]/g, ''), 10) || (idx + 1);

      const teamCell = cells[teamCol];
      if (!teamCell) return;
      const links = [...teamCell.querySelectorAll('a')];
      let teamId = null;
      let teamName = '';
      for (let i = 0; i < links.length; i++) {
        const tid = extractTeamIdFromHref(links[i].getAttribute('href'));
        if (tid !== null && teamId === null) teamId = tid;
        const txt = normalizeText(links[i].textContent);
        if (txt && !teamName) teamName = txt;
      }
      if (!teamName) teamName = normalizeText(teamCell.textContent);
      if (!teamName) return;

      const wltRaw = normalizeText(cells[wltCol]?.textContent || '0-0-0');
      const recMatch = wltRaw.match(/(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?/);
      const wins = recMatch ? parseInt(recMatch[1], 10) : 0;
      const losses = recMatch ? parseInt(recMatch[2], 10) : 0;
      const ties = recMatch && recMatch[3] ? parseInt(recMatch[3], 10) : 0;

      const pf = parseFloat(normalizeText(cells[pfCol]?.textContent || '0').replace(/,/g, '')) || 0;
      const pa = parseFloat(normalizeText(cells[paCol]?.textContent || '0').replace(/,/g, '')) || 0;
      const streak = streakCol >= 0 && cells[streakCol] ? normalizeText(cells[streakCol].textContent) : '';
      const moves = movesCol >= 0 && cells[movesCol] ? (parseInt(normalizeText(cells[movesCol].textContent), 10) || 0) : null;

      standings.push({
        seasonYear: year,
        rank: rankNum,
        clinchedPlayoffs,
        teamId,
        teamName,
        wins,
        losses,
        ties,
        pointsFor: Number(pf.toFixed(2)),
        pointsAgainst: Number(pa.toFixed(2)),
        streak,
        moves
      });
    });

    return { currentWeek, standings };
  }

  function parseTeamsDoc(doc) {
    const tables = [...doc.querySelectorAll('table')];
    const targetTable = tables.find(t => {
      const links = [...t.querySelectorAll('a')];
      return links.some(a => extractTeamIdFromHref(a.getAttribute('href')) !== null);
    }) || tables[0];

    if (!targetTable) return [];

    const ths = [...targetTable.querySelectorAll('thead tr:last-child th, thead th')];
    const headers = ths.map(th => normalizeText(th.textContent).toLowerCase());
    const mgrHeaderIdx = headers.findIndex(h => /manager|owner/.test(h));

    const results = [];
    const seenIds = new Set();
    const rows = [...targetTable.querySelectorAll('tbody tr, tr')];

    rows.forEach(tr => {
      if (tr.querySelector('th') && !tr.querySelector('td')) return;
      const cells = [...tr.querySelectorAll('td')];
      if (cells.length === 0) return;

      const rowLinks = [...tr.querySelectorAll('a')];
      let teamId = null;
      let teamName = '';
      for (let i = 0; i < rowLinks.length; i++) {
        const href = rowLinks[i].getAttribute('href') || '';
        const tid = extractTeamIdFromHref(href);
        if (tid !== null) {
          if (teamId === null) teamId = tid;
          const txt = normalizeText(rowLinks[i].textContent);
          if (txt && !teamName && !looksLikePii(txt)) {
            teamName = txt;
          }
        }
      }
      if (!teamName) {
        teamName = normalizeText(cells[0].textContent);
      }
      if (!teamName) return;
      const dedupKey = teamId !== null ? `id:${teamId}` : `name:${teamName}`;
      if (seenIds.has(dedupKey)) return;
      seenIds.add(dedupKey);

      let managerName = null;
      const explicitMgrEl = tr.querySelector('.user-id, .owner-name');
      if (explicitMgrEl) {
        const cand = normalizeText(explicitMgrEl.textContent);
        if (!looksLikePii(cand) && cand !== teamName) {
          managerName = cand;
        }
      }

      if (!managerName && mgrHeaderIdx >= 0 && cells[mgrHeaderIdx]) {
        const cand = normalizeText(cells[mgrHeaderIdx].textContent);
        if (!looksLikePii(cand) && cand !== teamName && !/^\$?\d+$/.test(cand)) {
          managerName = cand;
        }
      }

      if (!managerName && mgrHeaderIdx === -1 && cells.length >= 2) {
        for (let ci = 1; ci < Math.min(cells.length, 3); ci++) {
          const cand = normalizeText(cells[ci].textContent);
          if (
            cand &&
            cand !== teamName &&
            !looksLikePii(cand) &&
            !/^\$?\d+(?:\.\d+)?$/.test(cand) &&
            !/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(cand)
          ) {
            managerName = cand;
            break;
          }
        }
      }

      results.push({
        teamId,
        teamName,
        managerName
      });
    });

    return results;
  }

  function parseMatchupWeekDoc(doc, year, week, currentWeek = null) {
    const root = doc.getElementById('matchupweek') || doc.body;
    if (!root) return [];

    const matchups = [];
    const listItems = [...root.querySelectorAll('li.Linkable, li[class*="Linkable"]')];

    function findBracketGroup(el) {
      // Walk up and look backward for a bracket/round header (Playoffs, Championship, Semifinal, Consolation, etc.)
      let cur = el;
      while (cur && cur !== root) {
        let sib = cur.previousElementSibling;
        while (sib) {
          if (!sib.matches('li.Linkable, ul')) {
            const txt = normalizeText(sib.textContent);
            if (txt && txt.length <= 80 && /(championship|consolation|playoff|semifinal|quarterfinal|wild\s*card|3rd\s*place|5th\s*place|7th\s*place|bracket)/i.test(txt)) {
              return txt;
            }
          }
          sib = sib.previousElementSibling;
        }
        cur = cur.parentElement;
      }
      return null;
    }

    if (listItems.length > 0) {
      listItems.forEach((li, idx) => {
        const dataTarget = li.getAttribute('data-target') || '';
        const anchorMatchup = li.querySelector('a[href*="/matchup"]');
        const matchupHref = dataTarget || (anchorMatchup ? anchorMatchup.getAttribute('href') : '') || null;

        let mid1 = null;
        let mid2 = null;
        if (matchupHref) {
          const m1 = matchupHref.match(/[?&]mid1=(\d+)/i);
          const m2 = matchupHref.match(/[?&]mid2=(\d+)/i);
          if (m1) mid1 = parseInt(m1[1], 10);
          if (m2) mid2 = parseInt(m2[1], 10);
        }

        const teamLinks = [...li.querySelectorAll('a.F-link, a[href*="/f1/"], a[href*="/archive/nfl/"]')];
        const teams = [];
        teamLinks.forEach(a => {
          const href = a.getAttribute('href') || '';
          const tid = extractTeamIdFromHref(href);
          if (tid !== null) {
            const name = normalizeText(a.textContent);
            if (name && (!teams.length || teams[teams.length - 1].teamId !== tid)) {
              teams.push({ teamId: tid, teamName: name });
            }
          }
        });

        const scoreEls = [...li.querySelectorAll('.Fz-lg, .score')];
        const scores = scoreEls
          .map(el => parseFloat(normalizeText(el.textContent).replace(/,/g, '')))
          .filter(n => !Number.isNaN(n));

        if (teams.length >= 2) {
          const bracketGroup = findBracketGroup(li);
          const rawS1 = scores[0] !== undefined ? scores[0] : 0.0;
          const rawS2 = scores[1] !== undefined ? scores[1] : 0.0;
          const isFinal = Boolean(
            year < 2026 ||
            (currentWeek !== null ? week < currentWeek : li.outerHTML.includes('Fw-b'))
          );
          const homeScore = isFinal ? Number(rawS1.toFixed(2)) : 0.0;
          const awayScore = isFinal ? Number(rawS2.toFixed(2)) : 0.0;
          const homeTeamId = teams[0].teamId ?? mid1;
          const awayTeamId = teams[1].teamId ?? mid2;

          matchups.push({
            matchupId: idx + 1,
            seasonYear: year,
            week,
            homeTeamId,
            homeTeam: teams[0].teamName,
            homeScore,
            awayTeamId,
            awayTeam: teams[1].teamName,
            awayScore,
            projectedHomeScore: !isFinal && scores[0] !== undefined ? Number(rawS1.toFixed(2)) : null,
            projectedAwayScore: !isFinal && scores[1] !== undefined ? Number(rawS2.toFixed(2)) : null,
            isFinal,
            bracketGroup,
            matchupHref
          });
        }
      });
    } else {
      // Fallback for non-Linkable markup
      const teamLinks = [...root.querySelectorAll('a.F-link, a[href*="/f1/"], a[href*="/archive/nfl/"]')];
      const unique = [];
      teamLinks.forEach(a => {
        const tid = extractTeamIdFromHref(a.getAttribute('href') || '');
        const name = normalizeText(a.textContent);
        if (tid !== null && name && (!unique.length || unique[unique.length - 1].teamId !== tid)) {
          unique.push({ teamId: tid, teamName: name });
        }
      });
      for (let i = 0; i + 1 < unique.length; i += 2) {
        const t1 = unique[i];
        const t2 = unique[i + 1];
        matchups.push({
          matchupId: (i / 2) + 1,
          seasonYear: year,
          week,
          homeTeamId: t1.teamId,
          homeTeam: t1.teamName,
          homeScore: 0.0,
          awayTeamId: t2.teamId,
          awayTeam: t2.teamName,
          awayScore: 0.0,
          projectedHomeScore: null,
          projectedAwayScore: null,
          isFinal: false,
          bracketGroup: null,
          matchupHref: null
        });
      }
    }

    return matchups;
  }

  function parsePlayoffBracketDoc(doc, year) {
    const entries = [];
    const containers = [...doc.querySelectorAll('[class*="bracket"], [id*="playoff"], .matchup, li.Linkable, tr')];

    containers.forEach(el => {
      const links = [...el.querySelectorAll('a[href*="/f1/"], a[href*="/archive/nfl/"]')];
      const teams = [];
      links.forEach(a => {
        const tid = extractTeamIdFromHref(a.getAttribute('href') || '');
        const txt = normalizeText(a.textContent);
        if (tid !== null && txt && (!teams.length || teams[teams.length - 1].teamId !== tid)) {
          teams.push({ teamId: tid, teamName: txt });
        }
      });
      if (teams.length >= 2) {
        const scores = [...el.querySelectorAll('.Fz-lg, .score, .Fw-b')]
          .map(s => parseFloat(normalizeText(s.textContent)))
          .filter(n => !Number.isNaN(n) && n >= 0 && n <= 400);

        let roundLabel = null;
        let p = el.parentElement;
        while (p && !roundLabel) {
          const h = p.querySelector('h2, h3, h4');
          if (h) {
            const ht = normalizeText(h.textContent);
            if (/(quarterfinal|semifinal|championship|consolation|3rd\s*place|final|round\s*\d)/i.test(ht)) {
              roundLabel = ht;
            }
          }
          p = p.parentElement;
        }

        const key = `${teams[0].teamId}_${teams[1].teamId}_${roundLabel || ''}`;
        if (!entries.some(e => e._key === key)) {
          entries.push({
            _key: key,
            seasonYear: year,
            roundLabel,
            homeTeamId: teams[0].teamId,
            homeTeam: teams[0].teamName,
            homeScore: scores[0] ?? null,
            awayTeamId: teams[1].teamId,
            awayTeam: teams[1].teamName,
            awayScore: scores[1] ?? null
          });
        }
      }
    });

    return {
      hasBracket: entries.length > 0,
      entries: entries.map(({ _key, ...rest }) => rest)
    };
  }

  function parseAllTimeTableDoc(doc) {
    const tbl = doc.getElementById('alltimetable');
    if (!tbl) return [];

    const podiums = [];
    const rows = [...tbl.querySelectorAll('tbody tr')];
    rows.forEach(tr => {
      const cells = [...tr.querySelectorAll('td')];
      if (cells.length < 4) return;
      const yearNum = parseInt(normalizeText(cells[0].textContent), 10);
      if (!yearNum || yearNum < 1995 || yearNum > 2050) return;

      const extractPlace = cell => {
        const links = [...cell.querySelectorAll('a')];
        let teamId = null;
        let teamName = '';
        let href = null;
        links.forEach(a => {
          const h = a.getAttribute('href') || '';
          const tid = extractTeamIdFromHref(h);
          if (tid !== null) {
            if (teamId === null) {
              teamId = tid;
              href = h;
            }
          }
          const txt = normalizeText(a.textContent);
          if (txt && !teamName) teamName = txt;
        });
        if (!teamName) teamName = normalizeText(cell.textContent);
        if (!teamName || teamName === '--') return null;
        return { teamId, teamName, href };
      };

      const yearLink = cells[0].querySelector('a')?.getAttribute('href') || cells[0].getAttribute('data-target') || null;
      podiums.push({
        seasonYear: yearNum,
        leagueUrl: yearLink,
        first: extractPlace(cells[1]),
        second: extractPlace(cells[2]),
        third: extractPlace(cells[3])
      });
    });

    return podiums;
  }

  function parseBoxScoreDoc(doc, year, week, fallbackHome = null, fallbackAway = null) {
    const header = doc.querySelector('#matchup-header, .matchup-header, #matchup-detail');
    let home = {
      teamId: fallbackHome?.teamId ?? null,
      teamName: fallbackHome?.teamName ?? 'Team 1',
      managerName: null,
      headerScore: null
    };
    let away = {
      teamId: fallbackAway?.teamId ?? null,
      teamName: fallbackAway?.teamName ?? 'Team 2',
      managerName: null,
      headerScore: null
    };

    const extractHeaderSide = (container, target) => {
      if (!container) return;
      const link = container.querySelector('.Fz-xxl a, .Fz-xxxl a, a.F-link, a.name');
      if (link) {
        const txt = normalizeText(link.textContent);
        if (txt) target.teamName = txt;
        const tid = extractTeamIdFromHref(link.getAttribute('href') || '');
        if (tid !== null) target.teamId = tid;
      } else {
        const nameEl = container.querySelector('.Fz-xxl, .Fz-xxxl');
        const txt = normalizeText(nameEl?.textContent || '');
        if (txt && Number.isNaN(Number(txt))) target.teamName = txt;
      }
      const mgrEl = container.querySelector('.user-id, .owner-name');
      if (mgrEl) {
        const mgr = normalizeText(mgrEl.textContent);
        if (!looksLikePii(mgr)) target.managerName = mgr;
      }
      const scoreEl = container.querySelector('.Fz-xxl.Ta-end, .Fz-xxl.Ta-start, .Fz-xxxl, .score');
      if (scoreEl) {
        const val = parseFloat(normalizeText(scoreEl.textContent).replace(/,/g, ''));
        if (!Number.isNaN(val)) target.headerScore = Number(val.toFixed(2));
      }
    };

    if (header) {
      const teamDivs = [...header.querySelectorAll('.Grid-u-1-3, .team-header')];
      if (teamDivs.length >= 3) {
        extractHeaderSide(teamDivs[0], home);
        extractHeaderSide(teamDivs[2], away);
      } else if (teamDivs.length >= 2) {
        extractHeaderSide(teamDivs[0], home);
        extractHeaderSide(teamDivs[1], away);
      } else {
        const hLinks = [...header.querySelectorAll('a.F-link, a[href*="/f1/"], a[href*="/archive/nfl/"]')];
        const unique = [];
        hLinks.forEach(a => {
          const tid = extractTeamIdFromHref(a.getAttribute('href') || '');
          const txt = normalizeText(a.textContent);
          if (tid !== null && txt && (!unique.length || unique[unique.length - 1].teamId !== tid)) {
            unique.push({ teamId: tid, teamName: txt });
          }
        });
        if (unique[0]) {
          home.teamId = unique[0].teamId;
          home.teamName = unique[0].teamName;
        }
        if (unique[1]) {
          away.teamId = unique[1].teamId;
          away.teamName = unique[1].teamName;
        }
      }

      if (home.headerScore === null || away.headerScore === null) {
        const hScores = [...header.querySelectorAll('.Fz-xxl, .Fz-xxxl')]
          .map(e => normalizeText(e.textContent))
          .filter(t => /^\d+(?:\.\d+)?$/.test(t))
          .map(t => Number(parseFloat(t).toFixed(2)));
        if (home.headerScore === null && hScores[0] !== undefined) home.headerScore = hScores[0];
        if (away.headerScore === null && hScores[1] !== undefined) away.headerScore = hScores[1];
      }
    }

    // Fallback team links across doc if still default
    if (home.teamName === 'Team 1' || away.teamName === 'Team 2') {
      const docLinks = [...doc.querySelectorAll('a.F-link')];
      const unique = [];
      docLinks.forEach(a => {
        const tid = extractTeamIdFromHref(a.getAttribute('href') || '');
        const txt = normalizeText(a.textContent);
        if (tid !== null && txt && (!unique.length || unique[unique.length - 1].teamId !== tid)) {
          unique.push({ teamId: tid, teamName: txt });
        }
      });
      if (unique[0] && home.teamName === 'Team 1') {
        home.teamId = home.teamId ?? unique[0].teamId;
        home.teamName = unique[0].teamName;
      }
      if (unique[1] && away.teamName === 'Team 2') {
        away.teamId = away.teamId ?? unique[1].teamId;
        away.teamName = unique[1].teamName;
      }
    }

    const allTables = [...doc.querySelectorAll('table')];
    const playerTables = allTables.filter(tbl => {
      const t = (tbl.textContent || '').toLowerCase();
      return t.includes('pos') && (t.includes('fan pts') || t.includes('pts') || t.includes('player'));
    });

    const table1 = doc.getElementById('statTable1') || doc.querySelector('#statTable1, table[id*="statTable1"]') || playerTables[0] || null;
    const table2 = doc.getElementById('statTable2') || doc.querySelector('#statTable2, table[id*="statTable2"]') || playerTables[1] || null;

    function detectColumns(table) {
      const theadRow = table.querySelector('thead tr:last-child') || table.querySelector('thead tr');
      const ths = theadRow ? [...theadRow.querySelectorAll('th, td')] : [];

      const statsCols = [];
      const playerCols = [];
      const projCols = [];
      const ptsCols = [];
      const posCols = [];

      ths.forEach((th, idx) => {
        const text = normalizeText(th.textContent).toLowerCase();
        const title = normalizeText(th.title || '').toLowerCase();
        const cls = th.className || '';
        if (text === 'stats' || text.includes('stat')) statsCols.push(idx);
        if (text === 'player' || text.includes('player')) playerCols.push(idx);
        if (text === 'proj' || text.includes('proj')) projCols.push(idx);
        if (title.includes('fantasy points') || text === 'fan pts' || text === 'pts') ptsCols.push(idx);
        if (text === 'pos' || cls.includes('Bdrstart')) posCols.push({ idx, cls });
      });

      let posCol = -1;
      const visiblePos = posCols.find(p => !/\bHidden\b/i.test(p.cls) && (p.cls.includes('Ta-c') || p.cls.includes('Bdrstart')));
      if (visiblePos) {
        posCol = visiblePos.idx;
      } else if (posCols.length > 0) {
        posCol = posCols[Math.floor(posCols.length / 2)].idx;
      }

      // Standard Yahoo 11-column fallback
      if (ths.length >= 11 && (playerCols.length < 2 || ptsCols.length < 2)) {
        return {
          t1Stats: 0, t1Player: 1, t1Proj: 2, t1Pts: 3, posCol: 5,
          t2Pts: 7, t2Proj: 8, t2Player: 9, t2Stats: 10
        };
      }

      if (posCol === -1) posCol = Math.floor(Math.max(ths.length, 11) / 2);

      return {
        t1Stats: statsCols[0] ?? -1,
        t1Player: playerCols[0] ?? 1,
        t1Proj: projCols[0] ?? -1,
        t1Pts: ptsCols[0] ?? 3,
        posCol,
        t2Pts: ptsCols[1] ?? (ths.length >= 11 ? 7 : Math.max(posCol + 1, 5)),
        t2Proj: projCols[1] ?? -1,
        t2Player: playerCols[1] ?? (ths.length >= 11 ? 9 : Math.max(posCol + 2, 6)),
        t2Stats: statsCols[1] ?? -1
      };
    }

    function parsePlayerCell(cell, statsCell, ptsCell, projCell, rawSlot, isBench) {
      if (!cell) return null;
      const nameEl = cell.querySelector('.ysf-player-name a.name, a.ysf-player-name, a.F-link, a.name');
      const playerName = normalizeText(nameEl ? nameEl.textContent : '');
      if (!playerName || playerName === '(Empty)' || playerName === 'Empty' || /^total$/i.test(playerName)) {
        return null;
      }

      let nflTeam = '';
      let rawPos = rawSlot;
      const nameContainer = cell.querySelector('.ysf-player-name');
      const teamPosEl = (nameContainer && nameContainer.querySelector('span.Fz-xxs')) ||
        [...cell.querySelectorAll('span.Fz-xxs')].find(sp => /^[A-Za-z]{2,4}\s*-\s*[A-Za-z/,]+$/.test(normalizeText(sp.textContent)));

      if (teamPosEl) {
        const subTxt = normalizeText(teamPosEl.textContent);
        const tpMatch = subTxt.match(/^([A-Za-z]{2,4})\s*-\s*([A-Za-z/,]+)$/);
        if (tpMatch) {
          nflTeam = tpMatch[1].trim();
          rawPos = tpMatch[2].trim();
        }
      }

      const rawPtsTxt = normalizeText(ptsCell ? ptsCell.textContent : '0').replace(/,/g, '');
      const points = Number((parseFloat(rawPtsTxt) || 0).toFixed(2));
      const rawProjTxt = projCell ? normalizeText(projCell.textContent).replace(/,/g, '') : '';
      const projectedPoints = rawProjTxt ? Number((parseFloat(rawProjTxt) || 0).toFixed(2)) : 0;
      const statLine = statsCell ? normalizeText(statsCell.textContent) : '';

      return {
        slot: isBench ? 'BN' : rawSlot,
        playerName,
        nflTeam,
        rawPos,
        points,
        projectedPoints,
        statLine,
        isBench
      };
    }

    function extractTable(table, isBench) {
      if (!table) return { p1: [], p2: [], total1: null, total2: null };
      const cols = detectColumns(table);
      const p1 = [];
      const p2 = [];
      let total1 = null;
      let total2 = null;

      const rows = [...table.querySelectorAll('tbody tr, tr')];
      rows.forEach(tr => {
        if (tr.querySelector('th') && !tr.querySelector('td')) return;
        const cells = [...tr.querySelectorAll('td')];
        if (cells.length <= Math.max(cols.t1Player, cols.t1Pts, cols.posCol, cols.t2Pts, cols.t2Player)) return;

        const rawSlot = normalizeText(cells[cols.posCol]?.textContent || (isBench ? 'BN' : 'FLEX')).toUpperCase();
        const isTotalRow = (tr.classList.contains('Last') && /\btotal\b/i.test(tr.textContent)) || /^total$/i.test(rawSlot);
        if (isTotalRow) {
          const t1Val = parseFloat(normalizeText(cells[cols.t1Pts]?.textContent || '').replace(/,/g, ''));
          const t2Val = parseFloat(normalizeText(cells[cols.t2Pts]?.textContent || '').replace(/,/g, ''));
          if (!Number.isNaN(t1Val)) total1 = Number(t1Val.toFixed(2));
          if (!Number.isNaN(t2Val)) total2 = Number(t2Val.toFixed(2));
          return;
        }

        if (!rawSlot || rawSlot === 'POS') return;

        const side1 = parsePlayerCell(
          cells[cols.t1Player],
          cols.t1Stats >= 0 ? cells[cols.t1Stats] : null,
          cells[cols.t1Pts],
          cols.t1Proj >= 0 ? cells[cols.t1Proj] : null,
          rawSlot,
          isBench
        );
        if (side1) p1.push(side1);

        const side2 = parsePlayerCell(
          cells[cols.t2Player],
          cols.t2Stats >= 0 ? cells[cols.t2Stats] : null,
          cells[cols.t2Pts],
          cols.t2Proj >= 0 ? cells[cols.t2Proj] : null,
          rawSlot,
          isBench
        );
        if (side2) p2.push(side2);
      });

      return { p1, p2, total1, total2 };
    }

    const starters = extractTable(table1, false);
    const bench = extractTable(table2, true);

    const starterSum1 = Number(starters.p1.reduce((acc, p) => acc + p.points, 0).toFixed(2));
    const starterSum2 = Number(starters.p2.reduce((acc, p) => acc + p.points, 0).toFixed(2));

    const actualScore1 = home.headerScore ?? starters.total1 ?? starterSum1;
    const actualScore2 = away.headerScore ?? starters.total2 ?? starterSum2;

    return {
      seasonYear: year,
      week,
      homeTeam: {
        teamId: home.teamId,
        teamName: home.teamName,
        managerName: home.managerName,
        actualScore: actualScore1,
        starters: starters.p1,
        bench: bench.p1
      },
      awayTeam: {
        teamId: away.teamId,
        teamName: away.teamName,
        managerName: away.managerName,
        actualScore: actualScore2,
        starters: starters.p2,
        bench: bench.p2
      }
    };
  }

  function extractSeasonLinksFromHtml(html, currentYear = 2026) {
    const byYear = {};
    const str = String(html || '');

    // Pattern 1: /YYYY/f1/LEAGUE_ID
    for (const m of str.matchAll(/(?:https?:\/\/football\.fantasysports\.yahoo\.com)?\/(20\d{2})\/f1\/(\d+)/gi)) {
      const yr = parseInt(m[1], 10);
      const lid = m[2];
      if (yr >= 2000 && yr <= 2050 && lid) {
        byYear[yr] = {
          year: yr,
          leagueId: lid,
          basePath: `/${yr}/f1/${lid}`,
          source: 'url'
        };
      }
    }

    // Pattern 2: /archive/nfl/YYYY/LEAGUE_ID
    for (const m of str.matchAll(/(?:https?:\/\/football\.fantasysports\.yahoo\.com)?\/archive\/nfl\/(20\d{2})\/(\d+)/gi)) {
      const yr = parseInt(m[1], 10);
      const lid = m[2];
      if (yr >= 2000 && yr <= 2050 && lid && !byYear[yr]) {
        byYear[yr] = {
          year: yr,
          leagueId: lid,
          basePath: `/archive/nfl/${yr}/${lid}`,
          source: 'archive_url'
        };
      }
    }

    // Pattern 3: JSON renew key e.g. "renew":"449_98765" or "renew_league_id":"98765"
    for (const m of str.matchAll(/"renew(?:_league_id)?"\s*:\s*"(?:\d+_)?(\d+)"/gi)) {
      const lid = m[1];
      const prevYear = currentYear - 1;
      if (lid && prevYear >= 2000 && !byYear[prevYear]) {
        byYear[prevYear] = {
          year: prevYear,
          leagueId: lid,
          basePath: `/${prevYear}/f1/${lid}`,
          source: 'renew'
        };
      }
    }

    return byYear;
  }

  function isRateLimitStatus(status) {
    return status === 999 || status === 429;
  }

  function isRetryableHttpStatus(status) {
    return isRateLimitStatus(status) || status >= 500;
  }

  // Expose pure functions for unit tests & debugging
  const lib = {
    normalizeText,
    looksLikePii,
    extractTeamIdFromHref,
    parseRosterPositionsStr,
    parseSettingsDoc,
    detectCurrentWeek,
    parseStandingsDoc,
    parseTeamsDoc,
    parseMatchupWeekDoc,
    parsePlayoffBracketDoc,
    parseAllTimeTableDoc,
    parseBoxScoreDoc,
    extractSeasonLinksFromHtml,
    isRateLimitStatus,
    isRetryableHttpStatus
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.__FTLM_HARVESTER_LIB__ = lib;
  }

  if (typeof globalThis !== 'undefined' && globalThis.__FTLM_HARVESTER_TEST_MODE__ === true) {
    return;
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  // ==========================================================================
  // Interactive Browser Console HUD & Crawler
  // ==========================================================================

  const existingHud = document.getElementById('ftlm-harvester-hud');
  if (existingHud) existingHud.remove();

  let stopRequested = false;
  let allTimePodiumsGlobal = [];

  const sleep = ms => new Promise(res => setTimeout(res, ms));

  async function interruptibleSleep(ms) {
    const step = 250;
    let remaining = ms;
    while (remaining > 0 && !stopRequested) {
      await sleep(Math.min(step, remaining));
      remaining -= step;
    }
  }

  function parseHtmlString(html) {
    return new DOMParser().parseFromString(html, 'text/html');
  }

  function isInvalidOrLoginResponse(url, finalUrl, html) {
    if (finalUrl && /login\.yahoo\.com/i.test(finalUrl)) return true;
    if (!html || html.length < 500) return true;
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1] : '';
    if (/document you requested was not found|sign in \| yahoo/i.test(title)) return true;
    return false;
  }

  async function fetchYahooText(pathOrUrl, maxAttempts = 4, onStatus = null) {
    const url = pathOrUrl.startsWith('http')
      ? pathOrUrl
      : `https://football.fantasysports.yahoo.com${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;

    const rateCooldowns = [15000, 35000, 75000];
    let lastErr = null;
    let lastRateLimitStatus = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      if (stopRequested) {
        return { ok: false, aborted: true, error: 'Stopped by user', html: '' };
      }

      lastRateLimitStatus = null;
      try {
        const res = await fetch(url, { credentials: 'include' });
        const text = await res.text();
        if (isRateLimitStatus(res.status)) {
          lastRateLimitStatus = res.status;
          lastErr = new Error(`HTTP ${res.status}`);
        } else if (res.status >= 500) {
          lastErr = new Error(`HTTP ${res.status}`);
        } else if (!res.ok) {
          return { ok: false, status: res.status, finalUrl: res.url, html: text };
        } else if (isInvalidOrLoginResponse(url, res.url, text)) {
          return { ok: false, status: res.status, finalUrl: res.url, html: text, redirectedOrMissing: true };
        } else {
          return { ok: true, status: res.status, finalUrl: res.url, html: text };
        }
      } catch (err) {
        lastErr = err;
      }

      if (attempt < maxAttempts && !stopRequested) {
        if (lastRateLimitStatus) {
          const waitMs = rateCooldowns[Math.min(attempt - 1, rateCooldowns.length - 1)];
          let remaining = waitMs;
          while (remaining > 0 && !stopRequested) {
            if (typeof onStatus === 'function') {
              onStatus(`⏳ Yahoo HTTP ${lastRateLimitStatus} rate limit — cooling down ${Math.ceil(remaining / 1000)}s (retry ${attempt}/${maxAttempts - 1})...`);
            }
            const chunk = Math.min(1000, remaining);
            await interruptibleSleep(chunk);
            remaining -= chunk;
          }
        } else {
          await interruptibleSleep(600 * Math.pow(2, attempt - 1));
        }
      }
    }

    if (lastRateLimitStatus) {
      return {
        ok: false,
        rateLimited: true,
        status: lastRateLimitStatus,
        error: `HTTP ${lastRateLimitStatus}`,
        html: ''
      };
    }

    return { ok: false, error: lastErr ? lastErr.message : 'Fetch failed', html: '' };
  }

  async function resolveSeasonBasePath(year, leagueId, onStatus = null) {
    const candidates = year >= 2026
      ? [`/f1/${leagueId}`, `/${year}/f1/${leagueId}`]
      : [`/${year}/f1/${leagueId}`, `/archive/nfl/${year}/${leagueId}`, `/f1/${leagueId}`];

    for (let i = 0; i < candidates.length; i++) {
      if (stopRequested) return null;
      const bp = candidates[i];
      const probe = await fetchYahooText(bp, 3, onStatus);
      if (probe.ok) {
        return { basePath: bp, homeHtml: probe.html };
      }
      if (probe.rateLimited) {
        return { rateLimited: true, status: probe.status, error: probe.error };
      }
    }
    return null;
  }

  function detectCurrentLocationLeague() {
    const p = window.location.pathname || '';
    const m1 = p.match(/^\/(20\d{2})\/f1\/(\d+)/i);
    if (m1) return { year: parseInt(m1[1], 10), leagueId: m1[2], basePath: `/${m1[1]}/f1/${m1[2]}` };
    const m2 = p.match(/^\/archive\/nfl\/(20\d{2})\/(\d+)/i);
    if (m2) return { year: parseInt(m2[1], 10), leagueId: m2[2], basePath: `/archive/nfl/${m2[1]}/${m2[2]}` };
    const m3 = p.match(/^\/f1\/(\d+)/i);
    if (m3) return { year: 2026, leagueId: m3[1], basePath: `/f1/${m3[1]}` };
    return { year: 2026, leagueId: '10211', basePath: '/f1/10211' };
  }

  // Create Floating HUD
  const hud = document.createElement('div');
  hud.id = 'ftlm-harvester-hud';
  hud.style.cssText = [
    'position:fixed', 'bottom:16px', 'right:16px', 'width:390px', 'max-width:95vw',
    'background:#0c1411', 'color:#e6e1d5', 'border:2px solid #b4924c',
    'border-radius:10px', 'padding:14px', 'z-index:999999',
    'font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace',
    'box-shadow:0 16px 40px rgba(0,0,0,0.65)', 'font-size:12px', 'line-height:1.4'
  ].join(';');

  hud.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #234234;padding-bottom:8px;margin-bottom:10px;">
      <div>
        <div style="font-weight:800;color:#e3c47a;font-size:13px;letter-spacing:0.5px;">💰 FTLM YAHOO HARVESTER</div>
        <div style="font-size:10px;color:#8aa899;">For the Love of Money • Multi-Season Exporter</div>
      </div>
      <button id="ftlm-close-btn" title="Close" style="background:transparent;border:none;color:#8aa899;font-size:15px;cursor:pointer;padding:2px 6px;">✕</button>
    </div>

    <div id="ftlm-status" style="background:#12201b;border:1px solid #234234;border-radius:6px;padding:7px 9px;margin-bottom:10px;color:#93e5b8;font-size:11px;">
      🔍 Scanning Yahoo Fantasy history...
    </div>

    <label style="display:block;font-size:11px;color:#cbb279;font-weight:700;margin-bottom:4px;">
      Seasons to Harvest (<code>YYYY: leagueId</code> or <code>YYYY: id @ wk[-end]</code>, one per line):
    </label>
    <textarea id="ftlm-seasons-input" rows="6" style="width:100%;box-sizing:border-box;background:#070d0b;color:#f3efe6;border:1px solid #2b4d3d;border-radius:6px;padding:7px;font-family:inherit;font-size:11px;margin-bottom:8px;resize:vertical;"></textarea>

    <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:10px;font-size:11px;">
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
        <input type="checkbox" id="ftlm-opt-lineups" checked />
        <span>Harvest full box score lineups (starters + bench)</span>
      </label>
      <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
        <input type="checkbox" id="ftlm-opt-skip-future" checked />
        <span>Skip incomplete/future box scores (keep Wk 14 pairings)</span>
      </label>
      <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px;">
        <span>Delay (ms, safer &ge; 600):</span>
        <input type="number" id="ftlm-opt-delay" value="600" min="200" max="5000" step="50" style="width:74px;background:#070d0b;color:#f3efe6;border:1px solid #2b4d3d;border-radius:4px;padding:3px 6px;font-family:inherit;font-size:11px;" />
      </label>
    </div>

    <div id="ftlm-progress-wrap" style="margin-bottom:10px;display:none;">
      <div style="background:#070d0b;border:1px solid #234234;border-radius:999px;height:8px;overflow:hidden;">
        <div id="ftlm-progress-bar" style="width:0%;height:100%;background:linear-gradient(90deg,#16a34a,#eab308);transition:width 0.2s;"></div>
      </div>
      <div id="ftlm-progress-detail" style="font-size:10px;color:#8aa899;margin-top:4px;">Ready</div>
    </div>

    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button id="ftlm-start-btn" style="flex:1;background:#166534;color:#fff;border:1px solid #22c55e;border-radius:6px;padding:7px 10px;font-weight:700;cursor:pointer;font-size:11px;">▶ Start Harvest</button>
      <button id="ftlm-stop-btn" disabled style="background:#451a03;color:#fed7aa;border:1px solid #b45309;border-radius:6px;padding:7px 10px;font-weight:700;cursor:pointer;font-size:11px;opacity:0.5;">⏹ Stop</button>
      <button id="ftlm-dl-btn" disabled style="background:#78350f;color:#fef3c7;border:1px solid #eab308;border-radius:6px;padding:7px 10px;font-weight:700;cursor:pointer;font-size:11px;opacity:0.5;">📥 Download JSON</button>
      <button id="ftlm-copy-btn" disabled style="background:#1e293b;color:#e2e8f0;border:1px solid #64748b;border-radius:6px;padding:7px 10px;font-weight:700;cursor:pointer;font-size:11px;opacity:0.5;">📋 Copy JSON</button>
    </div>
  `;

  document.body.appendChild(hud);

  const statusEl = document.getElementById('ftlm-status');
  const seasonsTa = document.getElementById('ftlm-seasons-input');
  const startBtn = document.getElementById('ftlm-start-btn');
  const stopBtn = document.getElementById('ftlm-stop-btn');
  const dlBtn = document.getElementById('ftlm-dl-btn');
  const copyBtn = document.getElementById('ftlm-copy-btn');
  const closeBtn = document.getElementById('ftlm-close-btn');
  const progressWrap = document.getElementById('ftlm-progress-wrap');
  const progressBar = document.getElementById('ftlm-progress-bar');
  const progressDetail = document.getElementById('ftlm-progress-detail');

  function setStatus(msg, color = '#93e5b8') {
    statusEl.textContent = msg;
    statusEl.style.color = color;
  }

  function renderSeasonTextArea(discoveredMap) {
    const years = Object.keys(discoveredMap)
      .map(y => parseInt(y, 10))
      .sort((a, b) => b - a);
    seasonsTa.value = years.map(y => `${y}: ${discoveredMap[y].leagueId}`).join('\n');
  }

  function parseSeasonsTextArea() {
    const lines = seasonsTa.value.split('\n').map(l => l.trim()).filter(Boolean);
    const list = [];
    lines.forEach(line => {
      const m = line.match(/^(20\d{2})\s*[:=\-\s]+\s*(\d+)(?:\s*@\s*(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?)?/);
      if (m) {
        const startWeek = m[3] ? parseInt(m[3], 10) : null;
        const endWeek = m[4] ? parseInt(m[4], 10) : startWeek;
        list.push({ year: parseInt(m[1], 10), leagueId: m[2], startWeek, endWeek });
      }
    });
    return list.sort((a, b) => b.year - a.year);
  }

  function triggerDownload(payload) {
    const years = Object.keys(payload.seasons || {}).map(Number).filter(Boolean);
    const minY = years.length ? Math.min(...years) : 2026;
    const maxY = years.length ? Math.max(...years) : 2026;
    const filename = `ftlm_yahoo_harvest_${minY}_${maxY}.json`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return filename;
  }

  async function copyJsonPayload(payload) {
    const jsonStr = JSON.stringify(payload, null, 2);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(jsonStr);
        return jsonStr.length;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = jsonStr;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (!ok) {
      throw new Error('Clipboard write blocked by browser');
    }
    return jsonStr.length;
  }

  closeBtn.addEventListener('click', () => {
    stopRequested = true;
    hud.remove();
  });

  stopBtn.addEventListener('click', () => {
    stopRequested = true;
    stopBtn.disabled = true;
    stopBtn.style.opacity = '0.5';
    setStatus('⏹ Stopping after current request — partial data preserved.', '#fbbf24');
  });

  dlBtn.addEventListener('click', () => {
    if (window.__FTLM_HARVEST__) {
      const fn = triggerDownload(window.__FTLM_HARVEST__);
      setStatus(`📥 Downloaded ${fn}`, '#93e5b8');
    }
  });

  copyBtn.addEventListener('click', async () => {
    if (!window.__FTLM_HARVEST__) return;
    try {
      const bytes = await copyJsonPayload(window.__FTLM_HARVEST__);
      setStatus(`📋 Copied ${bytes.toLocaleString()} bytes (${(bytes / 1024).toFixed(1)} KB) JSON to clipboard!`, '#93e5b8');
    } catch (err) {
      setStatus(`⚠️ Clipboard blocked (${err.message}). Try copy(JSON.stringify(window.__FTLM_HARVEST__)) in Console.`, '#fbbf24');
    }
  });

  // Auto-discovery on load
  async function discoverSeasons() {
    const cur = detectCurrentLocationLeague();
    const discovered = {
      [cur.year]: { year: cur.year, leagueId: cur.leagueId, basePath: cur.basePath, source: 'location' }
    };

    try {
      Object.assign(discovered, extractSeasonLinksFromHtml(document.documentElement.outerHTML, cur.year));
      renderSeasonTextArea(discovered);

      // Primary Yahoo league history source: ?module=standings&lhst=alltime
      const allTimeRes = await fetchYahooText(`${cur.basePath}?module=standings&lhst=alltime`, 2);
      if (allTimeRes.ok) {
        const foundFromAllTime = extractSeasonLinksFromHtml(allTimeRes.html, cur.year);
        Object.keys(foundFromAllTime).forEach(y => {
          if (!discovered[y]) discovered[y] = foundFromAllTime[y];
        });
        const atDoc = parseHtmlString(allTimeRes.html);
        allTimePodiumsGlobal = parseAllTimeTableDoc(atDoc);
      }

      // Secondary checks: /history and /settings for renew chains
      const histRes = await fetchYahooText(`${cur.basePath}/history`, 1);
      if (histRes.ok) {
        const foundHist = extractSeasonLinksFromHtml(histRes.html, cur.year);
        Object.keys(foundHist).forEach(y => {
          if (!discovered[y]) discovered[y] = foundHist[y];
        });
      }

      // Walk renew chain backwards if needed down to 2017
      let checkYear = cur.year;
      while (checkYear > 2017) {
        const entry = discovered[checkYear];
        if (!entry) break;
        if (!discovered[checkYear - 1]) {
          const resolved = await resolveSeasonBasePath(entry.year, entry.leagueId);
          if (resolved && resolved.homeHtml) {
            const chainFound = extractSeasonLinksFromHtml(resolved.homeHtml, entry.year);
            Object.keys(chainFound).forEach(y => {
              if (!discovered[y]) discovered[y] = chainFound[y];
            });
          }
        }
        checkYear--;
      }

      // Preserve current location league entry cleanly
      discovered[cur.year] = { year: cur.year, leagueId: cur.leagueId, basePath: cur.basePath, source: 'location' };
      renderSeasonTextArea(discovered);

      const count = Object.keys(discovered).length;
      setStatus(
        count > 1
          ? `✅ Discovered ${count} seasons (${Math.min(...Object.keys(discovered).map(Number))}–${Math.max(...Object.keys(discovered).map(Number))}). Edit list if needed & click Start.`
          : `⚠️ Found 1 season (${cur.year}: ${cur.leagueId}). Add earlier YYYY: ID lines above if needed.`,
        count > 1 ? '#93e5b8' : '#fbbf24'
      );
    } catch (err) {
      renderSeasonTextArea(discovered);
      setStatus(`⚠️ Discovery partial (${err.message}). Review list & click Start.`, '#fbbf24');
    }
  }

  startBtn.addEventListener('click', async () => {
    const targets = parseSeasonsTextArea();
    if (targets.length === 0) {
      setStatus('❌ Add at least one "YYYY: leagueId" line first.', '#f87171');
      return;
    }

    const includeLineups = document.getElementById('ftlm-opt-lineups').checked;
    const skipFuture = document.getElementById('ftlm-opt-skip-future').checked;
    const delayRaw = parseInt(document.getElementById('ftlm-opt-delay').value, 10);
    const baseDelay = Math.max(200, Math.min(5000, Number.isNaN(delayRaw) ? 600 : delayRaw));
    const politePause = () => interruptibleSleep(baseDelay + Math.floor(Math.random() * 250));
    const onRateStatus = msg => setStatus(msg, '#fbbf24');

    stopRequested = false;
    let rateLimitedStopped = false;
    let rateLimitContext = '';

    startBtn.disabled = true;
    startBtn.style.opacity = '0.5';
    stopBtn.disabled = false;
    stopBtn.style.opacity = '1';
    dlBtn.disabled = false;
    dlBtn.style.opacity = '1';
    copyBtn.disabled = false;
    copyBtn.style.opacity = '1';
    progressWrap.style.display = 'block';

    const harvest = {
      schemaVersion: '1.0',
      leagueName: 'For the Love of Money',
      harvestedAt: new Date().toISOString(),
      allTimePodiums: allTimePodiumsGlobal,
      seasons: {},
      errors: []
    };
    window.__FTLM_HARVEST__ = harvest;

    const totalStepsEstimate = targets.length * 17;
    let completedSteps = 0;
    const updateProgress = (label) => {
      const pct = Math.min(100, Math.round((completedSteps / Math.max(totalStepsEstimate, 1)) * 100));
      progressBar.style.width = `${pct}%`;
      progressDetail.textContent = label;
    };

    for (let si = 0; si < targets.length; si++) {
      if (stopRequested || rateLimitedStopped) break;
      const { year, leagueId, startWeek, endWeek } = targets[si];
      setStatus(`📡 [${si + 1}/${targets.length}] Resolving Season ${year} (ID ${leagueId})...`, '#93e5b8');
      updateProgress(`Season ${year}: connecting...`);

      const resolved = await resolveSeasonBasePath(year, leagueId, onRateStatus);
      if (resolved && resolved.rateLimited) {
        rateLimitedStopped = true;
        rateLimitContext = `Season ${year} homepage (HTTP ${resolved.status})`;
        harvest.errors.push(rateLimitContext);
        break;
      }
      if (!resolved || !resolved.basePath) {
        const msg = `Season ${year} (${leagueId}): inaccessible or login required`;
        harvest.errors.push(msg);
        console.warn('⚠️', msg);
        completedSteps += 17;
        continue;
      }

      const { basePath, homeHtml } = resolved;
      const homeDoc = parseHtmlString(homeHtml);
      const { currentWeek, standings } = parseStandingsDoc(homeDoc, year);

      await politePause();
      if (stopRequested) break;
      const settingsRes = await fetchYahooText(`${basePath}/settings`, 4, onRateStatus);
      if (settingsRes.rateLimited) {
        rateLimitedStopped = true;
        rateLimitContext = `Season ${year} settings (HTTP ${settingsRes.status})`;
        harvest.errors.push(rateLimitContext);
        break;
      }
      const settings = settingsRes.ok
        ? parseSettingsDoc(parseHtmlString(settingsRes.html), year, leagueId)
        : parseSettingsDoc(homeDoc, year, leagueId);

      await politePause();
      if (stopRequested) break;
      const teamsRes = await fetchYahooText(`${basePath}/teams`, 4, onRateStatus);
      if (teamsRes.rateLimited) {
        rateLimitedStopped = true;
        rateLimitContext = `Season ${year} teams (HTTP ${teamsRes.status})`;
        harvest.errors.push(rateLimitContext);
        break;
      }
      const teams = teamsRes.ok ? parseTeamsDoc(parseHtmlString(teamsRes.html)) : [];

      await politePause();
      if (stopRequested) break;
      let playoffBracket = { hasBracket: false, entries: [] };
      const poRes = await fetchYahooText(`${basePath}?module=standings&lhst=playoff`, 4, onRateStatus);
      if (poRes.rateLimited) {
        rateLimitedStopped = true;
        rateLimitContext = `Season ${year} playoffs (HTTP ${poRes.status})`;
        harvest.errors.push(rateLimitContext);
        break;
      }
      if (poRes.ok) {
        playoffBracket = parsePlayoffBracketDoc(parseHtmlString(poRes.html), year);
      }
      if (!playoffBracket.hasBracket) {
        const poAltRes = await fetchYahooText(`${basePath}/playoffs`, 2, onRateStatus);
        if (poAltRes.rateLimited) {
          rateLimitedStopped = true;
          rateLimitContext = `Season ${year} playoffs alt (HTTP ${poAltRes.status})`;
          harvest.errors.push(rateLimitContext);
          break;
        }
        if (poAltRes.ok) {
          playoffBracket = parsePlayoffBracketDoc(parseHtmlString(poAltRes.html), year);
        }
      }

      const seasonEntry = {
        seasonYear: year,
        leagueId,
        basePath,
        currentWeek,
        settings,
        teams,
        standings,
        playoffBracket,
        weeklyMatchups: {},
        lineups: []
      };
      harvest.seasons[String(year)] = seasonEntry;
      window.__FTLM_HARVEST__ = harvest;

      const lastWeek = settings.lastWeek || (year >= 2021 ? 17 : 16);
      const firstWk = startWeek ? Math.max(1, startWeek) : 1;
      const finalWk = endWeek ? Math.min(lastWeek, endWeek) : lastWeek;
      for (let wk = firstWk; wk <= finalWk; wk++) {
        if (stopRequested || rateLimitedStopped) break;
        completedSteps++;
        updateProgress(`Season ${year} • Week ${wk}/${lastWeek}`);

        if (skipFuture && year >= 2026 && currentWeek !== null && wk > currentWeek) {
          console.log(`⏭️ Skipping future ${year} Week ${wk} (currentWeek=${currentWeek})`);
          continue;
        }

        await politePause();
        if (stopRequested) break;
        const wkRes = await fetchYahooText(`${basePath}?matchup_week=${wk}&module=matchups&lhst=matchups`, 4, onRateStatus);
        if (wkRes.rateLimited) {
          rateLimitedStopped = true;
          rateLimitContext = `Season ${year} Week ${wk} schedule (HTTP ${wkRes.status})`;
          harvest.errors.push(rateLimitContext);
          break;
        }
        if (!wkRes.ok) {
          harvest.errors.push(`Season ${year} Week ${wk}: ${wkRes.error || wkRes.status}`);
          continue;
        }

        const wkDoc = parseHtmlString(wkRes.html);
        const wkMatchups = parseMatchupWeekDoc(wkDoc, year, wk, currentWeek);
        seasonEntry.weeklyMatchups[String(wk)] = wkMatchups;

        if (includeLineups) {
          const seenPairs = new Set();
          for (let mi = 0; mi < wkMatchups.length; mi++) {
            if (stopRequested || rateLimitedStopped) break;
            const m = wkMatchups[mi];
            const isIncompleteCurrentWeek = skipFuture && year >= 2026 && currentWeek !== null && wk >= currentWeek;
            if (skipFuture && (isIncompleteCurrentWeek || !m.isFinal || (m.homeScore === 0 && m.awayScore === 0))) {
              continue;
            }
            const pairKey = [m.homeTeamId, m.awayTeamId].sort().join('_');
            if (seenPairs.has(pairKey)) continue;
            seenPairs.add(pairKey);

            let boxPath = null;
            if (m.matchupHref) {
              try {
                const u = new URL(m.matchupHref, 'https://football.fantasysports.yahoo.com');
                boxPath = `${u.pathname}${u.search}`;
              } catch {
                boxPath = m.matchupHref;
              }
            } else if (m.homeTeamId && m.awayTeamId) {
              boxPath = `${basePath}/matchup?week=${wk}&mid1=${m.homeTeamId}&mid2=${m.awayTeamId}`;
            }
            if (!boxPath) continue;

            await politePause();
            if (stopRequested) break;
            const boxRes = await fetchYahooText(boxPath, 4, onRateStatus);
            if (boxRes.rateLimited) {
              rateLimitedStopped = true;
              rateLimitContext = `Season ${year} Week ${wk} box ${pairKey} (HTTP ${boxRes.status})`;
              harvest.errors.push(rateLimitContext);
              break;
            }
            if (!boxRes.ok) {
              harvest.errors.push(`Season ${year} Wk ${wk} box ${pairKey}: ${boxRes.error || boxRes.status}`);
              continue;
            }

            const parsedBox = parseBoxScoreDoc(
              parseHtmlString(boxRes.html),
              year,
              wk,
              { teamId: m.homeTeamId, teamName: m.homeTeam },
              { teamId: m.awayTeamId, teamName: m.awayTeam }
            );
            parsedBox.bracketGroup = m.bracketGroup || null;
            seasonEntry.lineups.push(parsedBox);
            console.log(`  ✓ ${year} Wk${wk}: ${parsedBox.homeTeam.teamName} (${parsedBox.homeTeam.actualScore}) vs ${parsedBox.awayTeam.teamName} (${parsedBox.awayTeam.actualScore})`);
          }
        }

        window.__FTLM_HARVEST__ = harvest;
      }
    }

    progressBar.style.width = '100%';
    startBtn.disabled = false;
    startBtn.style.opacity = '1';
    stopBtn.disabled = true;
    stopBtn.style.opacity = '0.5';

    const seasonCount = Object.keys(harvest.seasons).length;
    const totalLineups = Object.values(harvest.seasons).reduce((s, e) => s + (e.lineups?.length || 0), 0);
    const totalWeeks = Object.values(harvest.seasons).reduce((s, e) => s + Object.keys(e.weeklyMatchups || {}).length, 0);

    const filename = triggerDownload(harvest);
    if (rateLimitedStopped) {
      setStatus(
        `⚠️ Paused on ${rateLimitContext}. Click 📋 Copy JSON or 📥 Download JSON, wait ~5 min, then run remaining seasons.`,
        '#fbbf24'
      );
    } else {
      setStatus(
        `${stopRequested ? '⏹ Stopped early' : '🎉 Complete'}: ${seasonCount} seasons, ${totalWeeks} wks, ${totalLineups} lineups → ${filename}`,
        stopRequested ? '#fbbf24' : '#93e5b8'
      );
    }
    progressDetail.textContent = `Saved to window.__FTLM_HARVEST__ (${harvest.errors.length} warnings)`;
  });

  discoverSeasons();
})();
