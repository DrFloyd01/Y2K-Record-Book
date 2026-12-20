import { describe, it, expect } from 'vitest';
import {
  classifyY2kPlayoffMatchups,
  classifyPridePlayoffMatchups
} from '../src/analytics/playoffs.js';
import { selectWeeksToSync } from '../scripts/sync_yahoo_lineups.js';

describe('Playoff Classification & Sync Engine', () => {
  describe('Y2K 2026 7-Team Playoff (#1 Seed Bye)', () => {
    const standings12 = [
      { rank: 1, ownerName: 'Dylan', teamName: 'Globo Gym', pointsFor: 2150.4 },
      { rank: 2, ownerName: 'Dustin', teamName: 'Dusty’s Dingleberries', pointsFor: 2180.2 },
      { rank: 3, ownerName: 'Boaz', teamName: 'Aaron codger', pointsFor: 1990.0 },
      { rank: 4, ownerName: 'Cooper', teamName: 'Trenches cooper', pointsFor: 1950.5 },
      { rank: 5, ownerName: 'Alex', teamName: 'Darnold Schwarzenegger', pointsFor: 1920.1 },
      { rank: 6, ownerName: 'Phillip', teamName: 'Ho Chi Win City', pointsFor: 1880.0 },
      { rank: 7, ownerName: 'Mike', teamName: 'IRked', pointsFor: 1840.6 },
      { rank: 8, ownerName: 'Ryan', teamName: 'Donkey Squad', pointsFor: 1790.0 },
      { rank: 9, ownerName: 'Jasper', teamName: "Blue's Balls", pointsFor: 1750.0 },
      { rank: 10, ownerName: 'Casey', teamName: 'AARPFL', pointsFor: 1700.0 },
      { rank: 11, ownerName: 'Tess', teamName: 'Tess Finesse', pointsFor: 1650.0 },
      { rank: 12, ownerName: 'Trace', teamName: 'Gl Hf (you’re gay)', pointsFor: 1600.0 }
    ];

    const week15Raw = [
      // 3 Championship Wild Card games (#2v#7, #3v#6, #4v#5; #1 Dylan on Bye)
      { week: 15, homeOwner: 'Dustin', homeTeam: 'Dusty’s Dingleberries', homeScore: 155.2, awayOwner: 'Mike', awayTeam: 'IRked', awayScore: 120.4 },
      { week: 15, homeOwner: 'Boaz', homeTeam: 'Aaron codger', homeScore: 130.0, awayOwner: 'Phillip', awayTeam: 'Ho Chi Win City', awayScore: 141.8 },
      { week: 15, homeOwner: 'Cooper', homeTeam: 'Trenches cooper', homeScore: 148.5, awayOwner: 'Alex', awayTeam: 'Darnold Schwarzenegger', awayScore: 132.1 },
      // Non-playoff consolation games (#8-#12) — should be excluded from Y2K championship bracket
      { week: 15, homeOwner: 'Ryan', homeTeam: 'Donkey Squad', homeScore: 110.0, awayOwner: 'Jasper', awayTeam: "Blue's Balls", awayScore: 102.0 },
      { week: 15, homeOwner: 'Casey', homeTeam: 'AARPFL', homeScore: 95.0, awayOwner: 'Tess', awayTeam: 'Tess Finesse', awayScore: 112.0 }
    ];

    const week16Raw = [
      // 2 Semi-Finals: #1 Dylan vs #6 Phillip; #2 Dustin vs #4 Cooper
      { week: 16, homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 162.4, awayOwner: 'Phillip', awayTeam: 'Ho Chi Win City', awayScore: 149.1 },
      { week: 16, homeOwner: 'Dustin', homeTeam: 'Dusty’s Dingleberries', homeScore: 138.0, awayOwner: 'Cooper', awayTeam: 'Trenches cooper', awayScore: 151.6 },
      // Consolation / 5th place game among Wild Card losers — excluded from Y2K championship bracket
      { week: 16, homeOwner: 'Boaz', homeTeam: 'Aaron codger', homeScore: 125.0, awayOwner: 'Alex', awayTeam: 'Darnold Schwarzenegger', awayScore: 118.0 }
    ];

    const week17Raw = [
      // Nebuchadnezzar Cup (#1 Dylan vs #4 Cooper) & 3rd Place Game (#2 Dustin vs #6 Phillip)
      { week: 17, homeOwner: 'Dylan', homeTeam: 'Globo Gym', homeScore: 174.2, awayOwner: 'Cooper', awayTeam: 'Trenches cooper', awayScore: 159.8 },
      { week: 17, homeOwner: 'Dustin', homeTeam: 'Dusty’s Dingleberries', homeScore: 144.0, awayOwner: 'Phillip', awayTeam: 'Ho Chi Win City', awayScore: 131.5 },
      // Consolation game — excluded
      { week: 17, homeOwner: 'Ryan', homeTeam: 'Donkey Squad', homeScore: 100.0, awayOwner: 'Trace', awayTeam: 'Gl Hf (you’re gay)', awayScore: 99.0 }
    ];

    it('classifies partial Week 15 Wild Card (3 games) without generating premature championship podium', () => {
      const { playoffMatchups, championship } = classifyY2kPlayoffMatchups({
        rawMatchups: week15Raw,
        standings: standings12,
        seasonYear: 2026,
        regularSeasonWeeks: 14,
        playoffTeamCount: 7
      });

      expect(playoffMatchups).toHaveLength(3);
      expect(playoffMatchups.every(m => m.stage === 'Wild Card' && m.isPlayoff)).toBe(true);
      expect(playoffMatchups.map(m => `${m.homeSeed}v${m.awaySeed}`).sort()).toEqual(['2v7', '3v6', '4v5']);
      expect(championship).toBeNull();
    });

    it('classifies full 7-team playoff bracket (7 championship games) and computes podium + scoring champ', () => {
      const { playoffMatchups, championship } = classifyY2kPlayoffMatchups({
        rawMatchups: [...week15Raw, ...week16Raw, ...week17Raw],
        standings: standings12,
        seasonYear: 2026,
        regularSeasonWeeks: 14,
        playoffTeamCount: 7
      });

      expect(playoffMatchups).toHaveLength(7);
      expect(playoffMatchups.filter(m => m.stage === 'Wild Card')).toHaveLength(3);
      expect(playoffMatchups.filter(m => m.stage === 'Semi-Finals')).toHaveLength(2);
      expect(playoffMatchups.filter(m => m.stage === 'Nebuchadnezzar Cup')).toHaveLength(1);
      expect(playoffMatchups.filter(m => m.stage === '3rd Place Game')).toHaveLength(1);

      expect(championship).toEqual({
        seasonYear: 2026,
        firstOwner: 'Dylan',
        firstTeam: 'Globo Gym',
        secondOwner: 'Cooper',
        secondTeam: 'Trenches cooper',
        thirdOwner: 'Dustin',
        thirdTeam: 'Dusty’s Dingleberries',
        scoringChampOwner: 'Dustin',
        scoringChampTeam: 'Dusty’s Dingleberries',
        scoringChampPF: 2180.2
      });
    });
  });

  describe('Pride Guys 2026 12-Team / 6-Team Playoff + 6-Team Consolation Ladder', () => {
    const prideStandings12 = [
      { rank: 1, ownerName: 'Austin Geller', teamName: 'Justin Herbooty', pointsFor: 1750.0 },
      { rank: 2, ownerName: 'Tyler Hicks', teamName: 'South Memphis Football Club', pointsFor: 1710.0 },
      { rank: 3, ownerName: 'Nathan Wells', teamName: 'Defense Contractor #1', pointsFor: 1680.0 },
      { rank: 4, ownerName: 'Brodie Pirtle', teamName: 'BloodSword2000', pointsFor: 1640.0 },
      { rank: 5, ownerName: 'Dylan Soth', teamName: 'Human Eros TDs', pointsFor: 1610.0 },
      { rank: 6, ownerName: 'Trace Bakulich', teamName: 'ProudER', pointsFor: 1590.0 },
      { rank: 7, ownerName: "Aidan O'Sullivan", teamName: "Aidan's Last Dance", pointsFor: 1540.0 },
      { rank: 8, ownerName: 'Brendan Sanders', teamName: 'Stroking my penix', pointsFor: 1510.0 },
      { rank: 9, ownerName: 'Michael Anderson', teamName: 'CTESPN', pointsFor: 1480.0 },
      { rank: 10, ownerName: 'Andrew Wilson', teamName: 'L Central', pointsFor: 1450.0 },
      { rank: 11, ownerName: 'Sean Belcher', teamName: 'Milkshake Baddies', pointsFor: 1420.0 },
      { rank: 12, ownerName: 'Phillip Busick', teamName: 'Joey Chestnuts', pointsFor: 1380.0 }
    ];

    const prideRaw = [
      // Week 15: 2 Wild Card + 3 Consolation Ladder games (+ 1 bye phantom ignored)
      { week: 15, homeOwner: 'Austin Geller', homeTeam: 'Justin Herbooty', homeScore: 130.0, awayOwner: 'TBD', awayTeam: 'TBD', awayScore: 0, playoffTierType: 'WINNERS_BRACKET' },
      { week: 15, homeOwner: 'Nathan Wells', homeTeam: 'Defense Contractor #1', homeScore: 120.5, awayOwner: 'Trace Bakulich', awayTeam: 'ProudER', awayScore: 134.2, playoffTierType: 'WINNERS_BRACKET' },
      { week: 15, homeOwner: 'Brodie Pirtle', homeTeam: 'BloodSword2000', homeScore: 142.0, awayOwner: 'Dylan Soth', awayTeam: 'Human Eros TDs', awayScore: 128.4, playoffTierType: 'WINNERS_BRACKET' },
      { week: 15, homeOwner: "Aidan O'Sullivan", homeTeam: "Aidan's Last Dance", homeScore: 115.0, awayOwner: 'Brendan Sanders', awayTeam: 'Stroking my penix', awayScore: 104.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' },
      { week: 15, homeOwner: 'Michael Anderson', homeTeam: 'CTESPN', homeScore: 109.0, awayOwner: 'Andrew Wilson', awayTeam: 'L Central', awayScore: 98.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' },
      { week: 15, homeOwner: 'Sean Belcher', homeTeam: 'Milkshake Baddies', homeScore: 122.0, awayOwner: 'Phillip Busick', awayTeam: 'Joey Chestnuts', awayScore: 95.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' },

      // Week 16: 2 Semi-Finals + 5th Place + 3 Consolation Ladder games
      { week: 16, homeOwner: 'Austin Geller', homeTeam: 'Justin Herbooty', homeScore: 150.2, awayOwner: 'Brodie Pirtle', awayTeam: 'BloodSword2000', awayScore: 131.0, playoffTierType: 'WINNERS_BRACKET' },
      { week: 16, homeOwner: 'Tyler Hicks', homeTeam: 'South Memphis Football Club', homeScore: 118.4, awayOwner: 'Trace Bakulich', awayTeam: 'ProudER', awayScore: 129.8, playoffTierType: 'WINNERS_BRACKET' },
      { week: 16, homeOwner: 'Nathan Wells', homeTeam: 'Defense Contractor #1', homeScore: 110.0, awayOwner: 'Dylan Soth', awayTeam: 'Human Eros TDs', awayScore: 124.0, playoffTierType: 'WINNERS_CONSOLATION_LADDER' },
      { week: 16, homeOwner: "Aidan O'Sullivan", homeTeam: "Aidan's Last Dance", homeScore: 112.0, awayOwner: 'Michael Anderson', awayTeam: 'CTESPN', awayScore: 105.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' },
      { week: 16, homeOwner: 'Brendan Sanders', homeTeam: 'Stroking my penix', homeScore: 101.0, awayOwner: 'Sean Belcher', awayTeam: 'Milkshake Baddies', awayScore: 119.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' },
      { week: 16, homeOwner: 'Andrew Wilson', homeTeam: 'L Central', homeScore: 99.0, awayOwner: 'Phillip Busick', awayTeam: 'Joey Chestnuts', awayScore: 88.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' },

      // Week 17: Championship Final + 3rd Place + 5th Place + 3 Consolation Ladder Finals
      { week: 17, homeOwner: 'Austin Geller', homeTeam: 'Justin Herbooty', homeScore: 146.8, awayOwner: 'Trace Bakulich', awayTeam: 'ProudER', awayScore: 138.2, playoffTierType: 'WINNERS_BRACKET' },
      { week: 17, homeOwner: 'Tyler Hicks', homeTeam: 'South Memphis Football Club', homeScore: 127.5, awayOwner: 'Brodie Pirtle', awayTeam: 'BloodSword2000', awayScore: 119.0, playoffTierType: 'WINNERS_BRACKET' },
      { week: 17, homeOwner: 'Nathan Wells', homeTeam: 'Defense Contractor #1', homeScore: 105.0, awayOwner: 'Dylan Soth', awayTeam: 'Human Eros TDs', awayScore: 115.0, playoffTierType: 'WINNERS_CONSOLATION_LADDER' },
      { week: 17, homeOwner: "Aidan O'Sullivan", homeTeam: "Aidan's Last Dance", homeScore: 128.0, awayOwner: 'Sean Belcher', awayTeam: 'Milkshake Baddies', awayScore: 114.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' },
      { week: 17, homeOwner: 'Michael Anderson', homeTeam: 'CTESPN', homeScore: 110.0, awayOwner: 'Brendan Sanders', awayTeam: 'Stroking my penix', awayScore: 102.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' },
      { week: 17, homeOwner: 'Andrew Wilson', homeTeam: 'L Central', homeScore: 104.0, awayOwner: 'Phillip Busick', awayTeam: 'Joey Chestnuts', awayScore: 91.0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' }
    ];

    it('classifies 6-team championship bracket and 6-team Consolation Ladder (17 games total)', () => {
      const { playoffMatchups, championship } = classifyPridePlayoffMatchups({
        rawMatchups: prideRaw,
        standings: prideStandings12,
        seasonYear: 2026,
        regularSeasonWeeks: 14,
        playoffTeamCount: 6
      });

      expect(playoffMatchups).toHaveLength(17);
      expect(playoffMatchups.filter(m => m.stage === 'Wild Card')).toHaveLength(2);
      expect(playoffMatchups.filter(m => m.stage === 'Semi-Finals')).toHaveLength(2);
      expect(playoffMatchups.filter(m => m.stage === 'Championship Final')).toHaveLength(1);
      expect(playoffMatchups.filter(m => m.stage === '3rd Place Game')).toHaveLength(1);
      expect(playoffMatchups.filter(m => m.stage === '5th Place Game')).toHaveLength(2);
      expect(playoffMatchups.filter(m => m.stage === 'Consolation Ladder')).toHaveLength(9);

      expect(championship).toEqual({
        seasonYear: 2026,
        firstOwner: 'Austin Geller',
        firstTeam: 'Justin Herbooty',
        secondOwner: 'Trace Bakulich',
        secondTeam: 'ProudER',
        thirdOwner: 'Tyler Hicks',
        thirdTeam: 'South Memphis Football Club',
        scoringChampOwner: 'Austin Geller',
        scoringChampTeam: 'Justin Herbooty',
        scoringChampPF: 1750.0
      });
    });
  });

  describe('selectWeeksToSync playoff week support', () => {
    it('treats completed playoff weeks with 3 games as complete when --skip-completed is enabled', () => {
      const makeMatchups = (week, count) =>
        Array.from({ length: count }, (_, idx) => ({
          seasonYear: 2026,
          week,
          homeTeam: { ownerName: `H${idx}`, actualScore: 130, starters: [{ player: 'P1' }] },
          awayTeam: { ownerName: `A${idx}`, actualScore: 120, starters: [{ player: 'P2' }] }
        }));

      const existing = [
        ...makeMatchups(14, 6),
        ...makeMatchups(15, 3), // 7-team Wild Card has 3 games
        ...makeMatchups(16, 2)  // Semi-Finals has 2 games
      ];

      // Week 14 (6 games) and Week 15 (3 playoff games) skipped; Week 16 (latest) refreshed
      expect(selectWeeksToSync([14, 15, 16], existing, { skipCompleted: true, regularSeasonWeeks: 14 })).toEqual([16]);
    });
  });

  describe('scheduled upcoming playoff matchup support (includeScheduled)', () => {
    const y2kStandings = [
      { rank: 1, ownerName: 'Dylan', teamName: 'Globo Gym', pointsFor: 2150.4 },
      { rank: 2, ownerName: 'Dustin', teamName: 'Dusty’s Dingleberries', pointsFor: 2180.2 },
      { rank: 3, ownerName: 'Boaz', teamName: 'Aaron codger', pointsFor: 1990.0 },
      { rank: 4, ownerName: 'Cooper', teamName: 'Trenches cooper', pointsFor: 1950.5 },
      { rank: 5, ownerName: 'Alex', teamName: 'Darnold Schwarzenegger', pointsFor: 1920.1 },
      { rank: 6, ownerName: 'Phillip', teamName: 'Ho Chi Win City', pointsFor: 1880.0 },
      { rank: 7, ownerName: 'Mike', teamName: 'IRked', pointsFor: 1840.6 }
    ];

    const prideStandings12 = [
      { rank: 1, ownerName: 'Austin Geller', teamName: 'Justin Herbooty', pointsFor: 1750.0 },
      { rank: 2, ownerName: 'Tyler Hicks', teamName: 'South Memphis Football Club', pointsFor: 1710.0 },
      { rank: 3, ownerName: 'Nathan Wells', teamName: 'Defense Contractor #1', pointsFor: 1680.0 },
      { rank: 4, ownerName: 'Brodie Pirtle', teamName: 'BloodSword2000', pointsFor: 1640.0 },
      { rank: 5, ownerName: 'Dylan Soth', teamName: 'Human Eros TDs', pointsFor: 1610.0 },
      { rank: 6, ownerName: 'Trace Bakulich', teamName: 'ProudER', pointsFor: 1590.0 },
      { rank: 7, ownerName: "Aidan O'Sullivan", teamName: "Aidan's Last Dance", pointsFor: 1540.0 },
      { rank: 8, ownerName: 'Brendan Sanders', teamName: 'Stroking my penix', pointsFor: 1510.0 }
    ];

    it('classifies scheduled 0-0 Y2K Week 15 Wild Card games when includeScheduled is true and omits them by default', () => {
      const scheduledY2k = [
        { week: 15, homeOwner: 'Dustin', homeTeam: 'Dusty’s Dingleberries', homeScore: 0, awayOwner: 'Mike', awayTeam: 'IRked', awayScore: 0 },
        { week: 15, homeOwner: 'Boaz', homeTeam: 'Aaron codger', homeScore: 0, awayOwner: 'Phillip', awayTeam: 'Ho Chi Win City', awayScore: 0 },
        { week: 15, homeOwner: 'Cooper', homeTeam: 'Trenches cooper', homeScore: 0, awayOwner: 'Alex', awayTeam: 'Darnold Schwarzenegger', awayScore: 0 }
      ];

      const defaultRun = classifyY2kPlayoffMatchups({
        rawMatchups: scheduledY2k,
        standings: y2kStandings,
        seasonYear: 2026,
        regularSeasonWeeks: 14,
        playoffTeamCount: 7
      });
      expect(defaultRun.playoffMatchups).toHaveLength(0);
      expect(defaultRun.championship).toBeNull();

      const scheduledRun = classifyY2kPlayoffMatchups({
        rawMatchups: scheduledY2k,
        standings: y2kStandings,
        seasonYear: 2026,
        regularSeasonWeeks: 14,
        playoffTeamCount: 7,
        includeScheduled: true
      });
      expect(scheduledRun.playoffMatchups).toHaveLength(3);
      expect(scheduledRun.playoffMatchups.every(m => m.stage === 'Wild Card' && m.winner === 'TBD')).toBe(true);
      expect(scheduledRun.championship).toBeNull();
    });

    it('classifies scheduled 0-0 Pride Guys Week 15 Wild Card & Consolation Ladder games when includeScheduled is true', () => {
      const scheduledPride = [
        { week: 15, homeOwner: 'Austin Geller', homeTeam: 'Justin Herbooty', homeScore: 0, awayOwner: 'TBD', awayTeam: 'TBD', awayScore: 0, playoffTierType: 'WINNERS_BRACKET' },
        { week: 15, homeOwner: 'Brodie Pirtle', homeTeam: 'BloodSword2000', homeScore: 0, awayOwner: 'Dylan Soth', awayTeam: 'Human Eros TDs', awayScore: 0, playoffTierType: 'WINNERS_BRACKET' },
        { week: 15, homeOwner: 'Nathan Wells', homeTeam: 'Defense Contractor #1', homeScore: 0, awayOwner: 'Trace Bakulich', awayTeam: 'ProudER', awayScore: 0, playoffTierType: 'WINNERS_BRACKET' },
        { week: 15, homeOwner: "Aidan O'Sullivan", homeTeam: "Aidan's Last Dance", homeScore: 0, awayOwner: 'Brendan Sanders', awayTeam: 'Stroking my penix', awayScore: 0, playoffTierType: 'LOSERS_CONSOLATION_LADDER' }
      ];

      const defaultRun = classifyPridePlayoffMatchups({
        rawMatchups: scheduledPride,
        standings: prideStandings12,
        seasonYear: 2026,
        regularSeasonWeeks: 14,
        playoffTeamCount: 6
      });
      expect(defaultRun.playoffMatchups).toHaveLength(0);

      const scheduledRun = classifyPridePlayoffMatchups({
        rawMatchups: scheduledPride,
        standings: prideStandings12,
        seasonYear: 2026,
        regularSeasonWeeks: 14,
        playoffTeamCount: 6,
        includeScheduled: true
      });
      expect(scheduledRun.playoffMatchups).toHaveLength(3);
      expect(scheduledRun.playoffMatchups.filter(m => m.stage === 'Wild Card')).toHaveLength(2);
      expect(scheduledRun.playoffMatchups.filter(m => m.stage === 'Consolation Ladder')).toHaveLength(1);
      expect(scheduledRun.playoffMatchups.every(m => m.winner === 'TBD')).toBe(true);
      expect(scheduledRun.championship).toBeNull();
    });
  });
});
