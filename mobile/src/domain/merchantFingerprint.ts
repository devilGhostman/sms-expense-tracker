const BOILERPLATE = new Set([
  'inr',
  'rs',
  'upi',
  'txn',
  'ref',
  'a/c',
  'ac',
  'avl',
  'bal',
  'bank',
  'via',
  'for',
  'the',
  'and',
  'your',
  'from',
  'account',
  'payment',
  'paid',
  'debited',
  'debit',
  'credit',
  'card',
  'successful',
  'successfully',
  'received',
  'towards',
  'using',
  'info',
  'sms',
]);

/**
 * Stable merchant/payee key from an SMS body for category learning.
 * Priority: UPI VPA → paid to / to / at merchant → longest token.
 */
export function extractMerchantFingerprint(body: string): string | null {
  if (!body.trim()) return null;
  const normalized = body.toLowerCase().replace(/\s+/g, ' ').trim();

  const vpa = normalized.match(
    /\b([a-z0-9][a-z0-9._-]{1,64}@[a-z][a-z0-9]{1,32})\b/,
  );
  if (vpa?.[1]) return `vpa:${vpa[1]}`;

  const payeePatterns = [
    /\bpaid\s+to\s+([a-z0-9][a-z0-9 .&'_-]{1,48}?)(?=\s+(?:rs\.?|inr|₹|upi|txn|ref|avl|on\b|via\b|for\b|using\b|\d)|[,.]|$)/i,
    /\b(?:sent|transfer(?:red)?)\s+to\s+([a-z0-9][a-z0-9 .&'_-]{1,48}?)(?=\s+(?:rs\.?|inr|₹|upi|txn|ref|avl|on\b|via\b|for\b|\d)|[,.]|$)/i,
    /\bat\s+([a-z0-9][a-z0-9 .&'_-]{1,48}?)(?=\s+(?:rs\.?|inr|₹|upi|txn|ref|avl|on\b|via\b|ending|\d)|[,.]|$)/i,
    /\bto\s+([a-z0-9][a-z0-9 .&'_-]{1,48}?)(?=\s+(?:rs\.?|inr|₹|upi|txn|ref|avl|via\b|for\b|\d)|[,.@]|$)/i,
  ];

  for (const pattern of payeePatterns) {
    const match = body.match(pattern);
    if (match?.[1]) {
      const cleaned = cleanMerchant(match[1]);
      if (cleaned) return `payee:${cleaned}`;
    }
  }

  const tokens = body
    .replace(/https?:\/\/\S+/gi, ' ')
    .match(/[A-Za-z][A-Za-z0-9&'_-]{2,}/g);
  if (!tokens || tokens.length === 0) return null;

  let best: string | null = null;
  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (BOILERPLATE.has(lower)) continue;
    if (/^\d+$/.test(token)) continue;
    if (!best || token.length > best.length) best = lower;
  }
  return best ? `token:${best}` : null;
}

function cleanMerchant(raw: string): string | null {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9 .&'_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2) return null;
  if (BOILERPLATE.has(cleaned)) return null;
  return cleaned.slice(0, 64);
}

function stripFingerprintPrefix(value: string): string {
  return value.replace(/^(payee|token|vpa):/, '');
}

/**
 * Exact VPA match, or fuzzy payee/token match (shared first word / containment).
 */
export function fingerprintsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.startsWith('vpa:') || b.startsWith('vpa:')) return false;

  const aa = stripFingerprintPrefix(a);
  const bb = stripFingerprintPrefix(b);
  if (aa === bb) return true;

  const aFirst = aa.split(/\s+/)[0] ?? '';
  const bFirst = bb.split(/\s+/)[0] ?? '';
  if (aFirst.length >= 4 && aFirst === bFirst) return true;

  if (aa.length >= 4 && bb.length >= 4 && (aa.includes(bb) || bb.includes(aa))) {
    return true;
  }
  return false;
}

/** Resolve a learned category label for a fingerprint (exact, then fuzzy). */
export function resolveCategoryLabel(
  fingerprint: string | null,
  rules: Map<string, string>,
): string | null {
  if (!fingerprint || rules.size === 0) return null;
  const exact = rules.get(fingerprint);
  if (exact) return exact;
  for (const [key, label] of rules) {
    if (fingerprintsMatch(fingerprint, key)) return label;
  }
  return null;
}
