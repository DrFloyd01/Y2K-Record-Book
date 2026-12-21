import { describe, it, expect } from 'vitest';
import { buildPlayoffBracketHtml } from '../src/components/playoffView.js';
import { CRT_THEME, PRIDE_THEME, FTLM_THEME } from '../src/theme/theme.js';

describe('Playoff View Component', () => {
  const mockPlayoffMatchups = [
    { seasonYear: 2024, weekNumber: 15, stage: 'Semi-Finals', homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 135.2, awayOwner: 'Phillip', awayTeam: 'TDS', awayScore: 120.1, homeSeed: 1, awaySeed: 4 },
    { seasonYear: 2024, weekNumber: 16, stage: 'Championship Final', homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 145.0, awayOwner: 'Ryan', awayTeam: 'Donkey Squad', awayScore: 130.0, homeSeed: 1, awaySeed: 2 }
  ];

  const mockChampionship = {
    seasonYear: 2024,
    firstTeam: 'Globo Gym',
    firstOwner: 'Dylan',
    secondTeam: 'Donkey Squad',
    secondOwner: 'Ryan',
    thirdTeam: 'TDS',
    thirdOwner: 'Phillip'
  };

  it('should render playoff bracket with CRT theme and podium', () => {
    const html = buildPlayoffBracketHtml({
      season: 2024,
      playoffMatchups: mockPlayoffMatchups,
      championship: mockChampionship,
      theme: CRT_THEME
    });

    expect(html).toContain('PLAYOFF PODIUM FINISHERS');
    expect(html).toContain('Globo Gym');
    expect(html).toContain('Donkey Squad');
    expect(html).toContain('135.20');
    expect(html).toContain('145.00');
  });

  it('should render empty state message when no matchups exist', () => {
    const html = buildPlayoffBracketHtml({
      season: 2026,
      playoffMatchups: [],
      championship: null,
      theme: CRT_THEME
    });

    expect(html).toContain('NO_POSTSEASON_DATA');
  });

  it('should render 1-week labels for 2018 Y2K and 2-week labels for 2018 Pride Guys', () => {
    const y2kMatchups = [
      { seasonYear: 2018, weekNumber: 15, stage: 'Semi-Finals', homeOwner: 'Dylan', homeTeam: 'The Waterboys', homeScore: 134.37, awayOwner: 'Phillip', awayTeam: 'TDS', awayScore: 136.85, homeSeed: 1, awaySeed: 4 },
      { seasonYear: 2018, weekNumber: 16, stage: 'Nebuchadnezzar Cup', homeOwner: 'Phillip', homeTeam: 'TDS', homeScore: 159.34, awayOwner: 'Trace', awayTeam: 'ProudER', awayScore: 156.14, homeSeed: 1, awaySeed: 2 }
    ];

    const y2kHtml = buildPlayoffBracketHtml({
      season: 2018,
      playoffMatchups: y2kMatchups,
      championship: null,
      theme: CRT_THEME
    });

    expect(y2kHtml).toContain('WEEK 15');
    expect(y2kHtml).toContain('WEEK 16');
    expect(y2kHtml).not.toContain('WEEKS 14+15');
    expect(y2kHtml).not.toContain('WEEKS 16+17');

    const prideMatchups = [
      { seasonYear: 2018, weekNumber: 14, stage: 'Semi-Finals', homeOwner: 'Trace', homeTeam: 'ProudER', homeScore: 198, awayOwner: 'James', awayTeam: 'Beating Goff', awayScore: 193, homeSeed: 1, awaySeed: 4 }
    ];

    const prideHtml = buildPlayoffBracketHtml({
      season: 2018,
      playoffMatchups: prideMatchups,
      championship: null,
      theme: PRIDE_THEME
    });

    expect(prideHtml).toContain('WEEKS 14+15');
  });

  it('should render consolation ladder and draft order tournament when ladder matchups exist', () => {
    const ladderMatchups = [
      { seasonYear: 2025, weekNumber: 15, stage: 'Consolation Ladder', homeOwner: 'Nathan', homeTeam: 'Defense #1', homeScore: 100, awayOwner: 'Aidan', awayTeam: 'JD Vance', awayScore: 110, rawTier: 'LOSERS_CONSOLATION_LADDER' },
      { seasonYear: 2025, weekNumber: 16, stage: 'Consolation Ladder', homeOwner: 'Nathan', homeTeam: 'Defense #1', homeScore: 95, awayOwner: 'Phil', awayTeam: 'Joey Chestnuts', awayScore: 90, rawTier: 'LOSERS_CONSOLATION_LADDER' }
    ];

    const html = buildPlayoffBracketHtml({
      season: 2025,
      playoffMatchups: ladderMatchups,
      championship: null,
      theme: PRIDE_THEME
    });

    expect(html).toContain('CONSOLATION LADDER &amp; DRAFT ORDER TOURNAMENT');
    expect(html).toContain('FINAL LADDER PLACEMENT');
  });

  it('should render 12-team Pride Guys Consolation Ladder with draft picks #1 through #6', () => {
    const ladder12Matchups = [
      { seasonYear: 2026, weekNumber: 15, stage: 'Consolation Ladder', homeOwner: 'Aidan', homeTeam: "Aidan's Last Dance", homeSeed: 7, homeScore: 115, awayOwner: 'Brendan', awayTeam: 'Stroking my penix', awaySeed: 8, awayScore: 104 },
      { seasonYear: 2026, weekNumber: 15, stage: 'Consolation Ladder', homeOwner: 'Michael', homeTeam: 'CTESPN', homeSeed: 9, homeScore: 109, awayOwner: 'Andrew', awayTeam: 'L Central', awaySeed: 10, awayScore: 98 },
      { seasonYear: 2026, weekNumber: 15, stage: 'Consolation Ladder', homeOwner: 'Sean', homeTeam: 'Milkshake Baddies', homeSeed: 11, homeScore: 122, awayOwner: 'Phil', awayTeam: 'Joey Chestnuts', awaySeed: 12, awayScore: 95 },
      { seasonYear: 2026, weekNumber: 17, stage: 'Consolation Ladder', homeOwner: 'Aidan', homeTeam: "Aidan's Last Dance", homeSeed: 7, homeScore: 128, awayOwner: 'Sean', awayTeam: 'Milkshake Baddies', awaySeed: 11, awayScore: 114 },
      { seasonYear: 2026, weekNumber: 17, stage: 'Consolation Ladder', homeOwner: 'Michael', homeTeam: 'CTESPN', homeSeed: 9, homeScore: 110, awayOwner: 'Brendan', awayTeam: 'Stroking my penix', awaySeed: 8, awayScore: 102 },
      { seasonYear: 2026, weekNumber: 17, stage: 'Consolation Ladder', homeOwner: 'Andrew', homeTeam: 'L Central', homeSeed: 10, homeScore: 104, awayOwner: 'Phil', awayTeam: 'Joey Chestnuts', awaySeed: 12, awayScore: 91 }
    ];

    const html = buildPlayoffBracketHtml({
      season: 2026,
      playoffMatchups: ladder12Matchups,
      championship: null,
      theme: PRIDE_THEME
    });

    expect(html).toContain('draft slots #1–#6');
    expect(html).toContain('7v8, 9v10 &amp; 11v12'.replace('&amp;', '&'));
    expect(html).toContain('Pick #5');
    expect(html).toContain('Pick #6');
    expect(html).toContain('11TH / 12TH PLACE (DRAFT PICK #5 vs #6)');
  });

  it('should render upcoming 0-0 / TBD playoff and consolation matchups without crowning a winner', () => {
    const upcomingMatchups = [
      { seasonYear: 2026, weekNumber: 15, stage: 'Wild Card', homeOwner: 'Dustin', homeTeam: 'Dusty’s Dingleberries', homeSeed: 2, homeScore: 0, awayOwner: 'Alex', awayTeam: 'Darnold Schwarzenegger', awaySeed: 7, awayScore: 0, winner: 'TBD', isPlayoff: true },
      { seasonYear: 2026, weekNumber: 15, stage: 'Consolation Ladder', homeOwner: 'Aidan', homeTeam: "Aidan's Last Dance", homeSeed: 7, homeScore: 0, awayOwner: 'Brendan', awayTeam: 'Stroking my penix', awaySeed: 8, awayScore: 0, winner: 'TBD', isPlayoff: true },
      { seasonYear: 2026, weekNumber: 15, stage: 'Consolation Ladder', homeOwner: 'Michael', homeTeam: 'CTESPN', homeSeed: 9, homeScore: 0, awayOwner: 'Andrew', awayTeam: 'L Central', awaySeed: 10, awayScore: 0, winner: 'TBD', isPlayoff: true }
    ];
    const standings = [
      { rank: 7, ownerName: 'Aidan', teamName: "Aidan's Last Dance" },
      { rank: 8, ownerName: 'Brendan', teamName: 'Stroking my penix' },
      { rank: 9, ownerName: 'Michael', teamName: 'CTESPN' },
      { rank: 10, ownerName: 'Andrew', teamName: 'L Central' }
    ];

    const html = buildPlayoffBracketHtml({
      season: 2026,
      playoffMatchups: upcomingMatchups,
      championship: null,
      standings,
      theme: PRIDE_THEME
    });

    expect(html).toContain('UPCOMING');
    expect(html).toContain('>TBD<');
    expect(html).not.toContain('crt-glow-pink-pink');
    // Standings fallback assigns Pick #1 to #7 Aidan (home), not away team Brendan
    expect(html).toMatch(/Pick #1[\s\S]*?Aidan's Last Dance/);
  });

  it('should render upcoming 0-0 / TBD FTLM Week 15 Wild Card cards in pure broadsheet palette', () => {
    const ftlmUpcoming = [
      { seasonYear: 2026, weekNumber: 15, stage: 'Wild Card', homeOwner: 'Heather', homeTeam: 'The Lone Female', homeSeed: 6, homeScore: 0, awayOwner: 'Pat', awayTeam: 'Sam I Am Seeing Ghosts 👻', awaySeed: 3, awayScore: 0, winner: 'TBD', isPlayoff: true },
      { seasonYear: 2026, weekNumber: 15, stage: 'Wild Card', homeOwner: 'Tony', homeTeam: 'TDs and Beer', homeSeed: 5, homeScore: 0, awayOwner: 'Joel', awayTeam: 'Touch of the Downs', awaySeed: 4, awayScore: 0, winner: 'TBD', isPlayoff: true }
    ];

    const html = buildPlayoffBracketHtml({
      season: 2026,
      playoffMatchups: ftlmUpcoming,
      championship: null,
      standings: [],
      theme: FTLM_THEME
    });

    expect(html).toContain('UPCOMING');
    expect(html).toContain('>TBD<');
    expect(html).toContain('text-ftlm-ink');
    expect(html).toContain('bg-ftlm-brassTint');
    expect(html).not.toContain('crt-glow');
    expect(html).not.toContain('bg-black');
    expect(html).not.toContain('text-pink-');
    expect(html).not.toContain('text-purple-');
    expect(html).not.toContain('text-emerald-3');
  });
});

