#!/usr/bin/env node

/**
 * For the Love of Money (FTLM) Commissioner Email Archive Ingestion Engine
 *
 * Parses Paul's authentic weekly emails from .zip, .eml, .mbox, or directory inputs
 * into a verbatim, PII-scrubbed, searchable broadsheet archive (`public/data/ftlmArchive.json`)
 * and links weekly previews/recaps/alternate-universe clippings into `public/data/ftlmData.json`.
 *
 * Design principles:
 * - Archive-first, structure-second: every valid email is preserved verbatim (ZERO AI rewriting).
 * - Idempotent deduplication by deterministic SHA-256 content hash so incremental uploads merge cleanly.
 * - Strict PII & boilerplate scrubbing: strips AVG/antivirus footers, quoted reply chains,
 *   routing headers, email addresses, phone numbers, and Venmo/CashApp/Zelle handles.
 *
 * Usage:
 *   node scripts/ingest_ftlm_emails.js [path1.zip path2.eml ...]
 *   (Defaults to scanning resources/ftlm_emails/ when no arguments are passed.)
 */

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'fs';
import { resolve, extname, basename } from 'path';
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { normalizeText } from './ingest_ftlm_harvest.js';

// Built-in FTLM mid-season / historical team-name -> canonical owner aliases
// Augmented dynamically at runtime from public/data/ftlmData.json
export const BASE_FTLM_TEAM_ALIASES = {
  'average joes': 'Dylan',
  'penguin blackbelt': 'Paul',
  'pork chop express': 'John',
  'cult 45': 'John',
  'da bearsss': 'Micah',
  "crusin' for a brusin": 'Taylor',
  'crusin’ for a brusin': 'Taylor',
  'tds and beer': 'Tony',
  'tds and beers': 'Tony',
  "tony's terrific team": 'Tony',
  'tony’s terrific team': 'Tony',
  'mourning chubb': 'Tony',
  'corn hole': 'Justin',
  'warren&warren law office': 'Justin',
  'warren & warren law office': 'Justin',
  'eatsleepdraftrepeat': 'Heather',
  'the lone female': 'Heather',
  'touch of the downs': 'Joel',
  'my njigba!!!': 'Joel',
  'still shitty but not last': 'Joel',
  'boner garage': 'Joel',
  "josh allen's hot wife": 'Alex',
  'josh allen’s hot wife': 'Alex',
  "dave grohl's bastard child": 'Alex',
  'dave grohl’s bastard child': 'Alex',
  'joe exotic the tiger king': 'Alex',
  'cooking with russ': 'Alex',
  'yeah man but its a dry heat!': 'Brock',
  "yeah man but it's a dry heat!": 'Brock',
  'yeah man but it’s a dry heat!': 'Brock',
  'still shitty and last': 'Brock',
  'stiff one': 'Brock',
  'sam i am seeing ghosts': 'Pat',
  'sam i am seeing ghosts 👻': 'Pat',
  'sam i am not old man rivers': 'Pat',
  '💙 sam i am not old man rivers': 'Pat',
  'sam i am hot lanta': 'Pat',
  'baker payfeild win in rome': 'Pat',
  'baker payfield win in rome': 'Pat',
  "myhomies worthy's original": 'Pat',
  'myhomies worthy’s original 😋': 'Pat',
  'championship? lockett up': 'Pat',
  'me-najee-trois': 'Pat',
  'saquon hurts so good': 'Pat',
  'edwards-helairehands': 'Pat',
  'action jaxen': 'John',
  'real dawgs': 'Shadd',
  "all 'bout the bosa !": 'Doug',
  'all ‘bout the bosa !': 'Doug',
  'forever the stink': 'John',
  'minshews jockstrap': 'Alex',
  'discount d-jack!': 'Pat',
  'laces out dan!': 'Brock',
  'leeroy jenkins!!!!': 'Brock',
  'yo adrian!': 'Pat',
  'golden grahams': 'Pat',
  'show me the tds !!!': 'Doug',
  'manning attack': 'Doug',
  'ghost monkeys': 'Joel',
  'the broken bell': 'Jon G'
};

function stripEmojisAndQuotes(str = '') {
  return normalizeText(str)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildTeamAliasMap(ftlmData = null) {
  const map = new Map();
  const addAlias = (team, owner) => {
    if (!team || !owner) return;
    const exact = normalizeText(team).toLowerCase();
    const clean = stripEmojisAndQuotes(team).toLowerCase();
    if (exact) map.set(exact, { owner, canonicalTeam: normalizeText(team) });
    if (clean) map.set(clean, { owner, canonicalTeam: normalizeText(team) });
  };

  Object.entries(BASE_FTLM_TEAM_ALIASES).forEach(([team, owner]) => addAlias(team, owner));

  if (ftlmData) {
    (ftlmData.teams || []).forEach(t => addAlias(t.teamName, t.ownerName));
    Object.values(ftlmData.seasonData || {}).forEach(s => {
      (s.standings || []).forEach(st => addAlias(st.teamName, st.ownerName));
    });
  }

  return map;
}

export function resolveTeamOwner(teamName, aliasMap) {
  if (!teamName) return null;
  const exact = normalizeText(teamName).toLowerCase();
  const clean = stripEmojisAndQuotes(teamName).toLowerCase();
  if (aliasMap.has(exact)) return aliasMap.get(exact).owner;
  if (aliasMap.has(clean)) return aliasMap.get(clean).owner;
  // Substring / punctuation-tolerant fallback for exact team names with trailing punctuation
  const stripped = clean.replace(/[!?.]+$/, '').trim();
  if (aliasMap.has(stripped)) return aliasMap.get(stripped).owner;
  return null;
}

// ============================================================================
// Pure-Node RFC-5322 / MIME / MBOX Email Decoder (Zero External Dependencies)
// ============================================================================

function decodeCharset(buf, charset = 'utf-8') {
  const cs = (charset || 'utf-8').toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (cs === 'iso-8859-1' || cs === 'latin1' || cs === 'windows-1252' || cs === 'cp1252') {
    return buf.toString('latin1');
  }
  return buf.toString('utf8');
}

export function decodeQuotedPrintable(input, charset = 'utf-8') {
  const unfolded = String(input || '').replace(/=\r?\n/g, '');
  const bytes = [];
  for (let i = 0; i < unfolded.length; i++) {
    if (unfolded[i] === '=' && i + 2 < unfolded.length && /^[0-9A-Fa-f]{2}$/.test(unfolded.slice(i + 1, i + 3))) {
      bytes.push(parseInt(unfolded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      const code = unfolded.charCodeAt(i);
      if (code < 128) {
        bytes.push(code);
      } else {
        const encoded = Buffer.from(unfolded[i], 'utf8');
        for (const b of encoded) bytes.push(b);
      }
    }
  }
  return decodeCharset(Buffer.from(bytes), charset);
}

export function decodeRfc2047(headerVal = '') {
  return String(headerVal || '').replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (_, charset, enc, text) => {
    try {
      if (enc.toUpperCase() === 'B') {
        return decodeCharset(Buffer.from(text, 'base64'), charset);
      }
      return decodeQuotedPrintable(text.replace(/_/g, ' '), charset);
    } catch {
      return text;
    }
  });
}

function splitHeadersAndBody(rawStr) {
  const match = rawStr.match(/\r?\n\r?\n/);
  if (!match) return { headerBlock: rawStr, bodyBlock: '' };
  return {
    headerBlock: rawStr.slice(0, match.index),
    bodyBlock: rawStr.slice(match.index + match[0].length)
  };
}

function parseHeaders(headerBlock) {
  const headers = {};
  const lines = headerBlock.split(/\r?\n/);
  let currentKey = null;
  for (const line of lines) {
    if (/^[ \t]+/.test(line) && currentKey) {
      headers[currentKey] += ' ' + line.trim();
    } else {
      const idx = line.indexOf(':');
      if (idx > 0) {
        currentKey = line.slice(0, idx).trim().toLowerCase();
        const val = line.slice(idx + 1).trim();
        headers[currentKey] = headers[currentKey] ? `${headers[currentKey]}, ${val}` : val;
      }
    }
  }
  return headers;
}

function getParam(headerVal = '', paramName) {
  const re = new RegExp(`${paramName}\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^;\\s]+))`, 'i');
  const m = String(headerVal || '').match(re);
  return m ? (m[1] || m[2] || m[3] || '').trim() : null;
}

function decodeBodyTransfer(bodyBlock, transferEncoding = '', charset = 'utf-8') {
  const enc = (transferEncoding || '').trim().toLowerCase();
  if (enc === 'quoted-printable') {
    return decodeQuotedPrintable(bodyBlock, charset);
  }
  if (enc === 'base64') {
    const cleanB64 = bodyBlock.replace(/\s+/g, '');
    return decodeCharset(Buffer.from(cleanB64, 'base64'), charset);
  }
  return decodeCharset(Buffer.from(bodyBlock, 'latin1'), charset);
}

function extractMimeParts(rawStr, out = { plain: [], html: [], inlineImages: [] }) {
  const { headerBlock, bodyBlock } = splitHeadersAndBody(rawStr);
  const headers = parseHeaders(headerBlock);
  const ct = headers['content-type'] || 'text/plain; charset=utf-8';
  const cte = headers['content-transfer-encoding'] || '';
  const mimeType = ct.split(';')[0].trim().toLowerCase();
  const charset = getParam(ct, 'charset') || 'utf-8';
  const boundary = getParam(ct, 'boundary');

  if (mimeType.startsWith('multipart/') && boundary) {
    const delim = `--${boundary}`;
    const segments = bodyBlock.split(delim);
    for (let i = 1; i < segments.length; i++) {
      let seg = segments[i];
      if (seg.startsWith('--')) break; // closing boundary
      seg = seg.replace(/^\r?\n/, '').replace(/\r?\n$/, '');
      if (seg.trim()) {
        extractMimeParts(seg, out);
      }
    }
    return { headers, parts: out };
  }

  if (mimeType === 'text/plain') {
    out.plain.push(decodeBodyTransfer(bodyBlock, cte, charset));
  } else if (mimeType === 'text/html') {
    out.html.push(decodeBodyTransfer(bodyBlock, cte, charset));
  } else if (mimeType.startsWith('image/')) {
    const cid = (headers['content-id'] || '').replace(/^<|>$/g, '');
    const disp = headers['content-disposition'] || '';
    const filename = getParam(disp, 'filename') || getParam(ct, 'name') || 'image';
    if (!/avg|avast|norton|icon-envelope-tick/i.test(`${cid} ${filename}`)) {
      out.inlineImages.push({ mimeType, filename, cid });
    }
  }

  return { headers, parts: out };
}

function htmlToPlainText(html = '') {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    // Strip antivirus signature tables
    .replace(/<table[^>]*>[\s\S]*?(?:avg\.com|avcdn\.net|avast\.com|virus-free)[\s\S]*?<\/table>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:div|p|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function parseRawEml(rawBufferOrString, sourceFilename = '') {
  const rawStr = Buffer.isBuffer(rawBufferOrString)
    ? rawBufferOrString.toString('latin1')
    : String(rawBufferOrString || '');
  const { headers, parts } = extractMimeParts(rawStr);

  const subject = normalizeText(decodeRfc2047(headers['subject'] || basename(sourceFilename, extname(sourceFilename))));
  const dateRaw = headers['date'] || '';
  const parsedDate = dateRaw ? new Date(dateRaw) : null;
  const dateIso = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : null;
  const messageId = (headers['message-id'] || '').trim() || null;

  const rawText = parts.plain.length > 0
    ? parts.plain.join('\n\n')
    : (parts.html.length > 0 ? htmlToPlainText(parts.html.join('\n\n')) : '');

  // Check for real non-antivirus external images in HTML
  const externalImages = [];
  if (parts.html.length > 0) {
    const htmlJoined = parts.html.join('\n');
    for (const m of htmlJoined.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) {
      const src = m[1];
      if (/^https?:\/\//i.test(src) && !/avcdn\.net|avg\.com|avast\.com|norton|mcafee|pixel|track/i.test(src)) {
        externalImages.push(src);
      }
    }
  }

  return {
    sourceFilename,
    subject,
    dateRaw,
    dateIso,
    messageId,
    rawText,
    hasInlineImages: parts.inlineImages.length > 0 || externalImages.length > 0
  };
}

// ============================================================================
// Boilerplate & PII Scrubbing (100% Verbatim Editorial Preservation)
// ============================================================================

export function cleanEmailBody(rawText = '') {
  let text = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\u200b/g, '');

  // 1. Cut off quoted reply chains (Original Message / On ... wrote:)
  const replyCutoff = text.search(/\n(?:-----Original Message-----|________________________________|On [^\n]{8,120}wrote:\s*\n)/i);
  if (replyCutoff > 80) {
    text = text.slice(0, replyCutoff);
  }

  // 2. Remove line-level antivirus footers, quoted '>' lines, and routing headers
  const cleanedLines = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    const trimmed = line.trim();

    // Strip AVG / Avast / Norton / Outlook mobile boilerplate
    if (
      /virus-free/i.test(trimmed) ||
      /avcdn\.net|avg\.com\/email-signature|avast\.com\/sig-email/i.test(trimmed) ||
      /^sent from my (?:iphone|ipad|android|galaxy|mobile)/i.test(trimmed) ||
      /^get outlook for (?:ios|android)/i.test(trimmed)
    ) {
      continue;
    }

    // Strip leading routing header lines if forwarded
    if (cleanedLines.length < 6 && /^(?:from|to|cc|bcc|sent|date|subject):\s+/i.test(trimmed)) {
      continue;
    }

    // Strip quoted reply lines
    if (/^>+\s?/.test(trimmed)) {
      continue;
    }

    // Scrub PII (email addresses, phone numbers, Venmo/CashApp/Zelle handles)
    line = line
      .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[redacted-email]')
      .replace(/(?:\(\d{3}\)|\b\d{3})[\s.-]+\d{3}[\s.-]+\d{4}\b/g, '[redacted-phone]')
      .replace(/\b(venmo|cash\s*app|zelle)\s*[:\-]?\s*[@$]?[A-Za-z0-9._-]{3,}/gi, '$1 [redacted]');

    // Clean stray inline avg link artifacts if embedded mid-line
    line = line
      .replace(/\[https?:\/\/s-install\.avcdn\.net[^\]]*\]/gi, '')
      .replace(/<https?:\/\/www\.avg\.com[^>]*>/gi, '')
      .replace(/[ \t]+$/g, '');

    cleanedLines.push(line);
  }

  // Collapse runs of 3+ blank lines down to at most 2 (keeping paragraph / matchup block rhythm)
  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ============================================================================
// Multi-Signal Classifier & Structured Extractors
// ============================================================================

export function parseAlternateUniverseStandings(body, aliasMap) {
  const standings = [];
  for (const line of String(body || '').split('\n')) {
    const m = line.trim().match(/^(\d{1,2})\.\s+(.+?)\s+(\d+)-(\d+)(?:-(\d+))?\s*$/);
    if (m) {
      const rank = parseInt(m[1], 10);
      const team = normalizeText(m[2]);
      const wins = parseInt(m[3], 10);
      const losses = parseInt(m[4], 10);
      const ties = m[5] ? parseInt(m[5], 10) : 0;
      const record = ties > 0 ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`;
      standings.push({
        rank,
        team,
        owner: resolveTeamOwner(team, aliasMap),
        record,
        wins,
        losses,
        ties
      });
    }
  }
  return standings;
}

export function parseMatchupPreviewBlocks(body, aliasMap) {
  const lines = String(body || '').split('\n');
  const blocks = [];

  const isMetadataLine = (l = '') =>
    /^(?:regular\s+season(?:\s+winning\s+streak\s+vs\s+opponent)?|winning\s+streak\s+vs\s+opponent|playoffs?|post\s*season\s+winning\s+streak\s+vs\s+opponent)\s*:/i.test(l.trim());

  const isHeaderCandidate = (idx) => {
    const line = (lines[idx] || '').trim();
    if (!line || line.length > 100) return false;
    if (isMetadataLine(line) || line.includes(':') || /\.\s*$/.test(line)) return false;
    if (!/\s+vs\.?\s+/i.test(line)) return false;
    // Must be immediately followed on the very next non-empty line by a stat metadata line
    // (Prevents false matches on prose like "David vs Goliath")
    for (let j = idx + 1; j < lines.length; j++) {
      const next = lines[j].trim();
      if (!next) continue;
      return isMetadataLine(next);
    }
    return false;
  };

  const headerIndices = [];
  for (let i = 0; i < lines.length; i++) {
    if (isHeaderCandidate(i)) headerIndices.push(i);
  }

  for (let hi = 0; hi < headerIndices.length; hi++) {
    const start = headerIndices[hi];
    const end = hi + 1 < headerIndices.length ? headerIndices[hi + 1] : lines.length;
    const headerLine = lines[start].trim();
    const parts = headerLine.split(/\s+vs\.?\s+/i);
    if (parts.length < 2) continue;

    const homeTeam = normalizeText(parts[0]);
    const awayTeam = normalizeText(parts.slice(1).join(' vs '));
    const homeOwner = resolveTeamOwner(homeTeam, aliasMap) || homeTeam;
    const awayOwner = resolveTeamOwner(awayTeam, aliasMap) || awayTeam;

    let h2h = '';
    let streak = '';
    let playoffs = '';
    let postseasonStreak = '';
    const writeupLines = [];

    for (let j = start + 1; j < end; j++) {
      const t = lines[j].trim();
      if (!t) continue;

      const regM = t.match(/^regular\s+season\s*:\s*(.+)$/i);
      const streakM = t.match(/^(?:regular\s+season\s+)?winning\s+streak\s+vs\s+opponent\s*:\s*(.+)$/i);
      const poM = t.match(/^playoffs?\s*:\s*(.+)$/i);
      const poStreakM = t.match(/^post\s*season\s+winning\s+streak\s+vs\s+opponent\s*:\s*(.+)$/i);

      if (regM && writeupLines.length === 0) {
        h2h = normalizeText(regM[1]).replace(/\s+to\s+/i, '-');
      } else if (streakM && writeupLines.length === 0) {
        streak = normalizeText(streakM[1]);
      } else if (poM && writeupLines.length === 0) {
        playoffs = normalizeText(poM[1]).replace(/^(\d+)\s+to\s+(\d+)/i, '$1-$2');
      } else if (poStreakM && writeupLines.length === 0) {
        postseasonStreak = normalizeText(poStreakM[1]);
      } else {
        writeupLines.push(t);
      }
    }

    const writeup = writeupLines.join('\n').trim();
    const isGameOfTheWeek = /^game\s+of\s+the\s+week\s*:/i.test(writeup) || /\bgame\s+of\s+the\s+week\b/i.test(writeup.slice(0, 40));

    blocks.push({
      homeTeam,
      awayTeam,
      homeOwner,
      awayOwner,
      h2h,
      streak,
      playoffs,
      postseasonStreak,
      isGameOfTheWeek,
      writeup,
      previewWriteup: writeup
    });
  }

  return blocks;
}

export function extractPreviewIntroText(body = '') {
  const lines = String(body || '').split('\n');
  const intro = [];
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) {
      if (intro.length > 0) intro.push('');
      continue;
    }
    if (/\s+vs\.?\s+/i.test(t) && t.length <= 105 && !/:/.test(t) && !/\.$/.test(t)) {
      break;
    }
    intro.push(t);
  }
  return intro.join('\n').trim();
}

export function extractAlternateUniverseOutroText(body = '') {
  const lines = String(body || '').split('\n');
  let lastRankedIdx = -1;
  lines.forEach((line, idx) => {
    if (/^\s*\d{1,2}\s*[.)]\s*.+\s+\d+\s*-\s*\d+/.test(line)) {
      lastRankedIdx = idx;
    }
  });
  if (lastRankedIdx < 0 || lastRankedIdx >= lines.length - 1) return '';
  return lines
    .slice(lastRankedIdx + 1)
    .map(l => l.trim())
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

export function classifyFtlmEmail({ subject, body, dateIso, sourceFilename = '' }, aliasMap) {
  const subj = normalizeText(subject || '');
  const subjLower = subj.toLowerCase();
  const bodyLower = String(body || '').toLowerCase();

  // 1. Season year (Jan–Apr emails belong to prior NFL season)
  let season = null;
  if (dateIso) {
    const dt = new Date(dateIso);
    const yr = dt.getUTCFullYear();
    const mo = dt.getUTCMonth() + 1; // 1..12
    season = mo <= 4 ? yr - 1 : yr;
  }
  if (!season) {
    const yrMatch = `${subj} ${sourceFilename}`.match(/\b(20\d{2})\b/);
    if (yrMatch) season = parseInt(yrMatch[1], 10);
  }

  // 2. Category
  const parsedMatchups = parseMatchupPreviewBlocks(body, aliasMap);
  const parsedAltStandings = parseAlternateUniverseStandings(body, aliasMap);

  const isAllTimeLedger =
    /all[\s-]*time\s+(?:standings|head\s+to\s+head|h2h|records)|standings\s+bingo/i.test(subjLower);
  const isSeasonStats =
    /stats\s+and\s+tidbits|building\s+the\s+championship\s+team|money\s+counts|draft\s+order/i.test(subjLower);

  let category = 'commissioner_note';
  if (isAllTimeLedger) {
    category = 'all_time_ledger';
  } else if (isSeasonStats) {
    category = 'season_stats';
  } else if (/alternate\s+universe/i.test(subjLower) || /top\s+\d+\s+highest\s+scoring\s+teams\s+won\s+every\s+week/i.test(bodyLower)) {
    category = 'alternate_universe';
  } else if (/match\s*-?\s*ups?|preview|lines|slate/i.test(subjLower) || parsedMatchups.length >= 2) {
    category = 'matchup_preview';
  } else if (/recap|review|wrap|results|summary/i.test(subjLower)) {
    category = 'recap';
  } else if (/draft|keeper|auction/i.test(subjLower)) {
    category = 'draft';
  } else if (/playoff|quarterfinal|semifinal|championship|finals|super\s*bowl/i.test(subjLower)) {
    category = 'playoffs';
  }

  // 3. Week number & playoff round (skip week inference for all-time & end-of-season wrapups)
  let week = null;
  let playoffRound = null;
  if (!isAllTimeLedger && !isSeasonStats) {
    const wkMatch = subj.match(/\b(?:week|wk|w)\s*#?\s*(\d{1,2})\b/i);
    if (wkMatch) {
      week = parseInt(wkMatch[1], 10);
    } else if (category === 'alternate_universe' && parsedAltStandings.length > 0) {
      const top = parsedAltStandings[0];
      const totalGames = top.wins + top.losses + top.ties;
      if (totalGames >= 1 && totalGames <= 18) {
        week = totalGames;
      }
    } else if (/quarterfinal|wild\s*card/i.test(subjLower)) {
      playoffRound = 'Quarterfinals';
      week = season && season < 2021 ? 14 : 15;
    } else if (/semifinal/i.test(subjLower)) {
      playoffRound = 'Semifinals';
      week = season && season < 2021 ? 15 : 16;
    } else if (/championship|finals/i.test(subjLower)) {
      playoffRound = 'Championship';
      week = season && season < 2021 ? 16 : 17;
    }
  }

  const isPlayoff = Boolean(
    !isAllTimeLedger &&
    !isSeasonStats &&
    (playoffRound ||
      /playoff|quarterfinal|semifinal|championship|finals/i.test(subjLower) ||
      (week !== null && season !== null && week > (season >= 2021 ? 14 : 13)))
  );

  // Clean display title
  const categoryLabel = {
    matchup_preview: 'Matchup Previews',
    recap: 'Weekly Recap',
    alternate_universe: 'Alternate Universe Standings',
    playoffs: 'Playoff Dispatch',
    season_stats: 'Season Stats & Awards',
    all_time_ledger: 'All-Time Ledger',
    draft: 'Draft Dispatch',
    commissioner_note: "Commissioner's Note"
  }[category] || "Commissioner's Dispatch";

  let displayTitle;
  if (playoffRound) {
    const suffix = category === 'matchup_preview'
      ? 'Matchup Previews'
      : (category === 'recap' ? 'Recap' : 'Dispatch');
    displayTitle = `${playoffRound} (Wk ${week}) — ${suffix}`;
  } else if (week !== null) {
    displayTitle = `Week ${week} — ${categoryLabel}`;
  } else {
    displayTitle = subj || categoryLabel;
  }

  return {
    season,
    week,
    category,
    isPlayoff,
    playoffRound,
    displayTitle,
    introText: category === 'matchup_preview' ? extractPreviewIntroText(body) : '',
    outroText: category === 'alternate_universe' ? extractAlternateUniverseOutroText(body) : '',
    matchups: category === 'matchup_preview' ? parsedMatchups : [],
    standings: category === 'alternate_universe' ? parsedAltStandings : []
  };
}

const KNOWN_OWNER_FIRST_NAMES = [
  'Alex', 'Brock', 'Doug', 'Dylan', 'Heather', 'Joel', 'John',
  'Jon G', 'Justin', 'Micah', 'Pat', 'Paul', 'Taylor', 'Tony', 'Shadd'
];

export function detectMentionedTeamsAndOwners(body, aliasMap) {
  const lower = stripEmojisAndQuotes(body).toLowerCase();
  const owners = new Set();
  const teams = new Set();

  for (const [aliasKey, info] of aliasMap.entries()) {
    if (aliasKey.length < 4) continue;
    if (lower.includes(aliasKey)) {
      owners.add(info.owner);
      teams.add(info.canonicalTeam);
    }
  }

  // Also detect explicit manager first-name mentions (used in All-Time Standings, H2H, Stats & Tidbits, Money Counts)
  for (const ownerName of KNOWN_OWNER_FIRST_NAMES) {
    if (owners.has(ownerName)) continue;
    const re = new RegExp(`\\b${ownerName.toLowerCase()}(?:\\s+c)?\\b`, 'i');
    if (re.test(lower)) {
      owners.add(ownerName);
    }
  }

  // Paul writes in first person ("yours truly", "for myself", "I was...", "my team")
  if (!owners.has('Paul') && /\b(?:yours truly|for myself|my team|my squad|my matchup|my opponent|against me|beat me|i(?:'m| am| was| won| lost| beat| fell| took| dropped| snuck| managed| lucked))\b/i.test(lower)) {
    owners.add('Paul');
    teams.add('Penguin Blackbelt');
  }

  return {
    mentionedOwners: [...owners].sort(),
    mentionedTeams: [...teams].sort()
  };
}

export function extractLegacyCitations(body, { season, week, subject }) {
  const citations = [];
  const text = String(body || '');

  // Pre-2017/2018 playoff references like "championship 05", "quarterfinals 09", "semifinals 16&17&19"
  for (const m of text.matchAll(/\b(championship|semifinals?|quarterfinals?|3rd\s+place\s+game|third\s+place\s+game)\s+((?:'?\d{2,4})(?:\s*[&,]\s*'?\d{2,4})*)/gi)) {
    const stage = normalizeText(m[1]);
    const yearsRaw = [...m[2].matchAll(/\d{2,4}/g)].map(ym => {
      const n = parseInt(ym[0], 10);
      return n < 100 ? 2000 + n : n;
    });
    const legacyYears = yearsRaw.filter(y => y >= 2004 && y <= 2017);
    if (legacyYears.length > 0) {
      citations.push({
        type: 'playoff_history',
        years: legacyYears,
        stage,
        snippet: normalizeText(m[0]),
        sourceSeason: season,
        sourceWeek: week,
        sourceSubject: subject
      });
    }
  }

  // League-history milestones (200 burgers, 22 year history, all-time streak records)
  for (const line of text.split(/\n+/)) {
    const t = line.trim();
    if (!t) continue;
    if (/(?:200\s*burger|2\d\s*year\s*history|all[\s-]time\s*(?:list|record|high)|league\s*history)/i.test(t)) {
      citations.push({
        type: 'milestone',
        years: [],
        stage: null,
        snippet: t.slice(0, 260),
        sourceSeason: season,
        sourceWeek: week,
        sourceSubject: subject
      });
    }
  }

  return citations;
}

// ============================================================================
// Multi-Format Loader (.zip, .eml, .mbox, directory)
// ============================================================================

export function loadRawEmailsFromPath(inputPath) {
  const absPath = resolve(inputPath);
  const st = statSync(absPath);

  if (st.isDirectory()) {
    const out = [];
    readdirSync(absPath)
      .sort()
      .forEach(entry => {
        const full = resolve(absPath, entry);
        if (statSync(full).isDirectory() || /\.(zip|eml|mbox)$/i.test(entry)) {
          out.push(...loadRawEmailsFromPath(full));
        }
      });
    return out;
  }

  const ext = extname(absPath).toLowerCase();

  if (ext === '.zip') {
    const listOut = execFileSync('unzip', ['-Z1', absPath], { encoding: 'utf8' });
    const entries = listOut
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(s => s && !s.startsWith('__MACOSX/') && /\.(eml|mbox)$/i.test(s));

    const results = [];
    entries.forEach(entry => {
      const rawBuf = execFileSync('unzip', ['-p', absPath, entry], { maxBuffer: 32 * 1024 * 1024 });
      if (/\.mbox$/i.test(entry)) {
        results.push(...splitMboxMessages(rawBuf.toString('latin1'), entry));
      } else {
        results.push({ filename: entry, raw: rawBuf });
      }
    });
    return results;
  }

  if (ext === '.mbox') {
    const raw = readFileSync(absPath, 'latin1');
    return splitMboxMessages(raw, basename(absPath));
  }

  if (ext === '.eml') {
    return [{ filename: basename(absPath), raw: readFileSync(absPath) }];
  }

  return [];
}

export function splitMboxMessages(rawMboxStr, sourceName = 'archive.mbox') {
  const normalized = String(rawMboxStr || '').replace(/\r\n/g, '\n');
  const chunks = normalized.split(/^From [^\n]+\n/m).filter(c => c.trim().length > 0);
  return chunks.map((chunk, idx) => ({
    filename: `${sourceName}#${idx + 1}`,
    raw: Buffer.from(chunk, 'latin1')
  }));
}

// ============================================================================
// Archive Builder & ftlmData.json Linker
// ============================================================================

export function buildFtlmEmailArchive(rawEmailItems = [], ftlmData = null) {
  const aliasMap = buildTeamAliasMap(ftlmData);
  const byId = new Map();
  const legacyCitations = [];
  const seenCitationKeys = new Set();

  rawEmailItems.forEach(item => {
    const parsed = parseRawEml(item.raw, item.filename);
    const body = cleanEmailBody(parsed.rawText);
    if (!body || body.length < 20) return;

    const meta = classifyFtlmEmail({
      subject: parsed.subject,
      body,
      dateIso: parsed.dateIso,
      sourceFilename: parsed.sourceFilename
    }, aliasMap);

    const { mentionedOwners, mentionedTeams } = detectMentionedTeamsAndOwners(body, aliasMap);

    // Deterministic content hash ID for idempotent multi-batch merges
    const hashInput = `${meta.season || ''}|${meta.week || ''}|${meta.category}|${body.replace(/\s+/g, ' ').trim()}`;
    const id = createHash('sha256').update(hashInput).digest('hex').slice(0, 12);

    if (!byId.has(id)) {
      const paragraphs = body
        .split(/\n{2,}/)
        .map(p => p.trim())
        .filter(Boolean);

      byId.set(id, {
        id,
        season: meta.season,
        week: meta.week,
        category: meta.category,
        isPlayoff: meta.isPlayoff,
        playoffRound: meta.playoffRound || null,
        title: meta.displayTitle,
        subject: parsed.subject,
        author: 'Paul',
        dateIso: parsed.dateIso,
        wordCount: body.split(/\s+/).filter(Boolean).length,
        hasInlineImages: parsed.hasInlineImages,
        mentionedOwners,
        mentionedTeams,
        introText: meta.introText || '',
        outroText: meta.outroText || '',
        body,
        paragraphs,
        matchups: meta.matchups,
        standings: meta.standings
      });
    }

    extractLegacyCitations(body, { season: meta.season, week: meta.week, subject: parsed.subject }).forEach(c => {
      const ck = `${c.type}|${c.years.join(',')}|${c.snippet.slice(0, 80)}`;
      if (!seenCitationKeys.has(ck)) {
        seenCitationKeys.add(ck);
        legacyCitations.push(c);
      }
    });
  });

  const categorySortWeight = {
    all_time_ledger: 1,
    season_stats: 2,
    recap: 3,
    alternate_universe: 4,
    matchup_preview: 5,
    playoffs: 6,
    draft: 7,
    commissioner_note: 8
  };

  const entries = [...byId.values()].sort((a, b) => {
    if ((b.season || 0) !== (a.season || 0)) return (b.season || 0) - (a.season || 0);
    const dA = a.dateIso ? Date.parse(a.dateIso) : 0;
    const dB = b.dateIso ? Date.parse(b.dateIso) : 0;
    if (dA && dB && dB !== dA) return dB - dA;
    if ((b.week || 0) !== (a.week || 0)) return (b.week || 0) - (a.week || 0);
    return (categorySortWeight[a.category] || 9) - (categorySortWeight[b.category] || 9);
  });

  const indexBySeasonWeek = {};
  const seasonSet = new Set();
  const categoryCounts = {};

  entries.forEach(e => {
    if (e.season) seasonSet.add(e.season);
    categoryCounts[e.category] = (categoryCounts[e.category] || 0) + 1;

    if (e.season && e.week !== null) {
      const sKey = String(e.season);
      const wKey = String(e.week);
      if (!indexBySeasonWeek[sKey]) indexBySeasonWeek[sKey] = {};
      if (!indexBySeasonWeek[sKey][wKey]) {
        indexBySeasonWeek[sKey][wKey] = { previewId: null, recapId: null, alternateUniverseId: null, noteIds: [] };
      }
      const slot = indexBySeasonWeek[sKey][wKey];
      if (e.category === 'matchup_preview') slot.previewId = e.id;
      else if (e.category === 'recap') slot.recapId = e.id;
      else if (e.category === 'alternate_universe') slot.alternateUniverseId = e.id;
      else slot.noteIds.push(e.id);
    }
  });

  const seasons = [...seasonSet].sort((a, b) => b - a);

  return {
    schemaVersion: '1.0',
    leagueName: 'For the Love of Money',
    author: 'Paul',
    generatedAt: new Date().toISOString(),
    seasons,
    stats: {
      totalEntries: entries.length,
      categoryCounts,
      totalMatchupPreviews: entries.reduce((sum, e) => sum + (e.matchups?.length || 0), 0),
      legacyCitationsCount: legacyCitations.length
    },
    indexBySeasonWeek,
    entries,
    legacyCitations
  };
}

export function attachArchiveToFtlmData(ftlmData, archive) {
  if (!ftlmData || !archive) return ftlmData;
  if (!ftlmData.weeklyCommentary) ftlmData.weeklyCommentary = {};

  const entryById = new Map((archive.entries || []).map(e => [e.id, e]));

  Object.entries(archive.indexBySeasonWeek || {}).forEach(([seasonKey, weeksObj]) => {
    if (!ftlmData.weeklyCommentary[seasonKey]) ftlmData.weeklyCommentary[seasonKey] = {};
    const seasonStandings = ftlmData.seasonData?.[seasonKey]?.standings || [];
    const rankByOwner = {};
    seasonStandings.forEach(s => { rankByOwner[s.ownerName] = s.rank; });

    Object.entries(weeksObj).forEach(([weekKey, ids]) => {
      const previewEntry = ids.previewId ? entryById.get(ids.previewId) : null;
      const recapEntry = ids.recapId ? entryById.get(ids.recapId) : null;
      const auEntry = ids.alternateUniverseId ? entryById.get(ids.alternateUniverseId) : null;

      const mode = recapEntry ? 'recap' : 'preview';
      const matchups = (previewEntry?.matchups || []).map(m => ({
        ...m,
        homeRank: rankByOwner[m.homeOwner] || null,
        awayRank: rankByOwner[m.awayOwner] || null
      }));

      ftlmData.weeklyCommentary[seasonKey][weekKey] = {
        mode,
        title: `📰 ${seasonKey} FTLM: Week ${weekKey} (${mode === 'recap' ? 'Recap + Previews' : 'Matchup Previews'})`,
        source: 'commissioner_email_archive',
        wireIds: {
          previewId: ids.previewId || null,
          recapId: ids.recapId || null,
          alternateUniverseId: ids.alternateUniverseId || null,
          noteIds: ids.noteIds || []
        },
        recapExcerpt: recapEntry ? recapEntry.paragraphs[0] || '' : '',
        alternateUniverseStandings: auEntry ? auEntry.standings : [],
        matchups
      };
    });
  });

  return ftlmData;
}

function main() {
  const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
  let inputPaths = args;

  if (inputPaths.length === 0) {
    const defaultDir = resolve(process.cwd(), 'resources/ftlm_emails');
    if (existsSync(defaultDir)) {
      inputPaths = [defaultDir];
    }
  }

  if (inputPaths.length === 0) {
    console.error('❌ No email files/zips provided or found in resources/ftlm_emails/.');
    process.exit(1);
  }

  const ftlmDataPath = resolve(process.cwd(), 'public/data/ftlmData.json');
  const ftlmData = existsSync(ftlmDataPath) ? JSON.parse(readFileSync(ftlmDataPath, 'utf8')) : null;

  const rawItems = [];
  inputPaths.forEach(p => {
    const loaded = loadRawEmailsFromPath(p);
    console.log(`📬 Loaded ${loaded.length} raw email(s) from ${p}`);
    rawItems.push(...loaded);
  });

  const archive = buildFtlmEmailArchive(rawItems, ftlmData);
  const archiveOutPath = resolve(process.cwd(), 'public/data/ftlmArchive.json');
  writeFileSync(archiveOutPath, JSON.stringify(archive, null, 2), 'utf8');
  console.log(`✅ Wrote ${archiveOutPath} (${archive.stats.totalEntries} entries across seasons: ${archive.seasons.join(', ')})`);
  console.log(`   • Categories: ${JSON.stringify(archive.stats.categoryCounts)}`);
  console.log(`   • Structured matchup previews: ${archive.stats.totalMatchupPreviews}`);
  console.log(`   • Legacy citations mined: ${archive.stats.legacyCitationsCount}`);

  if (ftlmData) {
    attachArchiveToFtlmData(ftlmData, archive);
    writeFileSync(ftlmDataPath, JSON.stringify(ftlmData, null, 2), 'utf8');
    console.log(`🔗 Linked email archive into ${ftlmDataPath} (weeklyCommentary)`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
