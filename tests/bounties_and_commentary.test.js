import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import {
  evaluateWeek1,
  evaluateWeek2,
  evaluateWeek3,
  evaluateWeek4,
  evaluateWeek5,
  evaluateWeek6,
  evaluateWeek7,
  evaluateWeek8,
  evaluateWeek9,
  evaluateWeek10,
  evaluateWeek11,
  evaluateWeek12,
  evaluateWeek13,
  evaluateWeek14,
  computeLedgerSummary,
  finalizeIndexHtmlWeek14Markers,
  BUY_IN_TIERS,
  normalizeManager
} from '../scripts/evaluate_y2k_bounties.js';
import {
  computeH2H,
  generateY2kDrafts,
  generatePrideDrafts
} from '../scripts/generate_commentary_drafts.js';

describe('Y2K Weekly Bounties Evaluation Suite', () => {
  const leagueData = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/leagueData.json'), 'utf8'));
  const matchups = leagueData.allMatchups || [];

  it('should correctly evaluate Week 1 Hot Start (High Score)', () => {
    const res = evaluateWeek1(matchups);
    expect(res.winner.manager).toBe('Dylan');
    expect(res.winner.score).toBeCloseTo(197.70, 2);
    expect(res.runnerUp.manager).toBe('Alex');
    expect(res.runnerUp.score).toBeCloseTo(180.56, 2);
  });

  it('should correctly evaluate Week 2 Zero to Hero (Largest Jump)', () => {
    const res = evaluateWeek2(matchups);
    expect(res.winner.manager).toBe('Dustin');
    expect(res.winner.jump).toBeCloseTo(80.66, 2);
    expect(res.winner.w1Score).toBeCloseTo(115.80, 2);
    expect(res.winner.w2Score).toBeCloseTo(196.46, 2);

    expect(res.runnerUp.manager).toBe('Ryan');
    expect(res.runnerUp.jump).toBeCloseTo(34.66, 2);

    expect(res.third.manager).toBe('Phillip');
    expect(res.third.jump).toBeCloseTo(14.72, 2);
  });

  it('should correctly evaluate Week 3 Julio Jonesing (High Non-TD Scorer)', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const res = evaluateWeek3(lineups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Mike');
    expect(res.winner.player).toBe('Drake London');
    expect(res.winner.points).toBeCloseTo(32.40, 2);
    expect(res.runnerUp.manager).toBe('Dustin');
    expect(res.runnerUp.player).toBe('Jaylen Warren');
  });

  it('should correctly evaluate Week 4 The Massacre (Largest Blowout Margin)', () => {
    const res = evaluateWeek4(matchups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Boaz');
    expect(res.winner.team).toBe('Aaron codger');
    expect(res.margin).toBeCloseTo(63.36, 2);
    expect(res.loser.manager).toBe('Tess');
    expect(res.loser.team).toBe('Tess Finesse');

    expect(res.runnerUp.manager).toBe('Dylan');
    expect(res.runnerUpMargin).toBeCloseTo(49.04, 2);

    expect(res.third.manager).toBe('Dustin');
    expect(res.thirdMargin).toBeCloseTo(31.34, 2);
  });

  it('should correctly evaluate Week 5 Lick My Nuts, Yahoo (Most Points Over Projection)', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const res = evaluateWeek5(lineups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Tess');
    expect(res.winner.team).toBe('Tess Finesse');
    expect(res.diff).toBeCloseTo(49.90, 2);

    expect(res.runnerUp.manager).toBe('Casey');
    expect(res.runnerUpDiff).toBeCloseTo(38.82, 2);

    expect(res.third.manager).toBe('Dylan');
    expect(res.thirdDiff).toBeCloseTo(25.58, 2);
  });

  it('should correctly evaluate Week 6 I’m Sorry for Earlier Yahoo, I love you (Closest to Projection)', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const res = evaluateWeek6(lineups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Mike');
    expect(res.winner.team).toBe('IRked');
    expect(res.diff).toBeCloseTo(3.50, 2);

    expect(res.runnerUp.manager).toBe('Ryan');
    expect(res.runnerUpDiff).toBeCloseTo(3.70, 2);

    expect(res.third.manager).toBe('Cooper');
    expect(res.thirdDiff).toBeCloseTo(4.01, 2);
  });

  it('should correctly evaluate Week 7 Halftime Bonus (#1 on Standings through Week 7)', () => {
    const standings = leagueData.seasonData?.['2026']?.standings || [];
    const res = evaluateWeek7(standings, matchups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Dylan');
    expect(res.winner.team).toBe('Globo Gym');
    expect(res.winner.record).toBe('7-0');
    expect(res.winner.pointsFor).toBeCloseTo(1071.62, 2);

    expect(res.runnerUp.manager).toBe('Dustin');
    expect(res.runnerUp.record).toBe('5-2');

    expect(res.third.manager).toBe('Alex');
    expect(res.third.record).toBe('4-3');
  });

  it('should correctly evaluate Week 8 The Vulture Award (Lowest Yards with 2+ TDs)', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const res = evaluateWeek8(lineups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Boaz');
    expect(res.winner.team).toBe('Aaron codger');
    expect(res.winner.player).toBe('Josh Jacobs');
    expect(res.winner.yards).toBe(52);
    expect(res.winner.tds).toBe(2);
    expect(res.winner.points).toBeCloseTo(21.70, 2);

    expect(res.runnerUp.manager).toBe('Boaz');
    expect(res.runnerUp.player).toBe("D'Andre Swift");
    expect(res.runnerUp.yards).toBe(79);
    expect(res.runnerUp.tds).toBe(3);

    expect(res.third.manager).toBe('Cooper');
    expect(res.third.player).toBe('Brock Bowers');
    expect(res.third.yards).toBe(92);
    expect(res.third.tds).toBe(2);
  });

  it('should correctly evaluate Week 9 12th Man (Bench Hero)', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const res = evaluateWeek9(lineups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Mike');
    expect(res.winner.team).toBe('IRked');
    expect(res.winner.player).toBe('C.J. Stroud');
    expect(res.winner.points).toBeCloseTo(46.86, 2);
  });

  it('should correctly evaluate Week 10 The Dimebag (Most 10+ pt Starters)', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const res = evaluateWeek10(lineups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Cooper');
    expect(res.winner.team).toBe('Trenches cooper');
    expect(res.winner.count).toBe(7);
    expect(res.winner.doubleDigitPts).toBeCloseTo(165.58, 2);
  });

  it('should correctly evaluate Week 11 Ground & Pound (RB1 + RB2)', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const res = evaluateWeek11(lineups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Dustin');
    expect(res.winner.team).toBe('Dusty’s Dingleberries');
    expect(res.winner.rbPts).toBeCloseTo(63.70, 2);
  });

  it('should correctly evaluate Week 12 Thanksgiving Feast (Holiday Games)', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const res = evaluateWeek12(lineups);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Cooper');
    expect(res.winner.team).toBe('Trenches cooper');
    expect(res.winner.holidayPts).toBeCloseTo(92.30, 2);
  });

  it('should evaluate Week 13 The Cardiac Arrest (Narrowest Margin of Victory) and guard unplayed weeks', () => {
    // Unplayed / zero-score Week 13 fixtures return null
    expect(evaluateWeek13([
      { seasonYear: 2026, weekNumber: 13, homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 0, awayOwner: 'Dustin', awayTeam: 'Dusty’s Dingleberries', awayScore: 0 }
    ])).toBeNull();

    // Completed Week 13 games select narrowest win (ignoring ties)
    const mockW13 = [
      { seasonYear: 2026, weekNumber: 13, homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 142.50, awayOwner: 'Dustin', awayTeam: 'Dusty’s Dingleberries', awayScore: 120.10 },
      { seasonYear: 2026, weekNumber: 13, homeOwner: 'Casey', homeTeam: 'AARPFL', homeScore: 111.42, awayOwner: 'Mike', awayTeam: 'IRked', awayScore: 112.06 },
      { seasonYear: 2026, weekNumber: 13, homeOwner: 'Ryan', homeTeam: 'Donkey Squad', homeScore: 105.00, awayOwner: 'Jasper', awayTeam: "Blue's Balls", awayScore: 105.00 }, // tie ignored
      { seasonYear: 2026, weekNumber: 13, homeOwner: 'Boaz', homeTeam: 'Aaron codger', homeScore: 130.10, awayOwner: 'Tess', awayTeam: 'Tess Finesse', awayScore: 128.00 }
    ];
    const res = evaluateWeek13(mockW13);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Mike');
    expect(res.loser.manager).toBe('Casey');
    expect(res.margin).toBeCloseTo(0.64, 2);
    expect(res.runnerUp.manager).toBe('Boaz');
    expect(res.runnerUpMargin).toBeCloseTo(2.10, 2);
  });

  it('should evaluate Week 14 Regular Season Scoring Title strictly over Weeks 1-14 and guard unplayed Week 14', () => {
    // Before Week 14 completes, returns null
    const throughW12 = matchups.filter(m => (m.seasonYear === 2026 || m.year === 2026) && Number(m.weekNumber || m.week) <= 12);
    expect(evaluateWeek14([], throughW12)).toBeNull();

    // Once Week 14 completes, sums strictly Weeks 1-14 and ignores Week 15+ playoff points
    const mockRegAndPlayoffs = [
      { seasonYear: 2026, weekNumber: 1, homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 150.0, awayOwner: 'Dustin', awayTeam: 'Dusty’s Dingleberries', awayScore: 140.0 },
      { seasonYear: 2026, weekNumber: 14, homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 130.0, awayOwner: 'Dustin', awayTeam: 'Dusty’s Dingleberries', awayScore: 160.0 },
      // Playoff Week 15 must NOT affect Week 14 Regular Season Scoring Title
      { seasonYear: 2026, weekNumber: 15, homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 220.0, awayOwner: 'Dustin', awayTeam: 'Dusty’s Dingleberries', awayScore: 90.0 }
    ];
    const res = evaluateWeek14([], mockRegAndPlayoffs);
    expect(res).toBeDefined();
    expect(res.winner.manager).toBe('Dustin');
    expect(res.winner.pointsFor).toBeCloseTo(300.0, 2);
    expect(res.winner.record).toBe('1-1');
    expect(res.runnerUp.manager).toBe('Dylan');
    expect(res.runnerUp.pointsFor).toBeCloseTo(280.0, 2);
  });

  it('should compute correct ledger payouts and qualification status through Week 12', () => {
    const lineups = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/lineups/y2k_2026_lineups.json'), 'utf8'));
    const standings = leagueData.seasonData?.['2026']?.standings || [];
    const w1 = evaluateWeek1(matchups);
    const w2 = evaluateWeek2(matchups);
    const w3 = evaluateWeek3(lineups);
    const w4 = evaluateWeek4(matchups);
    const w5 = evaluateWeek5(lineups);
    const w6 = evaluateWeek6(lineups);
    const w7 = evaluateWeek7(standings, matchups);
    const w8 = evaluateWeek8(lineups);
    const w9 = evaluateWeek9(lineups);
    const w10 = evaluateWeek10(lineups);
    const w11 = evaluateWeek11(lineups);
    const w12 = evaluateWeek12(lineups);
    const summary = computeLedgerSummary([w1, w2, w3, w4, w5, w6, w7, w8, w9, w10, w11, w12]);

    // Dylan has 2 wins (W1, W7): qualifies in W1, W7 pays $5.00
    expect(summary['Dylan'].wins).toBe(2);
    expect(summary['Dylan'].isQualified).toBe(true);
    expect(summary['Dylan'].totalPayout).toBe(5.0);
    expect(w7.payout).toBe(5.0);

    // Mike has 3 wins (W3, W6, W9): qualifies in W3, W6 & W9 pay $5.00 each ($10 total)
    expect(summary['Mike'].wins).toBe(3);
    expect(summary['Mike'].isQualified).toBe(true);
    expect(summary['Mike'].totalPayout).toBe(10.0);
    expect(w6.payout).toBe(5.0);
    expect(w9.payout).toBe(5.0);

    // Boaz has 2 wins (W4, W8): qualifies in W4, W8 pays $10.00 ($5 Boost Tier)
    expect(summary['Boaz'].wins).toBe(2);
    expect(summary['Boaz'].isQualified).toBe(true);
    expect(summary['Boaz'].totalPayout).toBe(10.0);
    expect(w8.payout).toBe(10.0);

    // Dustin has 2 wins (W2, W11): qualifies in W2, W11 pays $25.00
    expect(summary['Dustin'].wins).toBe(2);
    expect(summary['Dustin'].isQualified).toBe(true);
    expect(summary['Dustin'].totalPayout).toBe(25.0);
    expect(w11.payout).toBe(25.0);

    // Cooper has 2 wins (W10, W12): qualifies in W10, W12 pays $5.00
    expect(summary['Cooper'].wins).toBe(2);
    expect(summary['Cooper'].isQualified).toBe(true);
    expect(summary['Cooper'].totalPayout).toBe(5.0);
    expect(w10.payout).toBe(0.0);
    expect(w12.payout).toBe(5.0);

    // Tess has 1 win (W5): qualifies, $0 payout, $10 repeat rate
    expect(summary['Tess'].wins).toBe(1);
    expect(summary['Tess'].isQualified).toBe(true);
    expect(summary['Tess'].totalPayout).toBe(0.0);

    // Unqualified managers
    expect(summary['Alex'].wins).toBe(0);
    expect(summary['Alex'].isQualified).toBe(false);
  });

  it('should ensure all 12 active managers are registered in BUY_IN_TIERS', () => {
    const managers = Object.keys(BUY_IN_TIERS);
    expect(managers).toHaveLength(12);
    expect(managers).toContain('Dustin');
    expect(managers).toContain('Alex');
    expect(managers).toContain('Boaz');
    expect(managers).toContain('Dylan');
    expect(managers).toContain('Casey');
  });
});

describe('Commentary Draft Generation Suite', () => {
  const leagueData = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/leagueData.json'), 'utf8'));
  const matchups = leagueData.allMatchups || [];

  it('should accurately compute historical H2H records and streaks', () => {
    const dylanTess = computeH2H(matchups, 'Dylan', 'Tess');
    expect(dylanTess.owner1Wins).toBeGreaterThanOrEqual(4);
    expect(dylanTess.streak).toContain('Dylan');
  });

  it('should generate Y2K drafts for Week 2-8 recaps and Week 3-9 previews', () => {
    const drafts = generateY2kDrafts();
    expect(drafts).toBeDefined();
    expect(drafts.w2RecapMatchups).toHaveLength(6);
    expect(drafts.w3PreviewMatchups).toHaveLength(6);
    expect(drafts.w3RecapMatchups).toHaveLength(6);
    expect(drafts.w4PreviewMatchups).toHaveLength(6);
    expect(drafts.w4RecapMatchups).toHaveLength(6);
    expect(drafts.w5PreviewMatchups).toHaveLength(6);
    expect(drafts.w5RecapMatchups).toHaveLength(6);
    expect(drafts.w6PreviewMatchups).toHaveLength(6);
    expect(drafts.w7RecapMatchups).toHaveLength(6);
    expect(drafts.w8PreviewMatchups).toHaveLength(6);
    expect(drafts.w8RecapMatchups).toHaveLength(6);
    expect(drafts.w9PreviewMatchups).toHaveLength(6);
    expect(drafts.w14PreviewMatchups).toHaveLength(6);

    // Check specific matchups present
    const dylanTessRecap = drafts.w2RecapMatchups.find(m => m.homeOwner === 'Dylan' && m.awayOwner === 'Tess');
    expect(dylanTessRecap).toBeDefined();
    expect(dylanTessRecap.writeup).toContain('D\'Oh!');

    const dustinAlexRecap = drafts.w2RecapMatchups.find(m => m.homeOwner === 'Dustin' && m.awayOwner === 'Alex');
    expect(dustinAlexRecap).toBeDefined();
    expect(dustinAlexRecap.writeup).toContain('Zero to Hero');

    const dylanRyanW3Recap = drafts.w3RecapMatchups.find(m => m.homeOwner === 'Dylan' && m.awayOwner === 'Ryan');
    expect(dylanRyanW3Recap).toBeDefined();
    expect(dylanRyanW3Recap.writeup).toContain('three piece');

    const dylanCaseyW4Preview = drafts.w4PreviewMatchups.find(m => m.homeOwner === 'Dylan' && m.awayOwner === 'Casey');
    expect(dylanCaseyW4Preview).toBeDefined();
    expect(dylanCaseyW4Preview.writeup).toContain('Clash of founding OGs');

    const boazTessW4Recap = drafts.w4RecapMatchups.find(m => m.homeOwner === 'Boaz' && m.awayOwner === 'Tess');
    expect(boazTessW4Recap).toBeDefined();
    expect(boazTessW4Recap.writeup).toContain('The Massacre');

    const dylanTraceW5Preview = drafts.w5PreviewMatchups.find(m => m.homeOwner === 'Dylan' && m.awayOwner === 'Trace');
    expect(dylanTraceW5Preview).toBeDefined();
    expect(dylanTraceW5Preview.writeup).toContain('Clash of founding OGs');

    const dustinTessW5Recap = drafts.w5RecapMatchups.find(m => m.homeOwner === 'Dustin' && m.awayOwner === 'Tess');
    expect(dustinTessW5Recap).toBeDefined();
    expect(dustinTessW5Recap.writeup).toContain('Kryptonite Curse Broken');

    const dylanPhilW6Preview = drafts.w6PreviewMatchups.find(m => m.homeOwner === 'Dylan' && m.awayOwner === 'Phillip');
    expect(dylanPhilW6Preview).toBeDefined();
    expect(dylanPhilW6Preview.writeup).toContain('signature rivalry');

    const dylanBoazW7Recap = drafts.w7RecapMatchups.find(m => m.homeOwner === 'Dylan' && m.awayOwner === 'Boaz');
    expect(dylanBoazW7Recap).toBeDefined();
    expect(dylanBoazW7Recap.writeup).toContain('Halftime Bonus');

    const dylanDustinW8Preview = drafts.w8PreviewMatchups.find(m => m.homeOwner === 'Dylan' && m.awayOwner === 'Dustin');
    expect(dylanDustinW8Preview).toBeDefined();
    expect(dylanDustinW8Preview.writeup).toContain('The Vulture Award');

    const boazAlexW8Recap = drafts.w8RecapMatchups.find(m => m.homeOwner === 'Boaz' && m.awayOwner === 'Alex');
    expect(boazAlexW8Recap).toBeDefined();
    expect(boazAlexW8Recap.writeup).toContain('Josh Jacobs');

    const dylanCooperW9Preview = drafts.w9PreviewMatchups.find(m => m.homeOwner === 'Dylan' && m.awayOwner === 'Cooper');
    expect(dylanCooperW9Preview).toBeDefined();
    expect(dylanCooperW9Preview.writeup).toContain('12th Man (Bench Hero)');

    const phillipRyanW14Preview = drafts.w14PreviewMatchups.find(m => m.homeOwner === 'Phillip' && m.awayOwner === 'Ryan');
    expect(phillipRyanW14Preview).toBeDefined();
    expect(phillipRyanW14Preview.isGameOfTheWeek).toBe(true);
    expect(phillipRyanW14Preview.writeup).toContain('win-or-go-home');
    const mikeJasperW14Preview = drafts.w14PreviewMatchups.find(m => m.homeOwner === 'Mike' && m.awayOwner === 'Jasper');
    expect(mikeJasperW14Preview).toBeDefined();
    expect(mikeJasperW14Preview.writeup).toContain('#7 wildcard berth');
  });

  it('should generate Pride Guys drafts for Week 2-8 recaps and Week 3-9 previews', () => {
    const drafts = generatePrideDrafts();
    expect(drafts).toBeDefined();
    expect(drafts.w2RecapMatchups).toHaveLength(6);
    expect(drafts.w3PreviewMatchups).toHaveLength(6);
    expect(drafts.w3RecapMatchups).toHaveLength(6);
    expect(drafts.w4PreviewMatchups).toHaveLength(6);
    expect(drafts.w4RecapMatchups).toHaveLength(6);
    expect(drafts.w5PreviewMatchups).toHaveLength(6);
    expect(drafts.w5RecapMatchups).toHaveLength(6);
    expect(drafts.w6PreviewMatchups).toHaveLength(6);
    expect(drafts.w7RecapMatchups).toHaveLength(6);
    expect(drafts.w8PreviewMatchups).toHaveLength(6);
    expect(drafts.w8RecapMatchups).toHaveLength(6);
    expect(drafts.w9PreviewMatchups).toHaveLength(6);
    expect(drafts.w14PreviewMatchups).toHaveLength(6);

    const mikeTrace = drafts.w2RecapMatchups.find(m => m.homeOwner === 'Michael Anderson' && m.awayOwner === 'Trace Bakulich');
    expect(mikeTrace).toBeDefined();
    expect(mikeTrace.writeup).toContain('159.78');

    const andrewBrodie = drafts.w2RecapMatchups.find(m => m.homeOwner === 'Andrew Wilson' && m.awayOwner === 'Brodie Pirtle');
    expect(andrewBrodie).toBeDefined();
    expect(andrewBrodie.writeup).toContain('Brodie Pirtle');

    const tylerMikeW3Recap = drafts.w3RecapMatchups.find(m => m.homeOwner === 'Tyler Hicks' && m.awayOwner === 'Michael Anderson');
    expect(tylerMikeW3Recap).toBeDefined();
    expect(tylerMikeW3Recap.writeup).toContain('D\'Oh!');

    const tylerPhilW4Preview = drafts.w4PreviewMatchups.find(m => m.homeOwner === 'Tyler Hicks' && m.awayOwner === 'Phillip Busick');
    expect(tylerPhilW4Preview).toBeDefined();
    expect(tylerPhilW4Preview.writeup).toContain('Top of the table');

    const mikeDylanW4Recap = drafts.w4RecapMatchups.find(m => m.homeOwner === 'Michael Anderson' && m.awayOwner === 'Dylan Soth');
    expect(mikeDylanW4Recap).toBeDefined();
    expect(mikeDylanW4Recap.writeup).toContain('kryptonite hex is officially broken');

    const brodieAustinW5Preview = drafts.w5PreviewMatchups.find(m => m.homeOwner === 'Brodie Pirtle' && m.awayOwner === 'Austin Geller');
    expect(brodieAustinW5Preview).toBeDefined();
    expect(brodieAustinW5Preview.writeup).toContain('Game of the Week');

    const philMikeW5Recap = drafts.w5RecapMatchups.find(m => m.homeOwner === 'Phillip Busick' && m.awayOwner === 'Michael Anderson');
    expect(philMikeW5Recap).toBeDefined();
    expect(philMikeW5Recap.writeup).toContain('Cellar Desperation Bowl');

    const tylerAidanW6Preview = drafts.w6PreviewMatchups.find(m => m.homeOwner === 'Tyler Hicks' && m.awayOwner === 'Aidan O\'Sullivan');
    expect(tylerAidanW6Preview).toBeDefined();
    expect(tylerAidanW6Preview.writeup).toContain('Game of the Week');

    const austinNathanW7Recap = drafts.w7RecapMatchups.find(m => m.homeOwner === 'Austin Geller' && m.awayOwner === 'Nathan Wells');
    expect(austinNathanW7Recap).toBeDefined();
    expect(austinNathanW7Recap.writeup).toContain('Quinshon Judkins');

    const nathanBrodieW8Preview = drafts.w8PreviewMatchups.find(m => m.homeOwner === 'Nathan Wells' && m.awayOwner === 'Brodie Pirtle');
    expect(nathanBrodieW8Preview).toBeDefined();
    expect(nathanBrodieW8Preview.writeup).toContain('Game of the Week');

    const nathanBrodieW8Recap = drafts.w8RecapMatchups.find(m => m.homeOwner === 'Nathan Wells' && m.awayOwner === 'Brodie Pirtle');
    expect(nathanBrodieW8Recap).toBeDefined();
    expect(nathanBrodieW8Recap.writeup).toContain('345.64-point');

    const austinTylerW9Preview = drafts.w9PreviewMatchups.find(m => m.homeOwner === 'Austin Geller' && m.awayOwner === 'Tyler Hicks');
    expect(austinTylerW9Preview).toBeDefined();
    expect(austinTylerW9Preview.writeup).toContain('Game of the Week');

    const aidanAustinW14Preview = drafts.w14PreviewMatchups.find(m => m.homeOwner === "Aidan O'Sullivan" && m.awayOwner === 'Austin Geller');
    expect(aidanAustinW14Preview).toBeDefined();
    expect(aidanAustinW14Preview.isGameOfTheWeek).toBe(true);
    expect(aidanAustinW14Preview.writeup).toContain('First-Round Bye');
    const brendanTylerW14Preview = drafts.w14PreviewMatchups.find(m => m.homeOwner === 'Brendan Sanders' && m.awayOwner === 'Tyler Hicks');
    expect(brendanTylerW14Preview).toBeDefined();
    expect(brendanTylerW14Preview.writeup).toContain('8-6');
  });

  it('should verify draft files exist on disk in docs/', () => {
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_2_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_3_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_3_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_4_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_4_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_5_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_5_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_6_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_7_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_8_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_8_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_9_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/Y2K_2026_WEEK_14_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_2_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_3_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_3_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_4_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_4_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_5_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_5_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_6_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_7_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_8_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_8_RECAP.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_9_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/PRIDE_2026_WEEK_14_PREVIEW.md'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/drafts/Y2K_2026_COMMENTARY_BACKUP.json'))).toBe(true);
    expect(existsSync(resolve(process.cwd(), 'docs/drafts/PRIDE_2026_COMMENTARY_BACKUP.json'))).toBe(true);
  });

  it('should verify live published commentary has Weeks 2-8 recaps/previews and Week 9 previews live', () => {
    const liveY2k = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/leagueData.json'), 'utf8'));
    const livePride = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/prideGuysData.json'), 'utf8'));

    // Live Y2K weeks 2-8 & week 9 preview published
    expect(liveY2k.weeklyCommentary['2026']['2'].mode).toBe('recap');
    expect(liveY2k.weeklyCommentary['2026']['2'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['3'].mode).toBe('recap');
    expect(liveY2k.weeklyCommentary['2026']['3'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['4'].mode).toBe('recap');
    expect(liveY2k.weeklyCommentary['2026']['4'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['5'].mode).toBe('recap');
    expect(liveY2k.weeklyCommentary['2026']['5'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['6'].mode).toBe('preview');
    expect(liveY2k.weeklyCommentary['2026']['6'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['7'].mode).toBe('recap');
    expect(liveY2k.weeklyCommentary['2026']['7'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['8'].mode).toBe('recap');
    expect(liveY2k.weeklyCommentary['2026']['8'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['8'].matchups[0].previewWriteup).toBeTruthy();
    expect(liveY2k.weeklyCommentary['2026']['8'].matchups[0].recapWriteup).toBeTruthy();
    expect(liveY2k.weeklyCommentary['2026']['9'].mode).toBe('preview');
    expect(liveY2k.weeklyCommentary['2026']['9'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['14'].mode).toBe('preview');
    expect(liveY2k.weeklyCommentary['2026']['14'].matchups.length).toBe(6);
    expect(liveY2k.weeklyCommentary['2026']['14'].matchups.some(m => m.isGameOfTheWeek)).toBe(true);

    // Live Pride weeks 2-8 & week 9 preview published
    expect(livePride.weeklyCommentary['2026']['2'].mode).toBe('recap');
    expect(livePride.weeklyCommentary['2026']['2'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['3'].mode).toBe('recap');
    expect(livePride.weeklyCommentary['2026']['3'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['4'].mode).toBe('recap');
    expect(livePride.weeklyCommentary['2026']['4'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['5'].mode).toBe('recap');
    expect(livePride.weeklyCommentary['2026']['5'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['6'].mode).toBe('preview');
    expect(livePride.weeklyCommentary['2026']['6'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['7'].mode).toBe('recap');
    expect(livePride.weeklyCommentary['2026']['7'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['8'].mode).toBe('recap');
    expect(livePride.weeklyCommentary['2026']['8'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['8'].matchups[0].previewWriteup).toBeTruthy();
    expect(livePride.weeklyCommentary['2026']['8'].matchups[0].recapWriteup).toBeTruthy();
    expect(livePride.weeklyCommentary['2026']['9'].mode).toBe('preview');
    expect(livePride.weeklyCommentary['2026']['9'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['14'].mode).toBe('preview');
    expect(livePride.weeklyCommentary['2026']['14'].matchups.length).toBe(6);
    expect(livePride.weeklyCommentary['2026']['14'].matchups.some(m => m.isGameOfTheWeek)).toBe(true);
  });

  it('should have all 14 Y2K bounty cards populated in index.html with Dylan (Globo Gym) on Week 14', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    const winnerMatches = [...html.matchAll(/👑 Winner:<\/span>\s*<span[^>]*>([^<]+)<\/span>/g)].map(m => m[1].trim());
    expect(winnerMatches).toHaveLength(14);
    expect(winnerMatches.every(w => w !== 'TBD' && w !== '—' && w.length > 0)).toBe(true);
    expect(winnerMatches[13]).toBe('Dylan (Globo Gym)');
    const w14Section = html.slice(html.indexOf('WEEK 14'));
    expect(w14Section).toMatch(/\d{4}\.\d{2} PF/);
  });

  it('should clear stale Week 14 projected markers via finalizeIndexHtmlWeek14Markers', () => {
    const sampleHtml = `
      <span class="text-xs text-emerald-500 font-normal">Weeks 1–13 Final • W14 Projected</span>
      <strong class="text-amber-300">Mike (3W • $10.00), Dylan (3W* • $10.00*), Cooper (2W • $5.00)</strong>
    `;
    const finalized = finalizeIndexHtmlWeek14Markers(sampleHtml, 'Dylan');
    expect(finalized).toContain('Weeks 1–14 Final');
    expect(finalized).not.toContain('W14 Projected');
    expect(finalized).toContain('Dylan (3W • $10.00)');
    expect(finalized).not.toContain('3W*');
    expect(finalized).not.toContain('$10.00*');
  });
});
