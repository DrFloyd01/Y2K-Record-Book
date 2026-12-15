import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import {
  decodeQuotedPrintable,
  cleanEmailBody,
  buildTeamAliasMap,
  parseMatchupPreviewBlocks,
  parseAlternateUniverseStandings,
  classifyFtlmEmail,
  buildFtlmEmailArchive,
  splitMboxMessages
} from '../scripts/ingest_ftlm_emails.js';
import {
  filterWireEntries,
  buildWireArchiveHtml,
  buildMatchupWireStripHtml
} from '../src/components/wireView.js';

describe('FTLM Commissioner Email Archive & The Wire Suite', () => {
  const aliasMap = buildTeamAliasMap();

  it('decodes quoted-printable and scrubs AVG footers, quoted replies, and PII while keeping verbatim prose', () => {
    const qp = 'Pork Chop Express eked out the win=2E..D\'Oh!!\r\n=\r\nStill verbatim!';
    expect(decodeQuotedPrintable(qp)).toContain("eked out the win...D'Oh!!");
    expect(decodeQuotedPrintable(qp)).toContain('Still verbatim!');

    const dirty = [
      'From: buxdog@hotmail.com',
      'To: league@example.com',
      'What a wild week! Contact me at buxdog@hotmail.com or (555) 123-4567 or Venmo: @paul-bux.',
      '',
      'Second paragraph stays intact...D\'Oh!!',
      '',
      '[https://s-install.avcdn.net/ipm/preview/icons/icon-envelope-tick-green-avg-v1.png]<http://www.avg.com/email-signature> Virus-free.www.avg.com',
      '-----Original Message-----',
      '> Quoted reply text should be stripped'
    ].join('\n');

    const cleaned = cleanEmailBody(dirty);
    expect(cleaned).not.toContain('buxdog@hotmail.com');
    expect(cleaned).not.toContain('555');
    expect(cleaned).not.toContain('@paul-bux');
    expect(cleaned).not.toContain('Virus-free');
    expect(cleaned).not.toContain('avcdn.net');
    expect(cleaned).not.toContain('Quoted reply');
    expect(cleaned).toContain("Second paragraph stays intact...D'Oh!!");
  });

  it('parses Alternate Universe standings and infers exact week number from W+L sum', () => {
    const body = [
      'Here is what the standings would look like if the top 6 highest scoring teams won every week.',
      '',
      '1. Pork Chop Express 12-0',
      '2. Da Bearsss 8-4',
      "3. Crusin' for a Brusin 7-5"
    ].join('\n');

    const meta = classifyFtlmEmail({
      subject: 'Alternate universe',
      body,
      dateIso: '2026-12-02T03:13:54.000Z'
    }, aliasMap);

    expect(meta.category).toBe('alternate_universe');
    expect(meta.season).toBe(2026);
    expect(meta.week).toBe(12);
    expect(meta.standings).toHaveLength(3);
    expect(meta.standings[0]).toMatchObject({ rank: 1, team: 'Pork Chop Express', owner: 'John', record: '12-0' });
    expect(meta.standings[1]).toMatchObject({ rank: 2, team: 'Da Bearsss', owner: 'Micah', record: '8-4' });
  });

  it('extracts matchup preview blocks without false-splitting on "David vs Goliath" or streak lines', () => {
    const body = [
      'Pork Chop Express vs Warren&Warren Law Office',
      'regular season: 9 to 4',
      'regular season winning streak vs opponent: Pork Chop Express 5',
      'playoffs: 0 to 1',
      'post season winning streak vs opponent: Corn Hole 4',
      'This is a classic David vs Goliath showdown on the slate.',
      '',
      'Average Joes vs Sam I Am Seeing Ghosts',
      'regular season: 8 to 5',
      'winning streak vs opponent: Sam I Am Seeing Ghosts 1',
      'playoffs: 1 to 1 championship 20, semifinals 22',
      'post season winning streak vs opponent: Sam I Am Seeing Ghosts 1',
      'Game of the Week: Huge bye-week battle!'
    ].join('\n');

    const blocks = parseMatchupPreviewBlocks(body, aliasMap);
    expect(blocks).toHaveLength(2);
    expect(blocks[0].homeOwner).toBe('John');
    expect(blocks[0].awayOwner).toBe('Justin');
    expect(blocks[0].h2h).toBe('9-4');
    expect(blocks[0].writeup).toContain('David vs Goliath');
    expect(blocks[1].isGameOfTheWeek).toBe(true);
    expect(blocks[1].homeOwner).toBe('Dylan');
    expect(blocks[1].awayOwner).toBe('Pat');
  });

  it('splits mbox exports cleanly and deduplicates identical emails across overlapping batches', () => {
    const mbox = [
      'From buxdog@hotmail.com Wed Dec 09 02:28:37 2026',
      'Subject: week 13 recap',
      'Date: Wed, 09 Dec 2026 02:28:37 +0000',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Week 13 recap body with Average Joes winning big!',
      'From buxdog@hotmail.com Wed Dec 09 02:28:37 2026',
      'Subject: week 13 recap',
      'Date: Wed, 09 Dec 2026 02:28:37 +0000',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Week 13 recap body with Average Joes winning big!'
    ].join('\n');

    const split = splitMboxMessages(mbox, 'test.mbox');
    expect(split).toHaveLength(2);
    const archive = buildFtlmEmailArchive(split);
    expect(archive.entries).toHaveLength(1);
    expect(archive.entries[0].season).toBe(2026);
    expect(archive.entries[0].week).toBe(13);
    expect(archive.entries[0].category).toBe('recap');
  });

  it('validates generated public/data/ftlmArchive.json and ftlmData.json weeklyCommentary links', () => {
    const archivePath = resolve(process.cwd(), 'public/data/ftlmArchive.json');
    const dataPath = resolve(process.cwd(), 'public/data/ftlmData.json');
    expect(existsSync(archivePath)).toBe(true);
    expect(existsSync(dataPath)).toBe(true);

    const rawArchive = readFileSync(archivePath, 'utf8');
    expect(rawArchive).not.toMatch(/avg\.com|avcdn\.net/i);
    expect(rawArchive).not.toContain('@');

    const archive = JSON.parse(rawArchive);
    const ftlmData = JSON.parse(readFileSync(dataPath, 'utf8'));

    expect(archive.stats.totalEntries).toBeGreaterThanOrEqual(40);
    expect(archive.seasons).toContain(2026);
    expect(archive.seasons).toContain(2025);
    expect(archive.stats.categoryCounts.recap).toBeGreaterThanOrEqual(12);
    expect(archive.stats.categoryCounts.matchup_preview).toBeGreaterThanOrEqual(12);
    expect(archive.stats.categoryCounts.alternate_universe).toBeGreaterThanOrEqual(7);
    expect(archive.stats.categoryCounts.season_stats).toBeGreaterThanOrEqual(6);
    expect(archive.stats.categoryCounts.all_time_ledger).toBeGreaterThanOrEqual(3);
    expect(archive.stats.totalMatchupPreviews).toBeGreaterThanOrEqual(60);
    expect(archive.legacyCitations.length).toBeGreaterThan(20);

    // Every matchup preview resolves cleanly to canonical owners
    const canonicalOwners = new Set(ftlmData.allTimeStandings.map(s => s.ownerName));
    archive.entries.forEach(entry => {
      entry.matchups.forEach(m => {
        expect(canonicalOwners.has(m.homeOwner)).toBe(true);
        expect(canonicalOwners.has(m.awayOwner)).toBe(true);
      });
    });

    // Weekly commentary linked into ftlmData.json (2026 reg season + 2025 playoffs Wks 15-17)
    const w13 = ftlmData.weeklyCommentary['2026']['13'];
    expect(w13).toBeDefined();
    expect(w13.matchups).toHaveLength(6);
    expect(w13.wireIds.previewId).toBeTruthy();
    expect(w13.wireIds.recapId).toBeTruthy();
    expect(w13.recapExcerpt).toContain('low scoring week');

    const po17 = ftlmData.weeklyCommentary['2025']['17'];
    expect(po17).toBeDefined();
    expect(po17.matchups).toHaveLength(2);
    expect(po17.wireIds.previewId).toBeTruthy();
    expect(po17.wireIds.recapId).toBeTruthy();

    // Wire UI component renders & filters cleanly (including playoffs, season_stats, all_time_ledger)
    const auOnly = filterWireEntries(archive.entries, { category: 'alternate_universe' });
    expect(auOnly.length).toBeGreaterThanOrEqual(7);
    const playoffsOnly = filterWireEntries(archive.entries, { category: 'playoffs' });
    expect(playoffsOnly.length).toBeGreaterThanOrEqual(6);
    const allTimeOnly = filterWireEntries(archive.entries, { category: 'all_time_ledger' });
    expect(allTimeOnly.length).toBeGreaterThanOrEqual(3);
    const search200 = filterWireEntries(archive.entries, { query: '200 burger' });
    expect(search200.length).toBeGreaterThanOrEqual(1);

    const wireHtml = buildWireArchiveHtml({ archive, filters: { season: 'all' } });
    expect(wireHtml).toContain('Paul Buxton Broadsheet Archive');
    expect(wireHtml).toContain('Game of the Week');
    expect(wireHtml).toContain('Alternate Universe Standings');
    expect(wireHtml).toContain('All-Time Records');
    expect(wireHtml).toContain('Season Stats &amp; Awards');

    const stripHtml = buildMatchupWireStripHtml(w13);
    expect(stripHtml).toContain("Read Paul's Recap");
    expect(stripHtml).toContain('Original Previews Email');
  });
});
