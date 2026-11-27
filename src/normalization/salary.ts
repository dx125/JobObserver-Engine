export interface SalaryExtract {
  min: number | null;
  max: number | null;
  currency: string | null;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  $: 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY',
};

const CURRENCY_CODES = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'PLN', 'SEK', 'NOK', 'DKK'];

const NUMBER = '(\\d{1,3}(?:[,\\.]\\d{3})*(?:\\.\\d+)?|\\d+)\\s*([kKmM])?';

export function extractSalary(text: string): SalaryExtract {
  if (!text) return { min: null, max: null, currency: null };

  const currency = detectCurrency(text);
  const range = detectRange(text);
  if (range) return { ...range, currency };

  const single = detectSingle(text);
  if (single) return { min: single, max: single, currency };

  return { min: null, max: null, currency };
}

function detectCurrency(text: string): string | null {
  for (const code of CURRENCY_CODES) {
    const re = new RegExp(`\\b${code}\\b`);
    if (re.test(text)) return code;
  }
  for (const [sym, code] of Object.entries(CURRENCY_SYMBOLS)) {
    if (text.includes(sym)) return code;
  }
  return null;
}

function detectRange(text: string): { min: number; max: number } | null {
  const re = new RegExp(`${NUMBER}\\s*[-–—to]+\\s*${NUMBER}`);
  const m = text.match(re);
  if (!m) return null;
  const a = parseAmount(m[1]!, m[2]);
  const b = parseAmount(m[3]!, m[4]);
  if (a === null || b === null) return null;
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

function detectSingle(text: string): number | null {
  const m = text.match(new RegExp(NUMBER));
  if (!m) return null;
  return parseAmount(m[1]!, m[2]);
}

function parseAmount(numStr: string, suffix: string | undefined): number | null {
  const cleaned = numStr.replace(/,/g, '').replace(/\.(?=\d{3}(\D|$))/g, '');
  const value = parseFloat(cleaned);
  if (!isFinite(value)) return null;
  const mult = suffix?.toLowerCase() === 'k' ? 1000 : suffix?.toLowerCase() === 'm' ? 1_000_000 : 1;
  const out = value * mult;
  if (out < 1000 || out > 10_000_000) return null;
  return Math.round(out);
}
