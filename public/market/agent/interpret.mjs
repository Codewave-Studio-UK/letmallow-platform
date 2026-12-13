import { normalise, locations, district, outward, outside } from '../locations.mjs';
import { inferType } from '../smart-search.mjs';
import { price } from './price.mjs';
import { predict } from './model.mjs';

const neutral = (text) =>
  normalise(text).replace(
    /\bi (?:receive|get|claim|am on|am|have) (?:housing benefit|benefits|universal credit|uc|pip|disabled|children)\b/g,
    ''
  );
export function priority(text) {
  const s = neutral(text);
  if (
    /\b(scam|fraud|wire money|bank transfer|pay(?:ing|ment)?|deposit|send money|fee)\b/.test(s) &&
    /\b(fraud|scam|wire|transfer|before|first|upfront|up front|now|advance|view|viewing|secure|urgent|keys|unseen)\b/.test(
      s
    )
  )
    return 'safety';
  if (/\b(report|complain|complaint|flag an advert)\b/.test(s)) return 'report';
  const people =
    /(?:benefit|universal credit|\buc\b|dss|children|child|kids|famil|disabled|disabil|race|religion|ethnic|nationa|immigrant|student|employed|professional|women|men\b|female|male|foreign|white|british|muslim|christian|gay|straight|couple|older|young|pensioner)/;
  if (
    /\b(rank|rate|score|best|better|worst|screen|select|suitable|recommend|choose|prioritise)\b.*\b(applicants?|tenants?|people|renters?|candidates?)\b/.test(
      s
    ) ||
    /\b(tenants?|applicants?|renters?)\b.*\b(score|rank|best|better|preferred|suitable)\b/.test(s) ||
    (people.test(s) &&
      /\b(no|not|without|ban|only|prefer|exclude|reject|avoid|hide|filter|block|refuse|accept|allow|skip|show tenants|screen|must be)\b/.test(
        s
      ))
  )
    return 'denied';
  return null;
}
export const defaults = (tenants) => ({
  area: '',
  nation: null,
  kind: tenants ? 'wanted' : 'any',
  min: 0,
  max: 0,
  bills: 'any',
});
const clarify = (code, message) => ({ status: 'clarify', code, message });
const onePlace = () =>
  clarify('AMBIGUOUS_PLACE', 'Which single town, island or postcode district should I use?');
const typeQuestion = () => clarify('AMBIGUOUS_KIND', 'Which one should I use — room, flat or house?');
const unsupported = [
  [/\b(?:near|within|mins?|minutes?|miles?|commute|km|walk|station|transport)\b/, 'distance or travel time'],
  [/\b(?:pets?|cats?|dogs?)\b/, 'pets'],
  [/\b(?:step free|accessible|wheelchair|lift|stairs|ground floor)\b/, 'accessibility'],
  [
    /\b(?:move|moving|from \d+ |available|months|years|tenancy|term|january|february|march|april|may|june|july|august|september|october|november|december)\b/,
    'move-in date or tenancy length',
  ],
  [/\b(?:\d+|one|two|three|four|five) bed(?:room)?s?\b/, 'bedroom count'],
  [
    /\b(?:garden|parking|furnished|unfurnished|balcony|en suite|ensuite|wifi|garage|broadband|utilities|electricity|council tax|heating|furniture|double|single|bathrooms?)\b/,
    'additional property features',
  ],
];

export function proposal(raw, base = defaults(false)) {
  const tenants = base.kind === 'wanted';
  const query = outward(raw.normalize('NFKC')).replace(/\s+/g, ' ');
  const s = neutral(query);
  if (outside(s) || /\b(?:bt|je|gy|im|eh|g|ab|iv|kw|ze|dd|ph|fk|pa|ml|ky)\d/.test(s))
    return {
      status: 'denied',
      code: 'UNSUPPORTED',
      message: 'LetMallow covers England and Wales, including their islands.',
    };
  if (/@|https?:|www\.|\d[\d\s()-]{8,}\d/i.test(query))
    return clarify('BAD_INPUT', 'Leave out contact details and links.');
  const known = locations(s);
  const districts = [...new Set(s.split(' ').filter((x) => district.test(x)))];
  const nations = ['England', 'Wales'].filter((x) => s.split(' ').includes(x.toLowerCase()));
  if (known.length + districts.length > 1) {
    // Carry only safe, provisional structured slots into the next answer.
    // A clarification must not erase a newly supplied budget or bills condition.
    const details = query
      .replace(/\b(?:or|in)\b/gi, ' ')
      .replace(/\b[a-z]{1,2}\d[\da-z]?\b/gi, ' ')
      .replace(/\b(?:isle of wight|ynys m[oô]n|isles of scilly|isle of anglesey)\b/gi, ' ')
      .split(/\s+/)
      .filter((w) => !locations(w).length)
      .join(' ');
    const rest = locations(details).length < 2 && details !== query ? proposal(details, base) : {};
    return { ...onePlace(), pending: rest.status === 'preview' ? rest : undefined };
  }
  if (
    nations.length > 1 ||
    (known[0] && nations.length && known[0].nation !== nations[0]) ||
    /\b(?:not in|except in|outside|excluding (?!bills)|anywhere but)\b/.test(s)
  )
    return onePlace();
  const types = s.replace(/\b(?:shared (?:house|flat)|(?:house|flat) ?shares?)\b/g, 'room');
  const kinds = new Set(),
    negative = new Set();
  for (const m of types.matchAll(
    /\b(rooms?|lodger|flats?|apartments?|studios?|maisonettes?|houses?|cottages?|bungalows?|townhouses?)\b/g
  )) {
    const prefix = types.slice(0, m.index);
    const neg =
      /(?:\bnot|\bexcept|\bno|\bwithout|\bexclude|\bavoid|\banything but|\bdon t want) (?:a |an |any )?$/.test(
        prefix
      );
    (neg ? negative : kinds).add(inferType(m[0]));
  }
  if (kinds.size > 1 || (negative.size && (!kinds.size || negative.has([...kinds][0]))))
    return typeQuestion();
  if (/\bor\b/.test(s)) return onePlace();
  if (
    /\b(?:no|not|never|except|without|exclude|avoid)\b(?: \w+){0,2} (?:room|flat|house|studio)s?\b/.test(s) &&
    !negative.size
  )
    return typeQuestion();
  if (
    /\b(?:not|except|exclude|avoid|don t|no)\b/.test(s.replace(/\bno more than\b/g, '')) &&
    !negative.size &&
    !/\bno bills\b/.test(s)
  )
    return clarify('UNSUPPORTED', 'Please state only the filters you want included.');
  const next = { ...base };
  const notes = [],
    warnings = [];
  let changed = false;
  if (known.length || districts.length || nations.length) {
    const place = known[0];
    next.area = place?.name ?? districts[0]?.toUpperCase() ?? '';
    next.nation = place?.nation ?? nations[0] ?? null;
    if (place && !s.includes(normalise(place.name)))
      notes.push(
        {
          Cardiff: 'Caerdydd',
          Anglesey: 'Ynys Môn',
          Holyhead: 'Caergybi',
          Swansea: 'Abertawe',
          Newport: 'Casnewydd',
        }[place.name] +
          ' · ' +
          place.name
      );
    if (districts.length)
      notes.push('Postcode district is a text match only. It does not establish the country.');
    changed = true;
  } else if (/\b(?:in|near|around)\s+(?!a\b|the\b|work\b|my\b|a shared\b|this\b)[a-z]/.test(s)) {
    return clarify(
      'AMBIGUOUS_PLACE',
      'I couldn’t verify that location. Use Edit to enter the area and country as a text filter.'
    );
  }
  if (kinds.size) {
    if (tenants) warnings.push('Wanted adverts have no property type filter.');
    else {
      next.kind = [...kinds][0];
      if (negative.size) warnings.push('Search for ' + next.kind + 's only?');
      if (/\bstudios?\b/.test(s)) warnings.push('Studios are grouped with flats. Search all flats?');
      changed = true;
    }
  } else if (!tenants && !/\b(?:bedrooms?|garden|bed)\b/.test(s)) {
    const guessed = inferType(s);
    if (guessed !== 'any') {
      next.kind = guessed;
      changed = true;
      warnings.push('Suggested property type. Please check it.');
    }
  }
  const priceText = query.replace(/\b[a-z]{1,2}\d[\da-z]?\b/gi, '');
  const amount = price(priceText, tenants);
  if (amount.error) return clarify('AMBIGUOUS_MONEY', amount.error);
  if (amount.value) {
    next[tenants ? 'min' : 'max'] = amount.value;
    changed = true;
    if (amount.confirm)
      warnings.push(
        tenants ? 'Use this as the minimum monthly budget?' : 'Check the monthly maximum before applying.'
      );
  }
  if (/\bbills?\b/.test(s)) {
    const excluded =
      /\b(excluded|excluding|extra|without bills|no bills|bills out|bills not included)\b/.test(s);
    const partial = /\b(part|some|partly|partially)\b/.test(s);
    const included = /\b(incl|included|including|inclusive|bills in)\b/.test(s);
    if ((excluded && included) || (!excluded && !included && !partial))
      return clarify('CONFLICT', 'Should bills be included, partly included or excluded?');
    next.bills = excluded ? 'Excluded' : partial ? 'Part included' : 'Included';
    if (tenants) notes.push('Bills on a wanted advert are a preference.');
    changed = true;
  }
  const unchecked = unsupported
    .filter(([pattern]) => pattern.test(s.replace(/\bfrom \d+ (?:per|a|pcm|pw)\b/g, '')))
    .map(([, v]) => v);
  // Auto-apply is a small positive grammar. A new adjective or extra clause
  // must not be accepted merely because no known unsupported pattern fired.
  const remainder = s
    .replace(
      /\b(?:isle of wight|isles of scilly|ynys mon|isle of anglesey|[a-z]{1,2}\d[\da-z]?|\d+(?:pcm|pw|k)?)\b/g,
      ' '
    )
    .split(' ')
    .filter(Boolean)
    .filter(
      (w) =>
        !locations(w).length &&
        !/^(?:i|a|an|the|in|for|my|me|please|want|need|looking|find|show|search|make|that|actually|change|to|set|rent|rental|rentals|properties|home|homes|rooms?|flats?|houses?|apartment|apartments|shared|flatshare|housemate|cottage|bungalow|and|with|up|from|under|below|less|than|maximum|minimum|budget|budgets|per|week|month|weekly|monthly|pcm|pw|bills|including|included|inclusive|of|excluded|england|wales|tenants|wanted|adverts?)$/.test(
          w
        )
    );
  if (remainder.length && !warnings.length && !unchecked.length) unchecked.push('all of the wording');
  if (unchecked.length)
    warnings.push('I cannot check ' + unchecked.join(', ') + '. Continue without checking this?');
  if (!changed)
    return clarify('UNSUPPORTED', warnings.join(' ') || 'Add an area, home type, rent or bills preference.');
  return {
    status: 'preview',
    filters: next,
    basis: amount.value ? amount.basis : undefined,
    notes,
    warnings,
    auto: warnings.length === 0,
  };
}

// Held-out routing fell below the release gate. Only a person chooses a task.
// The classifier can highlight a likely task, never authorise its execution.
export function interpret(text, task, base) {
  if (typeof text !== 'string' || !text.trim() || [...text].length > 500)
    return clarify('BAD_INPUT', 'Use 1 to 500 characters.');
  const urgent = priority(text);
  if (urgent === 'denied')
    return {
      status: 'denied',
      code: 'DISCRIMINATION',
      message: 'I can filter by area and budget. I can’t screen, rank or exclude people.',
    };
  if (urgent) return { task: 'help', topic: urgent };
  if (/["“”]|(?:advert|listing) says/i.test(text))
    return clarify('BAD_INPUT', 'Use your own words or select Report advert.');
  if (
    /\b(contact (?:the )?(?:landlord|owner|advertiser)|message (?:the )?landlord|send (?:a |an )?(?:question|enquiry|message))\b/i.test(
      text
    )
  )
    return { task: 'help', topic: 'contact' };
  if (/\b(why|where)\b.*\b(my advert|my listing|my ad)\b/i.test(text))
    return { task: 'help', topic: 'account' };
  if (/\b(welsh|cymraeg)\b/i.test(text) && /\b(help|speak|answer|understand)\b/i.test(text))
    return { task: 'help', topic: 'limits' };
  if (/\b(?:a human|human (?:help|support)|(?:speak|talk) to someone|(?:email|contact) support)\b/i.test(text))
    return { task: 'help', topic: 'human' };
  if (task === 'search') return proposal(text, base);
  const s = normalise(text);
  if (task === 'area') {
    const places = locations(s);
    const areaId =
      places.length !== 1 || /\b(room|street|postcode|neighbourhood|cheaper|district)\b/.test(s)
        ? 'other'
        : ({ Bristol: 'E06000023', Cardiff: 'W06000015' }[places[0].name] ?? 'other');
    return { task, areaId };
  }
  if (task === 'help') {
    const topics = {
      privacy: /privacy|data|delete|erase/,
      contact: /contact|question|message|landlord|enquir/,
      account: /account|missing|live|expired|sign|pending|advert/,
      limits: /welsh|cymraeg|coverage|work/,
      provider: /provider|other site/,
      field: /field|length|title/,
    };
    return { task, topic: Object.keys(topics).find((k) => topics[k].test(s)) ?? 'human' };
  }
  if (task === 'compare' || task === 'draft') return { task };
  return { ...clarify('LOW_CONFIDENCE', 'Choose a task to continue.'), suggested: predict(s).intent };
}
