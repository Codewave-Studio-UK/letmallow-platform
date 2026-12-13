import { billsText } from './domain.mjs';
export const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
export const validPrice = (n) => Number.isInteger(n) && n >= 1 && n <= 100000;
export const validFields = (ad) =>
  ['room', 'house', 'flat', 'wanted'].includes(ad?.kind) &&
  ['England', 'Wales'].includes(ad.nation) &&
  validPrice(ad.rent) &&
  Object.hasOwn(billsText, ad.bills) &&
  typeof ad.area === 'string' &&
  ad.area.trim().length >= 2 &&
  ad.area.length <= 80;

const fields = 'id kind nation area title rent body bills created expires'.split(' ');
export function snapshot(data, tick = performance.now()) {
  const { ads, serverNow, truncated } = data;
  const legacy = serverNow === undefined && truncated === undefined;
  if (
    !Array.isArray(ads) ||
    ads.length > 500 ||
    (!legacy &&
      (!Number.isSafeInteger(serverNow) ||
        serverNow <= 0 ||
        typeof truncated !== 'boolean' ||
        (truncated && ads.length !== 500)))
  )
    throw Error('Invalid feed');
  const seen = new Set();
  for (const ad of ads) {
    if (
      !validFields(ad) ||
      !validId(ad.id) ||
      seen.has(ad.id) ||
      Object.keys(ad).some((k) => !fields.includes(k)) ||
      typeof ad.title !== 'string' ||
      ad.title.length < 5 ||
      ad.title.length > 90 ||
      typeof ad.body !== 'string' ||
      ad.body.length < 25 ||
      ad.body.length > 1200 ||
      !Number.isSafeInteger(ad.created) ||
      !Number.isSafeInteger(ad.expires) ||
      ad.created < 0 ||
      ad.expires <= ad.created ||
      ad.expires > 8640000000000
    )
      throw Error('Invalid advert');
    seen.add(ad.id);
  }
  return {
    ads,
    legacy,
    serverNow: legacy ? Date.now() / 1000 : serverNow,
    truncated: truncated ?? false,
    tick,
  };
}
export const fresh = (feed, tick = performance.now()) =>
  Boolean(feed && tick >= feed.tick && tick - feed.tick < 60000);
export function live(feed, tick = performance.now()) {
  const now = feed.serverNow + Math.max(0, tick - feed.tick) / 1000;
  return feed.ads.filter((ad) => ad.expires > now);
}
export function scopeNote(feed) {
  if (!feed) return '';
  if (feed.truncated) return 'I checked the latest 500 adverts. There may be others.';
  if (feed.legacy) return 'Loaded adverts only. The feed does not confirm full coverage.';
  return 'Checked the current LetMallow feed. Availability can change.';
}
