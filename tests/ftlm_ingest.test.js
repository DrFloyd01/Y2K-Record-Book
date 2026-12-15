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

    // New historical manager auto-normalization
    expect(normalizeFtlmManager('gregory smith', 'Number One')).toBe('Gregory');
    // Email / hidden falls back cleanly to teamName
    expect(normalizeFtlmManager('private@example.com', 'Stiff One')).toBe('Stiff One');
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
    expect(rawLineupsStr).not.toContain('@');
    expect(rawLineupsStr).not.toContain('NaN');

    const d = JSON.parse(rawDataStr);
    const lineups = JSON.parse(rawLineupsStr);

    // Partial 2024 skipped; complete 2025 + active 2026 included
    expect(d.seasons).toEqual([2025, 2026]);
    expect(d.seasonData['2024']).toBeUndefined();

    // 2025 6-team playoff classification (2 byes, no 5th-place/consolation)
    const po25 = d.seasonData['2025'].playoffMatchups;
    expect(po25).toHaveLength(6);
    expect(po25.map(p => p.stage).sort()).toEqual([
      '3rd Place Game',
      'FTLM Championship',
      'Semi-Finals',
      'Semi-Finals',
      'Wild Card',
      'Wild Card'
    ]);
    expect(d.championships).toEqual([
      {
        seasonYear: 2025,
        firstOwner: 'Dylan',
        firstTeam: 'Average Joes',
        secondOwner: 'Joel',
        secondTeam: 'My Njigba!!!',
        thirdOwner: 'Tony',
        thirdTeam: 'TDs and Beer',
        scoringChampOwner: 'Joel',
        scoringChampTeam: 'My Njigba!!!',
        scoringChampPF: 1966.86
      }
    ]);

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
    expect(d.h2hData).toHaveLength(66);
    expect(d.h2hStreaks.length).toBeGreaterThan(0);
    expect(d.championshipRosters['2025'].championOwner).toBe('Dylan');
    expect(d.allTimePlayerRings.length).toBeGreaterThan(0);
    expect(d.legacyPodiums).toHaveLength(21);
    expect(d.legacyPodiums[0].seasonYear).toBe(2025);
    expect(d.legacyPodiums[20].seasonYear).toBe(2005);

    // Lineups volume (2025: 98 matchups + 2026: 78 matchups = 176)
    expect(lineups).toHaveLength(176);
  });
});
