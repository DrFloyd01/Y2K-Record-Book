import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import {
  normalizeFtlmManager,
  mergeHarvestPayloads,
  resolveFtlmPlayerPosition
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

    // Complete 2015-2025 + active 2026 included
    for (const yr of [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]) {
      expect(d.seasons).toContain(yr);
      expect(d.seasonData[String(yr)]).toBeDefined();
    }

    // Every completed season (2015-2025) has 6 classified playoff matchups (2 byes, no 5th-place/consolation)
    const expectedChamps = {
      2015: { firstOwner: 'Heather', secondOwner: 'Jon G', thirdOwner: 'Doug', scoringChampOwner: 'Doug' },
      2016: { firstOwner: 'John', secondOwner: 'Heather', thirdOwner: 'Justin', scoringChampOwner: 'Paul' },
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

    // 2026 Week 1-13 standings verified against Yahoo #standingstable
    expect(d.seasonData['2026'].standings).toHaveLength(12);
    expect(d.seasonData['2026'].standings[0]).toMatchObject({
      rank: 1,
      ownerName: 'John',
      teamName: 'Pork Chop Express',
      wins: 9,
      losses: 4,
      pointsFor: 1946.43
    });

    // H2H, championship rosters, rings, and 21-year legacy podiums
    expect(d.h2hData.length).toBeGreaterThanOrEqual(66);
    expect(d.h2hStreaks.length).toBeGreaterThan(0);
    expect(d.championshipRosters['2025'].championOwner).toBe('Dylan');
    expect(d.championshipRosters['2021'].championOwner).toBe('Dylan');
    expect(d.championshipRosters['2020'].championOwner).toBe('Dylan');
    expect(d.championshipRosters['2019'].championOwner).toBe('Heather');
    expect(d.championshipRosters['2018'].championOwner).toBe('Joel');
    expect(d.championshipRosters['2017'].championOwner).toBe('Paul');
    expect(d.championshipRosters['2016'].championOwner).toBe('John');
    expect(d.championshipRosters['2015'].championOwner).toBe('Heather');
    expect(d.allTimePlayerRings.length).toBeGreaterThan(0);
    expect(d.legacyPodiums).toHaveLength(21);
    expect(d.legacyPodiums[0].seasonYear).toBe(2025);
    expect(d.legacyPodiums[20].seasonYear).toBe(2005);

    // Lineups volume (2015 91 + 2016-2020 5*92 + 2021-2025 5*98 + 2026 78 = 1119 matchups)
    expect(lineups.length).toBeGreaterThanOrEqual(1119);
  });
});
