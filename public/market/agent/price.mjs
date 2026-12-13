// Keep the weekly fraction until the last integer operation. Adverts are whole GBP pcm.
export function monthly(pence, { weekly = false, minimum = false, strict = false } = {}) {
  if (!Number.isSafeInteger(pence) || pence <= 0 || pence > 10000000) return null;
  const n = pence * (weekly ? 52 : 1),
    d = weekly ? 1200 : 100;
  if (n > 100000 * d) return null;
  const rounded = minimum
    ? Math.floor((n + (strict ? d : d - 1)) / d)
    : Math.floor((n - (strict ? 1 : 0)) / d);
  return rounded >= 1 && rounded <= 100000 ? rounded : null;
}
export function price(text, minimum) {
  const s = text
    .toLowerCase()
    .replace(/\b\d{1,4}[/-]\d{1,2}[/-]\d{1,4}\b/g, ' ')
    .replace(/\b\d+\s*[- ]?(?:bed(?:room)?s?|minutes?|mins?|miles?|months?|years?)\b/g, ' ');
  const tokens = [...s.matchAll(/(?:£\s*)?(\d+(?:[.,]\d+)*)(k\b)?/g)];
  const fail = { error: 'Give one rent or budget in pounds per month or per week, without a deposit.' };
  if (
    /deposit|[€$¥]|dollars?|euros?|yen|usd|every|weeks|eur\b|p(?:er|\/) (?:day|night|year)|annua|night|daily|per annum|yearly|pa\b|fortnight|[£]\s*[-.]|-\s*£/.test(
      s
    ) ||
    tokens.length > 1
  )
    return fail;
  if (!tokens.length) return /£|\bunder\b|\bup to\b/.test(s) ? fail : {};
  const [token] = tokens,
    raw = token[1];
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)) return fail;
  const [units, fraction = ''] = raw.replaceAll(',', '').split('.');
  const pence = (Number(units) * 100 + Number(fraction.padEnd(2, '0'))) * (token[2] ? 1000 : 1);
  if (/(?:\d|£)\s*[-–—]\s*\d/.test(s)) return fail;
  const weekly = /\bweek(?:ly)?\b|pw\b|\/wk\b/.test(s);
  const monthlyPeriod = /month|pcm\b|\/mo\b/.test(s);
  const upper = /\b(?:under|below|less than|up to|max(?:imum)?|at most|no more than)\b/.test(s);
  const lower = /\b(?:above|over|more than|from|min(?:imum)?|at least)\b/.test(
    s.replace(/no more than/g, '')
  );
  if (
    (weekly && monthlyPeriod) ||
    (minimum && upper) ||
    (!minimum && lower) ||
    /\bnot (under|over|less|more)\b/.test(s)
  )
    return fail;
  if (
    !token[0].includes('£') &&
    !weekly &&
    !monthlyPeriod &&
    !upper &&
    !lower &&
    !/budget|rent|make that/.test(s)
  )
    return fail;
  const strict = /\b(under|below|less than|above|over|more than)\b/.test(s.replace(/no more than/g, ''));
  const value = monthly(pence, { weekly, minimum, strict });
  if (value === null) return fail;
  const confirm = (!weekly && !monthlyPeriod) || (minimum && !lower);
  const basis = weekly
    ? '£' + pence / 100 + ' weekly × 52 ÷ 12. The filter uses whole pounds per month.'
    : '';
  return { value, basis, confirm };
}
