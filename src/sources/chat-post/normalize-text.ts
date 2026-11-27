// Text normalization for Telegram messages.
//
// The goal is consistent input for classification and extraction; the original
// text is kept separately on telegram_messages.text. We deliberately preserve
// line breaks because they're often the only structure cue we have.

export interface NormalizedText {
  /** Cleaned text — collapsed whitespace, NFC-normalized, control chars stripped. */
  text: string;
  /** URLs found anywhere in the text (deduplicated, in source order). */
  urls: string[];
  /** Hashtags without the `#`. */
  hashtags: string[];
  /** @-mentions without the `@`. */
  mentions: string[];
  /** Email addresses. */
  emails: string[];
}

const URL_RE = /\bhttps?:\/\/[^\s<>'"]+/gi;
const HASHTAG_RE = /(?:^|\s)#([\p{L}\p{N}_]{2,40})/gu;
const MENTION_RE = /(?:^|\s)@([a-z0-9_]{4,32})/gi;
const EMAIL_RE = /[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;

export function normalizeText(raw: string | null | undefined): NormalizedText {
  if (!raw) return { text: '', urls: [], hashtags: [], mentions: [], emails: [] };

  const cleaned = raw
    .normalize('NFC')
    // Strip C0 controls except \n and \t
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n?/g, '\n')
    // Collapse 3+ blank lines
    .replace(/\n{3,}/g, '\n\n')
    // Collapse runs of spaces/tabs (but keep newlines)
    .replace(/[ \t]+/g, ' ')
    .trim();

  const urls = unique(cleaned.match(URL_RE) ?? []);
  const hashtags = unique(matchAllGroups(cleaned, HASHTAG_RE).map((s) => s.toLowerCase()));
  const mentions = unique(matchAllGroups(cleaned, MENTION_RE).map((s) => s.toLowerCase()));
  const emails = unique((cleaned.match(EMAIL_RE) ?? []).map((s) => s.toLowerCase()));

  return { text: cleaned, urls, hashtags, mentions, emails };
}

function matchAllGroups(s: string, re: RegExp): string[] {
  const out: string[] = [];
  let m: RegExpExecArray | null;
  const flagged = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  while ((m = flagged.exec(s)) !== null) {
    if (m[1]) out.push(m[1]);
  }
  return out;
}

function unique<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}
