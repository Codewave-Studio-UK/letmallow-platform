import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import test from 'node:test';
import {mapArea, mapAreas} from '../public/market/rental-map.mjs';
import {landing} from '../public/market/shell.mjs';

test('area map groups public adverts at supported place centres only', () => {
  const bristol = {id: 'first', area: 'Clifton, Bristol'};
  const unmapped = {id: 'second', area: 'London Road'};
  assert.equal(mapArea('Yr Wyddgrug'), undefined);
  assert.equal(mapArea(unmapped.area), undefined);
  assert.equal(mapArea('Ynys Môn'), 'anglesey');
  assert.equal(mapArea('Caerdydd'), 'cardiff');
  const result = mapAreas({area: 'Bristol'}, [bristol, unmapped]);
  assert.deepEqual(result.map(group => group.place.id), ['bristol']);
  assert.deepEqual(result[0].adverts, [bristol]);
  assert.equal(mapAreas({area: 'Swansea'}, []).length, 0);
  assert.equal(mapAreas({area: ''}, []).length, 6);
});

for (const [letting, photo] of [[false, 'daylight-lounge'], [true, 'garden-double']]) {
  test(`${letting ? 'landlord' : 'renter'} landing prioritises a responsive HD photograph and defers the map`, async () => {
    const html = landing(letting);
    const src = '/market/photos/' + photo;
    assert.match(html, /class="hero-image" width="1280" height="853" alt=""[^>]+fetchpriority="high"/);
    assert.ok(html.includes(`src="${src}.webp"`));
    assert.ok(html.includes(`srcset="${src}-640.webp 640w, ${src}.webp 1280w"`));
    assert.match(html, /london-480\.webp[^>]+loading="lazy"/);
    assert.doesNotMatch(html, /brand\/terraces|england-wales\.svg|rental-map\.mjs/);
    for (const path of new Set(html.match(/\/market\/[\w/.-]+\.webp/g))) {
      assert.ok((await stat(new URL('../public' + path, import.meta.url))).size > 0, path);
    }

    // The lossy WebP's VP8 frame stores two little-endian 14-bit dimensions.
    const checkSize = async (variant, width, height) => {
      const data = await readFile(new URL('../public' + src + variant + '.webp', import.meta.url));
      assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8 ');
      assert.equal(data.readUInt16LE(26) & 0x3fff, width);
      assert.equal(data.readUInt16LE(28) & 0x3fff, height);
      return data.length;
    };
    const mobileBytes = await checkSize('-640', 640, 426);
    const fullBytes = await checkSize('', 1280, 853);
    assert.ok(mobileBytes < fullBytes / 2);
  });
}
