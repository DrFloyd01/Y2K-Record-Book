import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { CRT_THEME, PRIDE_THEME, FTLM_THEME, resolveThemeMode, pickTheme } from '../src/theme/theme.js';

describe('Shared CSS Tokens, Theme Helpers, & Entry HTML Contract', () => {
  it('resolveThemeMode and pickTheme select crt, pride, or ftlm deterministically', () => {
    expect(resolveThemeMode(CRT_THEME)).toBe('crt');
    expect(resolveThemeMode({ name: 'CRT' })).toBe('crt');
    expect(resolveThemeMode(undefined)).toBe('crt');
    expect(resolveThemeMode(PRIDE_THEME)).toBe('pride');
    expect(resolveThemeMode({ name: 'PRIDE' })).toBe('pride');
    expect(resolveThemeMode(FTLM_THEME)).toBe('ftlm');
    expect(resolveThemeMode({ name: 'ftlm' })).toBe('ftlm');

    expect(pickTheme(CRT_THEME, { crt: 'A', pride: 'B', ftlm: 'C' })).toBe('A');
    expect(pickTheme(PRIDE_THEME, { crt: 'A', pride: 'B', ftlm: 'C' })).toBe('B');
    expect(pickTheme(FTLM_THEME, { crt: 'A', pride: 'B', ftlm: 'C' })).toBe('C');
    expect(pickTheme(PRIDE_THEME, { crt: 'fallback' })).toBe('fallback');
  });

  it('defines Chart.js palette tokens on CRT_THEME, PRIDE_THEME, and FTLM_THEME', () => {
    for (const theme of [CRT_THEME, PRIDE_THEME, FTLM_THEME]) {
      expect(theme.charts).toBeDefined();
      expect(theme.charts.textColor).toBeTruthy();
      expect(theme.charts.mutedColor).toBeTruthy();
      expect(theme.charts.gridColor).toBeTruthy();
      expect(theme.charts.positiveBar).toBeTruthy();
      expect(theme.charts.negativeBar).toBeTruthy();
      expect(theme.charts.scatterBg).toBeTruthy();
      expect(theme.charts.scatterBorder).toBeTruthy();
      expect(typeof theme.charts.barRadius).toBe('number');
      expect(theme.charts.font).toBeTruthy();
    }
    expect(CRT_THEME.charts.textColor).toBe('#00ff66');
    expect(PRIDE_THEME.charts.textColor).toBe('#831843');
    expect(FTLM_THEME.charts.textColor).toBe('#191d19');
  });

  it('defines crt, pride, and ftlm tokens in src/styles/tokens.css imported by all three stylesheets', () => {
    const tokensCss = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
    const crtCss = readFileSync(resolve(process.cwd(), 'src/styles/crt.css'), 'utf8');
    const prideCss = readFileSync(resolve(process.cwd(), 'src/styles/pride.css'), 'utf8');
    const ftlmCss = readFileSync(resolve(process.cwd(), 'src/styles/ftlm.css'), 'utf8');

    expect(tokensCss).toContain('[data-theme="crt"]');
    expect(tokensCss).toContain('[data-theme="pride"]');
    expect(tokensCss).toContain('[data-theme="ftlm"]');
    for (const token of ['--bg-page', '--bg-surface', '--bg-header', '--ink-primary', '--ink-accent', '--border-strong', '--shadow-tooltip']) {
      expect(tokensCss).toContain(token);
    }

    expect(tokensCss).not.toContain('@tailwind');
    expect(crtCss).toContain("@import './tokens.css';");
    expect(crtCss).toContain('@tailwind base;');
    expect(prideCss).toContain("@import './tokens.css';");
    expect(prideCss).toContain('@tailwind base;');
    expect(ftlmCss).toContain("@import './tokens.css';");
    expect(ftlmCss).toContain('@tailwind base;');
  });

  it('sets matching data-theme attributes and meta descriptions in index.html, pride_guys.html, and ftlm.html', () => {
    const indexHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    const prideHtml = readFileSync(resolve(process.cwd(), 'pride_guys.html'), 'utf8');
    const ftlmHtml = readFileSync(resolve(process.cwd(), 'ftlm.html'), 'utf8');

    expect(indexHtml).toContain('data-theme="crt"');
    expect(indexHtml).toContain('<meta name="description"');
    expect(prideHtml).toContain('data-theme="pride"');
    expect(prideHtml).toContain('<meta name="description"');
    expect(ftlmHtml).toContain('data-theme="ftlm"');
    expect(ftlmHtml).toContain('<meta name="description"');
  });

  it('defines the responsive 3-way league switcher contract across all three HTML entrypoints', () => {
    const tokensCss = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');
    expect(tokensCss).toContain('.league-switcher-track');
    expect(tokensCss).toContain('grid-template-columns: repeat(3, minmax(0, 1fr))');

    const pages = [
      { file: 'index.html', activeId: 'league-switch-y2k' },
      { file: 'pride_guys.html', activeId: 'league-switch-pride' },
      { file: 'ftlm.html', activeId: 'league-switch-ftlm' }
    ];

    for (const { file, activeId } of pages) {
      const html = readFileSync(resolve(process.cwd(), file), 'utf8');
      const doc = new DOMParser().parseFromString(html, 'text/html');
      expect(doc.getElementById('league-switcher')).not.toBeNull();
      expect(doc.getElementById('league-switch-y2k')?.getAttribute('href')).toBe('index.html');
      expect(doc.getElementById('league-switch-pride')?.getAttribute('href')).toBe('pride_guys.html');
      expect(doc.getElementById('league-switch-ftlm')?.getAttribute('href')).toBe('ftlm.html');

      const activeLinks = [...doc.querySelectorAll('#league-switcher [aria-current="page"]')];
      expect(activeLinks.map(el => el.id)).toEqual([activeId]);
    }
  });

  it('removes invalid chained opacity Tailwind utility hover:bg-pink-50/90/20 from src/core/leagueApp.js', () => {
    const leagueAppJs = readFileSync(resolve(process.cwd(), 'src/core/leagueApp.js'), 'utf8');
    expect(leagueAppJs).not.toContain('hover:bg-pink-50/90/20');
  });
});
