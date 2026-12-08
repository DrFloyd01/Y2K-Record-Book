import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { fetchCurrentWeek, fetchWithRetry } from '../scripts/sync_yahoo_direct.js';
import { selectWeeksToSync } from '../scripts/sync_yahoo_lineups.js';

describe('Weekly Sync Hardening Suite', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  describe('fetchCurrentWeek fail-fast behavior', () => {
    it('extracts current week from Yahoo flyout-title markup', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => `<span class="flyout-title">Week 14</span>`
      });
      await expect(fetchCurrentWeek('501321')).resolves.toBe(14);
    });

    it('throws instead of falling back to Week 1 when Yahoo markup lacks week indicator', async () => {
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => `<html><body>Season Complete Banner</body></html>`
      });
      await expect(fetchCurrentWeek('501321')).rejects.toThrow(/Refusing to fall back to Week 1/);
    });

    it('retries transient 5xx failures and succeeds when Yahoo recovers', async () => {
      const mockFetch = vi.fn()
        .mockResolvedValueOnce({ ok: false, status: 503, statusText: 'Service Unavailable' })
        .mockResolvedValueOnce({ ok: true, status: 200, statusText: 'OK', text: async () => 'ok' });
      globalThis.fetch = mockFetch;

      const res = await fetchWithRetry('https://example.com/test', {}, 3, 1);
      expect(res.ok).toBe(true);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('selectWeeksToSync --skip-completed behavior', () => {
    const makeWeekMatchups = (week, count = 6, score = 120) =>
      Array.from({ length: count }, (_, idx) => ({
        seasonYear: 2026,
        week,
        homeTeam: { ownerName: `H${idx}`, actualScore: score, starters: [{ player: 'P1' }] },
        awayTeam: { ownerName: `A${idx}`, actualScore: score - 5, starters: [{ player: 'P2' }] }
      }));

    it('returns all completed weeks when skipCompleted is false', () => {
      const existing = [...makeWeekMatchups(1), ...makeWeekMatchups(2), ...makeWeekMatchups(3)];
      expect(selectWeeksToSync([1, 2, 3], existing, { skipCompleted: false })).toEqual([1, 2, 3]);
    });

    it('skips fully ingested earlier weeks while refreshing incomplete weeks and the latest week', () => {
      const existing = [
        ...makeWeekMatchups(1, 6),
        ...makeWeekMatchups(2, 4), // incomplete (only 4/6 matchups)
        ...makeWeekMatchups(3, 6),
        ...makeWeekMatchups(4, 6)
      ];
      // Week 1 & 3 skipped; Week 2 refreshed (incomplete); Week 4 & 5 included (Week 5 missing & latest)
      expect(selectWeeksToSync([1, 2, 3, 4, 5], existing, { skipCompleted: true })).toEqual([2, 5]);
      // When all 4 weeks exist, still refreshes latest completed week (Week 4) for stat corrections
      expect(selectWeeksToSync([1, 3, 4], existing, { skipCompleted: true })).toEqual([4]);
    });
  });

  describe('weekly_sync.yml workflow invariants', () => {
    const workflow = readFileSync(resolve(process.cwd(), '.github/workflows/weekly_sync.yml'), 'utf8');

    it('uses an off-minute Tuesday cron schedule to avoid top-of-the-hour congestion', () => {
      const cronMatch = workflow.match(/cron:\s*['"](\d+)\s+\d+\s+\*\s+\*\s+2['"]/);
      expect(cronMatch).not.toBeNull();
      expect(Number(cronMatch[1])).toBeGreaterThan(0);
    });

    it('uses --skip-completed for Yahoo lineups and rebases before pushing', () => {
      expect(workflow).toContain('node scripts/sync_yahoo_lineups.js 2026 --skip-completed');
      expect(workflow).toContain('git pull --rebase --autostash origin main');
    });
  });
});
