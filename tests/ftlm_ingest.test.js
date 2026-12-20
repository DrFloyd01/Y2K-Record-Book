import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import {
  normalizeFtlmManager,
  mergeHarvestPayloads,
  resolveFtlmPlayerPosition,
  isPreSeasonFullyConfirmed,
  buildPre2017ArchiveAndLinkSheet,
  ingestFtlmHarvest
} from '../scripts/ingest_ftlm_harvest.js';

describe('FTLM Multi-Batch Harvest Ingestion Suite', () => {
  it('normalizeFtlmManager maps aliases, strips Commissioner suffix, and never leaks email PII', () => {
    expect(normalizeFtlmManager('Paul BuxtonCommissioner', 'Penguin Blackbelt')).toBe('Paul');
    expect(normalizeFtlmManager('alexmueller453', "Josh Allen's Hot Wife")).toBe('Alex');
    expect(normalizeFtlmManager('Brock Stiffler', 'Yeah man')).toBe('Brock');
    expect(normalizeFtlmManager('Cult 45', 'Pork Chop Express')).toBe('John');
    expect(normalizeFtlmManager('John Culton', 'Pork Chop Express')).toBe('John');
    expect(normalizeFtlmManager('Micah-Ian', 'Da Bearsss')).toBe('Micah');
    expect(normalizeFtlmManager('Patrick', 'Sam I Am Seeing Ghosts')).toBe('Pat');
    expect(normalizeFtlmManager('Shadd Soth', 'Real Dawgs')).toBe('Shadd');
    expect(normalizeFtlmManager('Douglass', "All 'bout the Bosa !")).toBe('Doug');

    // New historical manager auto-normalization
    expect(normalizeFtlmManager('gregory smith', 'Number One')).toBe('Gregory');
    // Email / hidden / null manager falls back to known historical team-owner map or unmapped teamName
    expect(normalizeFtlmManager('private@example.com', 'Stiff One')).toBe('Brock');
    expect(normalizeFtlmManager('--hidden--Commissioner', 'Penguin Blackbelt')).toBe('Paul');
    expect(normalizeFtlmManager(null, 'Cult 45')).toBe('John');
    expect(normalizeFtlmManager(null, 'The Broken Bell')).toBe('Jon G');
    expect(normalizeFtlmManager(null, 'Manning Attack')).toBe('Doug');
    expect(normalizeFtlmManager(null, 'Golden Grahams')).toBe('Pat');
    expect(normalizeFtlmManager(null, 'Leeroy Jenkins!!!!')).toBe('Brock');
    expect(normalizeFtlmManager(null, 'Ghost Monkeys')).toBe('Joel');
    expect(normalizeFtlmManager('private@example.com', 'Mystery Squad')).toBe('Mystery Squad');
    expect(normalizeFtlmManager('--hidden--', 'Muff Divers')).toBe('Muff Divers');
  });

  it('mergeHarvestPayloads merges multi-batch podiums, seasons, weeklyMatchups, and deduplicates lineups', () => {
    const batch1 = {
      allTimePodiums: [
        { seasonYear: 2025, first: { teamName: 'Average Joes' } }
      ],
      seasons: {
        '2025': {
          seasonYear: 2025,
          teams: [{ teamId: 2, teamName: 'Average Joes', managerName: null }],
          weeklyMatchups: { '1': [{ homeTeamId: 2, awayTeamId: 8, homeScore: 100, awayScore: 90, isFinal: true }] },
          lineups: [{
            week: 1,
            homeTeam: { teamId: 2, teamName: 'Average Joes', starters: [{ playerName: 'A' }], bench: [] },
            awayTeam: { teamId: 8, teamName: 'TDs and Beer', starters: [], bench: [] }
          }]
        }
      }
    };

    const batch2 = {
      allTimePodiums: [
        { seasonYear: 2025, first: { teamName: 'Average Joes' }, second: { teamName: 'My Njigba!!!' }, third: { teamName: 'TDs and Beer' } },
        { seasonYear: 2024, first: { teamName: 'Pork Chop Express' } }
      ],
      seasons: {
        '2025': {
          seasonYear: 2025,
          teams: [{ teamId: 2, teamName: 'Average Joes', managerName: 'Dylan' }],
          weeklyMatchups: { '2': [{ homeTeamId: 2, awayTeamId: 10, homeScore: 120, awayScore: 110, isFinal: true }] },
          lineups: [{
            week: 1,
            homeTeam: { teamId: 2, teamName: 'Average Joes', starters: [{ playerName: 'A' }, { playerName: 'B' }], bench: [{ playerName: 'C' }] },
            awayTeam: { teamId: 8, teamName: 'TDs and Beer', starters: [{ playerName: 'D' }], bench: [] }
          }]
        }
      }
    };

    const merged = mergeHarvestPayloads([batch1, batch2]);
    expect(merged.allTimePodiums).toHaveLength(2);
    expect(merged.allTimePodiums[0].third.teamName).toBe('TDs and Beer');
    expect(merged.seasons['2025'].teams[0].managerName).toBe('Dylan');
    expect(Object.keys(merged.seasons['2025'].weeklyMatchups)).toEqual(['1', '2']);
    expect(merged.seasons['2025'].lineups).toHaveLength(1);
    expect(merged.seasons['2025'].lineups[0].homeTeam.starters).toHaveLength(2);
  });

  it('resolveFtlmPlayerPosition resolves rawPos, starter cache, canonical registry, and statLine fallback', () => {
    const starterCache = { 'mystery flex': 'TE' };
    expect(resolveFtlmPlayerPosition('Patrick Mahomes', 'QB', 'QB', '', starterCache)).toBe('QB');
    expect(resolveFtlmPlayerPosition('Mystery Flex', 'BN', 'BN', '', starterCache)).toBe('TE');
    expect(resolveFtlmPlayerPosition('Unknown Passer', 'BN', 'BN', '245 Pass Yds, 2 Pass TD', {})).toBe('QB');
    expect(resolveFtlmPlayerPosition('Unknown Kicker', 'BN', 'BN', '3 FG, 2 PAT', {})).toBe('K');
    expect(resolveFtlmPlayerPosition('Unknown Defense', 'BN', 'BN', '4 Sack, 10 Pts Allow', {})).toBe('DEF');
    expect(resolveFtlmPlayerPosition('Unknown Runner', 'BN', 'BN', '88 Rush Yds, 1 Rush TD', {})).toBe('RB');
    expect(resolveFtlmPlayerPosition('Unknown Receiver', 'BN', 'BN', '6 Rec, 74 Rec Yds', {})).toBe('WR');
  });

  it('holds out unconfirmed pre-2017 seasons until every team has confirmedOwner in the owner map', () => {
    const syntheticHarvest = {
      allTimePodiums: [
        { seasonYear: 2014, first: { teamName: 'Stinky Finger' }, second: { teamName: 'Mystery Squad' } }
      ],
      seasons: {
        '2014': {
          seasonYear: 2014,
          settings: { regularSeasonWeeks: 1, playoffTeamCount: 2 },
          teams: [
            { teamId: 1, teamName: 'Stinky Finger', managerName: '--hidden--' },
            { teamId: 2, teamName: 'Mystery Squad', managerName: '--hidden--Commissioner' }
          ],
          weeklyMatchups: {
            '1': [{
              homeTeamId: 1, homeTeam: 'Stinky Finger', homeScore: 112.5,
              awayTeamId: 2, awayTeam: 'Mystery Squad', awayScore: 98.0, isFinal: true
            }],
            '4': [{
              homeTeamId: 1, homeTeam: 'Stinky Finger', homeScore: 120.4,
              awayTeamId: 2, awayTeam: 'Mystery Squad', awayScore: 101.2,
              isFinal: true, bracketGroup: 'Championship Bracket'
            }]
          },
          lineups: []
        }
      }
    };

    const { ownerMap, archivedSeasons, markdownSheet } = buildPre2017ArchiveAndLinkSheet(syntheticHarvest, {}, { minYear: 2017 });
    expect(Object.keys(ownerMap.seasons)).toEqual(['2014']);
    expect(archivedSeasons.seasons['2014'].teams).toHaveLength(2);
    expect(markdownSheet).toContain('2014 Season');

    // Gate check: unconfirmed -> held out
    const gateBefore = isPreSeasonFullyConfirmed(ownerMap.seasons['2014'], syntheticHarvest.seasons['2014'].teams);
    expect(gateBefore.confirmed).toBe(false);
    expect(gateBefore.confirmedCount).toBe(0);

    const excludedRun = ingestFtlmHarvest(syntheticHarvest, { minYear: 2017, ownerMap });
    expect(excludedRun.archivedSeasonYears).toEqual([2014]);
    expect(excludedRun.ftlmData.seasons).toEqual([]);

    // Partial confirmation -> still held out
    ownerMap.seasons['2014'].teams[0].confirmedOwner = 'Travis';
    const partialGate = isPreSeasonFullyConfirmed(ownerMap.seasons['2014'], syntheticHarvest.seasons['2014'].teams);
    expect(partialGate.confirmed).toBe(false);
    expect(partialGate.confirmedCount).toBe(1);

    const partialRun = ingestFtlmHarvest(syntheticHarvest, { minYear: 2017, ownerMap });
    expect(partialRun.archivedSeasonYears).toEqual([2014]);
    expect(partialRun.ftlmData.seasons).toEqual([]);

    // Full confirmation -> promoted cleanly into live ftlmData.seasons
    ownerMap.seasons['2014'].teams[1].confirmedOwner = 'Greg';
    const fullGate = isPreSeasonFullyConfirmed(ownerMap.seasons['2014'], syntheticHarvest.seasons['2014'].teams);
    expect(fullGate.confirmed).toBe(true);
    expect(fullGate.confirmedCount).toBe(2);

    const promotedRun = ingestFtlmHarvest(syntheticHarvest, { minYear: 2017, ownerMap });
    expect(promotedRun.archivedSeasonYears).toEqual([]);
    expect(promotedRun.ftlmData.seasons).toEqual([2014]);
    const owners2014 = promotedRun.ftlmData.seasonData['2014'].standings.map(s => s.ownerName).sort();
    expect(owners2014).toEqual(['Greg', 'Travis']);
    expect(JSON.stringify(promotedRun.ftlmData)).not.toContain('--hidden--');
  });

  it('validates generated pre-2017 owner map, link sheet, and archived seasons have zero PII', () => {
    const ownerMapPath = resolve(process.cwd(), 'docs/ftlm_pre2017_owner_map.json');
    const linkSheetPath = resolve(process.cwd(), 'docs/FTLM_PRE2017_MANAGER_LINK_SHEET.md');
    const archivedPath = resolve(process.cwd(), 'docs/ftlm_pre2017_archived_seasons.json');

    expect(existsSync(ownerMapPath)).toBe(true);
    expect(existsSync(linkSheetPath)).toBe(true);
    expect(existsSync(archivedPath)).toBe(true);

    const ownerMapRaw = readFileSync(ownerMapPath, 'utf8');
    const linkSheetRaw = readFileSync(linkSheetPath, 'utf8');
    const archivedRaw = readFileSync(archivedPath, 'utf8');

    for (const raw of [ownerMapRaw, linkSheetRaw, archivedRaw]) {
      expect(raw).not.toContain('@');
      expect(raw).not.toContain('--hidden--');
    }

    const ownerMap = JSON.parse(ownerMapRaw);
    expect(Object.keys(ownerMap.seasons).sort()).toEqual(['2011', '2012', '2013', '2014', '2015', '2016']);
    const totalTeams = Object.values(ownerMap.seasons).reduce((acc, s) => acc + s.teams.length, 0);
    expect(totalTeams).toBe(72);
    expect(ownerMap.seasons['2011'].isCompleteSeason).toBe(false);
    expect(ownerMap.seasons['2011'].weeksHarvested).toBe(5);
    expect(ownerMap.legacyPodiums2005to2010).toHaveLength(6);
  });

  it('validates generated public/data/ftlmData.json and public/data/lineups/ftlm_lineups.json schemas and accuracy', () => {
    const dataPath = resolve(process.cwd(), 'public/data/ftlmData.json');
    const lineupsPath = resolve(process.cwd(), 'public/data/lineups/ftlm_lineups.json');
    expect(existsSync(dataPath)).toBe(true);
    expect(existsSync(lineupsPath)).toBe(true);

    const rawDataStr = readFileSync(dataPath, 'utf8');
    const rawLineupsStr = readFileSync(lineupsPath, 'utf8');
    expect(rawDataStr).not.toContain('@');
    expect(rawDataStr).not.toContain('NaN');
    expect(rawDataStr).not.toContain('--hidden--');
    expect(rawLineupsStr).not.toContain('@');
    expect(rawLineupsStr).not.toContain('NaN');
    expect(rawLineupsStr).not.toContain('--hidden--');

    const d = JSON.parse(rawDataStr);
    const lineups = JSON.parse(rawLineupsStr);

    // Pre-2017 unconfirmed seasons must remain archived out of live ftlmData.json
    for (const archivedYr of [2011, 2012, 2013, 2014, 2015, 2016]) {
      expect(d.seasons).not.toContain(archivedYr);
      expect(d.seasonData[String(archivedYr)]).toBeUndefined();
    }

    // Confirmed 2017-2025 + active 2026 included
    expect(d.seasons).toEqual([2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    for (const yr of d.seasons) {
      expect(d.seasonData[String(yr)]).toBeDefined();
    }

    // 15 verified modern-era managers only (no unconfirmed team pseudo-managers)
    expect(d.allTimeStandings.map(s => s.ownerName).sort()).toEqual([
      'Alex', 'Brock', 'Doug', 'Dylan', 'Heather',
      'Joel', 'John', 'Jon G', 'Justin', 'Micah',
      'Pat', 'Paul', 'Shadd', 'Taylor', 'Tony'
    ]);

    // Every completed season (2017-2025) has 6 classified playoff matchups (2 byes, no 5th-place/consolation)
    const expectedChamps = {
      2017: { firstOwner: 'Paul', secondOwner: 'Justin', thirdOwner: 'Doug', scoringChampOwner: 'Paul' },
      2018: { firstOwner: 'Joel', secondOwner: 'Paul', thirdOwner: 'Justin', scoringChampOwner: 'Joel' },
      2019: { firstOwner: 'Heather', secondOwner: 'Brock', thirdOwner: 'Justin', scoringChampOwner: 'Heather' },
      2020: { firstOwner: 'Dylan', secondOwner: 'Pat', thirdOwner: 'Justin', scoringChampOwner: 'Dylan' },
      2021: { firstOwner: 'Dylan', secondOwner: 'Heather', thirdOwner: 'Pat', scoringChampOwner: 'Dylan' },
      2022: { firstOwner: 'Pat', secondOwner: 'Alex', thirdOwner: 'Dylan', scoringChampOwner: 'Alex' },
      2023: { firstOwner: 'Taylor', secondOwner: 'John', thirdOwner: 'Pat', scoringChampOwner: 'John' },
      2024: { firstOwner: 'John', secondOwner: 'Pat', thirdOwner: 'Tony', scoringChampOwner: 'Dylan' },
      2025: { firstOwner: 'Dylan', secondOwner: 'Joel', thirdOwner: 'Tony', scoringChampOwner: 'Joel' }
    };
    for (const [yrStr, expected] of Object.entries(expectedChamps)) {
      const yr = Number(yrStr);
      const po = d.seasonData[yrStr].playoffMatchups;
      expect(po).toHaveLength(6);
      expect(po.map(p => p.stage).sort()).toEqual([
        '3rd Place Game',
        'FTLM Championship',
        'Semi-Finals',
        'Semi-Finals',
        'Wild Card',
        'Wild Card'
      ]);
      const champ = d.championships.find(c => c.seasonYear === yr);
      expect(champ).toMatchObject({ seasonYear: yr, ...expected });
    }

    // 2026 Week 1-14 finalized regular-season standings & scheduled Week 15 Wild Card bracket
    expect(d.seasonData['2026'].standings).toHaveLength(12);
    expect(d.seasonData['2026'].standings[0]).toMatchObject({
      rank: 1,
      ownerName: 'John',
      teamName: 'Pork Chop Express',
      wins: 9,
      losses: 5,
      pointsFor: 2036.82
    });
    expect(d.seasonData['2026'].playoffMatchups).toHaveLength(2);
    expect(d.seasonData['2026'].playoffMatchups.every(m => m.stage === 'Wild Card' && m.week === 15 && m.winner === 'TBD')).toBe(true);
    expect(d.allMatchups.filter(m => m.seasonYear === 2026 && m.weekNumber > 14)).toHaveLength(0);

    // H2H, championship rosters, rings, and 21-year legacy podiums
    expect(d.h2hData.length).toBeGreaterThanOrEqual(66);
    expect(d.h2hStreaks.length).toBeGreaterThan(0);
    expect(d.championshipRosters['2025'].championOwner).toBe('Dylan');
    expect(d.championshipRosters['2021'].championOwner).toBe('Dylan');
    expect(d.championshipRosters['2020'].championOwner).toBe('Dylan');
    expect(d.championshipRosters['2019'].championOwner).toBe('Heather');
    expect(d.championshipRosters['2018'].championOwner).toBe('Joel');
    expect(d.championshipRosters['2017'].championOwner).toBe('Paul');
    expect(d.allTimePlayerRings.length).toBeGreaterThan(0);
    expect(d.legacyPodiums).toHaveLength(21);
    expect(d.legacyPodiums[0].seasonYear).toBe(2025);
    expect(d.legacyPodiums[20].seasonYear).toBe(2005);
    for (const p of d.legacyPodiums) {
      expect(p.hasFullSeasonData).toBe(p.seasonYear >= 2017);
    }

    // Lineups volume (2017-2020 4*92 + 2021-2025 5*98 + 2026 84 = 942 matchups)
    expect(lineups.length).toBeGreaterThanOrEqual(942);
  });
});
