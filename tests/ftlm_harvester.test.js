import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import vm from 'vm';
import { JSDOM } from 'jsdom';

describe('FTLM Browser Harvester Parser Suite', () => {
  const harvesterPath = resolve(process.cwd(), 'scripts/ftlm_browser_harvester.js');
  let rawScript = '';
  let lib = null;

  beforeAll(() => {
    rawScript = readFileSync(harvesterPath, 'utf8');
    const ctx = {
      URL,
      URLSearchParams,
      console
    };
    ctx.globalThis = ctx;
    ctx.__FTLM_HARVESTER_TEST_MODE__ = true;
    vm.runInNewContext(rawScript, ctx);
    lib = ctx.__FTLM_HARVESTER_LIB__;
  });

  it('loads cleanly in vm without ES module syntax and exposes parser helpers', () => {
    expect(rawScript).not.toMatch(/^\s*(import|export)\s+/m);
    expect(lib).toBeDefined();
    expect(typeof lib.parseBoxScoreDoc).toBe('function');
    expect(typeof lib.parseSettingsDoc).toBe('function');
    expect(typeof lib.parseStandingsDoc).toBe('function');
    expect(typeof lib.parseTeamsDoc).toBe('function');
    expect(typeof lib.parseMatchupWeekDoc).toBe('function');
    expect(typeof lib.extractSeasonLinksFromHtml).toBe('function');
    expect(typeof lib.parseAllTimeTableDoc).toBe('function');
  });

  it('parseBoxScoreDoc extracts teams, scores, starters, and bench from real scripts/sample_2025w1m1.html', () => {
    const sampleHtml = readFileSync(resolve(process.cwd(), 'scripts/sample_2025w1m1.html'), 'utf8');
    const doc = new JSDOM(sampleHtml).window.document;
    const parsed = lib.parseBoxScoreDoc(doc, 2025, 1);

    expect(parsed.seasonYear).toBe(2025);
    expect(parsed.week).toBe(1);

    expect(parsed.homeTeam.teamName).toBe('Globo Gym');
    expect(parsed.homeTeam.teamId).toBe(1);
    expect(parsed.homeTeam.actualScore).toBe(150.1);
    expect(parsed.homeTeam.starters).toHaveLength(10);
    expect(parsed.homeTeam.bench.length).toBeGreaterThan(0);

    expect(parsed.awayTeam.teamName).toBe('Dusty’s Dingleberries');
    expect(parsed.awayTeam.teamId).toBe(8);
    expect(parsed.awayTeam.actualScore).toBe(103.26);
    expect(parsed.awayTeam.starters).toHaveLength(10);
    expect(parsed.awayTeam.bench.length).toBeGreaterThan(0);

    const joshAllen = parsed.homeTeam.starters.find(p => p.playerName === 'Josh Allen');
    expect(joshAllen).toBeDefined();
    expect(joshAllen.points).toBe(44.26);
    expect(joshAllen.projectedPoints).toBe(22.29);
    expect(joshAllen.isBench).toBe(false);

    const starterSum = parsed.homeTeam.starters.reduce((sum, p) => sum + p.points, 0);
    expect(starterSum).toBeCloseTo(150.1, 1);
  });

  it('parseSettingsDoc parses 6-team 3-week playoff config and multi-TE custom roster strings', () => {
    const html = `
      <html><body>
        <table id="settings-table">
          <tr><td>League Name:</td><td>For the Love of Money</td></tr>
          <tr><td>Max Teams:</td><td>12</td></tr>
          <tr><td>Scoring Type:</td><td>Head-to-Head</td></tr>
          <tr><td>Waiver Type:</td><td>FAB w/ Weekly rolling standings tiebreak</td></tr>
          <tr><td>FAAB Budget:</td><td>$100</td></tr>
          <tr><td>Playoffs:</td><td>6 teams - Week 15, 16 and 17 (ends Monday, Jan 4)</td></tr>
          <tr><td>Playoff Reseeding:</td><td>No</td></tr>
          <tr><td>Roster Positions:</td><td>QB, WR, WR, RB, RB, TE, TE, W/R/T, K, DEF, BN, BN, BN, BN, BN, BN</td></tr>
        </table>
      </body></html>
    `;
    const doc = new JSDOM(html).window.document;
    const settings = lib.parseSettingsDoc(doc, 2026, '10211');

    expect(settings.seasonYear).toBe(2026);
    expect(settings.leagueId).toBe('10211');
    expect(settings.leagueName).toBe('For the Love of Money');
    expect(settings.teamCount).toBe(12);
    expect(settings.usesFaab).toBe(true);
    expect(settings.faabBudget).toBe(100);
    expect(settings.playoffTeamCount).toBe(6);
    expect(settings.playoffWeeks).toEqual([15, 16, 17]);
    expect(settings.regularSeasonWeeks).toBe(14);
    expect(settings.lastWeek).toBe(17);
    expect(settings.playoffReseeding).toBe(false);
    expect(settings.rosterPositions).toBe('QB x1, WR x2, RB x2, TE x2, W/R/T x1, K x1, DEF x1, BN x6');
    expect(settings.rosterCounts).toEqual({
      QB: 1, WR: 2, RB: 2, TE: 2, 'W/R/T': 1, K: 1, DEF: 1, BN: 6
    });
  });

  it('parseStandingsDoc extracts ranks, clinched *, teamIds, records, PF/PA, and currentWeek', () => {
    const html = `
      <html><body>
        <span class="flyout-title">Week 14</span>
        <table id="standingstable">
          <thead>
            <tr>
              <th>Rank</th><th>Team</th><th>W-L-T</th><th>PF</th><th>PA</th><th>Streak</th><th>Waiver</th><th>Moves</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>*1</td>
              <td><a href="/f1/10211/3"></a><a href="https://football.fantasysports.yahoo.com/f1/10211/3">Pork Chop Express</a></td>
              <td>11-2-0</td>
              <td>1,812.40</td>
              <td>1,499.10</td>
              <td>W-4</td>
              <td>$42</td>
              <td>28</td>
            </tr>
            <tr>
              <td>7</td>
              <td><a href="/f1/10211/9">Penguin Blackbelt</a></td>
              <td>6-7-0</td>
              <td>1440.25</td>
              <td>1510.80</td>
              <td>L-1</td>
              <td>$15</td>
              <td>19</td>
            </tr>
          </tbody>
        </table>
      </body></html>
    `;
    const doc = new JSDOM(html).window.document;
    const { currentWeek, standings } = lib.parseStandingsDoc(doc, 2026);

    expect(currentWeek).toBe(14);
    expect(standings).toHaveLength(2);
    expect(standings[0]).toEqual({
      seasonYear: 2026,
      rank: 1,
      clinchedPlayoffs: true,
      teamId: 3,
      teamName: 'Pork Chop Express',
      wins: 11,
      losses: 2,
      ties: 0,
      pointsFor: 1812.4,
      pointsAgainst: 1499.1,
      streak: 'W-4',
      moves: 28
    });
    expect(standings[1].clinchedPlayoffs).toBe(false);
    expect(standings[1].teamId).toBe(9);
  });

  it('parseTeamsDoc strictly strips emails, phones, and --hidden-- while preserving valid nicknames', () => {
    const html = `
      <html><body>
        <table>
          <thead><tr><th>Team</th><th>Manager</th><th>Email</th><th>Last Seen</th></tr></thead>
          <tbody>
            <tr>
              <td><a href="/f1/10211/1">Pork Chop Express</a></td>
              <td>Jeff</td>
              <td>jeff.bux@example.com</td>
              <td>Mon Dec 14 2:00pm PST</td>
            </tr>
            <tr>
              <td><a href="/f1/10211/2">Average Joes</a></td>
              <td>--hidden--</td>
              <td>mailto:secret@yahoo.com</td>
              <td>Tue Dec 15 1:00am PST</td>
            </tr>
            <tr>
              <td><a href="/f1/10211/3">Da Bearsss</a></td>
              <td>555-123-4567</td>
              <td>(555) 234-5678</td>
              <td>Sun Dec 13 9:00am PST</td>
            </tr>
            <tr>
              <td><a href="/f1/10211/4">Touch of the Downs</a></td>
              <td>Dylan</td>
              <td>--hidden--</td>
              <td>Mon Dec 14 5:00pm PST</td>
            </tr>
            <tr>
              <td><a href="/f1/10211/5">Penguin Blackbelt</a></td>
              <td>--hidden--Commissioner</td>
              <td>--hidden--</td>
              <td>Mon Dec 14 6:00pm PST</td>
            </tr>
          </tbody>
        </table>
      </body></html>
    `;
    const doc = new JSDOM(html).window.document;
    const teams = lib.parseTeamsDoc(doc);

    expect(teams).toEqual([
      { teamId: 1, teamName: 'Pork Chop Express', managerName: 'Jeff' },
      { teamId: 2, teamName: 'Average Joes', managerName: null },
      { teamId: 3, teamName: 'Da Bearsss', managerName: null },
      { teamId: 4, teamName: 'Touch of the Downs', managerName: 'Dylan' },
      { teamId: 5, teamName: 'Penguin Blackbelt', managerName: null }
    ]);
  });

  it('parseMatchupWeekDoc captures data-target links, scores, finality, and playoff bracket groups', () => {
    const html = `
      <html><body>
        <section id="matchupweek">
          <div>
            <h3>Championship Semifinals</h3>
            <ul>
              <li class="Linkable Listitem" data-target="/2025/f1/98765/matchup?week=16&mid1=1&mid2=4">
                <a class="F-link" href="/2025/f1/98765/1">Pork Chop Express</a>
                <div class="Fz-lg Fw-b">142.80</div>
                <a class="F-link" href="/2025/f1/98765/4">Average Joes</a>
                <div class="Fz-lg">129.40</div>
              </li>
            </ul>
          </div>
          <div>
            <h3>Consolation</h3>
            <ul>
              <li class="Linkable Listitem" data-target="/2025/f1/98765/matchup?week=16&mid1=7&mid2=10">
                <a class="F-link" href="/2025/f1/98765/7">The Lone Female</a>
                <div class="Fz-lg Fw-b">118.20</div>
                <a class="F-link" href="/2025/f1/98765/10">Warren&amp;Warren Law Office</a>
                <div class="Fz-lg">98.10</div>
              </li>
            </ul>
          </div>
        </section>
      </body></html>
    `;
    const doc = new JSDOM(html).window.document;
    const matchups = lib.parseMatchupWeekDoc(doc, 2025, 16, null);

    expect(matchups).toHaveLength(2);
    expect(matchups[0]).toEqual({
      matchupId: 1,
      seasonYear: 2025,
      week: 16,
      homeTeamId: 1,
      homeTeam: 'Pork Chop Express',
      homeScore: 142.8,
      awayTeamId: 4,
      awayTeam: 'Average Joes',
      awayScore: 129.4,
      projectedHomeScore: null,
      projectedAwayScore: null,
      isFinal: true,
      bracketGroup: 'Championship Semifinals',
      matchupHref: '/2025/f1/98765/matchup?week=16&mid1=1&mid2=4'
    });
    expect(matchups[1].bracketGroup).toBe('Consolation');
    expect(matchups[1].awayTeam).toBe('Warren&Warren Law Office');
  });

  it('extractSeasonLinksFromHtml handles /YYYY/f1/ID, /archive/nfl/YYYY/ID, and renew keys', () => {
    const html = `
      <div>
        <a href="https://football.fantasysports.yahoo.com/2025/f1/98765/1">2025</a>
        <a href="/archive/nfl/2019/54321">2019 Archive</a>
        <script>window.__CONF = {"renew":"449_88888"};</script>
      </div>
    `;
    const found = lib.extractSeasonLinksFromHtml(html, 2024);

    expect(found[2025]).toEqual({
      year: 2025,
      leagueId: '98765',
      basePath: '/2025/f1/98765',
      source: 'url'
    });
    expect(found[2019]).toEqual({
      year: 2019,
      leagueId: '54321',
      basePath: '/archive/nfl/2019/54321',
      source: 'archive_url'
    });
    expect(found[2023]).toEqual({
      year: 2023,
      leagueId: '88888',
      basePath: '/2023/f1/88888',
      source: 'renew'
    });
  });

  it('parseAllTimeTableDoc extracts historical season podiums cleanly', () => {
    const html = `
      <table id="alltimetable">
        <tbody>
          <tr>
            <td><a href="https://football.fantasysports.yahoo.com/league/ftlm/2025">2025</a></td>
            <td><a href="/2025/f1/98765/4">Average Joes</a></td>
            <td><a href="/2025/f1/98765/1">Pork Chop Express</a></td>
            <td><a href="/2025/f1/98765/6">Da Bearsss</a></td>
            <td>--</td>
          </tr>
        </tbody>
      </table>
    `;
    const doc = new JSDOM(html).window.document;
    const podiums = lib.parseAllTimeTableDoc(doc);

    expect(podiums).toEqual([
      {
        seasonYear: 2025,
        leagueUrl: 'https://football.fantasysports.yahoo.com/league/ftlm/2025',
        first: { teamId: 4, teamName: 'Average Joes', href: '/2025/f1/98765/4' },
        second: { teamId: 1, teamName: 'Pork Chop Express', href: '/2025/f1/98765/1' },
        third: { teamId: 6, teamName: 'Da Bearsss', href: '/2025/f1/98765/6' }
      }
    ]);
  });

  it('isRateLimitStatus and isRetryableHttpStatus recognize Yahoo 999, 429, and 5xx codes', () => {
    expect(lib.isRateLimitStatus(999)).toBe(true);
    expect(lib.isRateLimitStatus(429)).toBe(true);
    expect(lib.isRateLimitStatus(200)).toBe(false);
    expect(lib.isRetryableHttpStatus(999)).toBe(true);
    expect(lib.isRetryableHttpStatus(503)).toBe(true);
    expect(lib.isRetryableHttpStatus(404)).toBe(false);
  });
});
