import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chartImageUrl, readChartVisuals } from '../lib/chart-visuals.ts';
test('chart image resolution accepts only genuine Datawrapper chart hosts and IDs', () => {
  assert.equal(chartImageUrl('https://datawrapper.dwcdn.net/Ab123/2/'), 'https://datawrapper.dwcdn.net/Ab123/full.png');
  assert.equal(chartImageUrl('https://www.datawrapper.de/_/Ab123/'), 'https://datawrapper.dwcdn.net/Ab123/full.png');
  for (const url of ['https://datawrapper.dwcdn.net.evil.com/Ab123/', 'https://evil.com/_/Ab123/', 'http://127.0.0.1/Ab123/', 'https://datawrapper.dwcdn.net/Ab123extra/']) assert.equal(chartImageUrl(url), null);
});
test('chart reader refuses oversized responses and records unavailable coverage', async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => new Response('oversized', { headers: { 'content-type': 'image/png', 'content-length': '6000000' } });
    const result = await readChartVisuals(['https://datawrapper.dwcdn.net/Ab123/'], 'STUDENT SUBMISSION');
    assert.equal(result.parts.length, 0); assert.equal(result.sources[0].status, 'unavailable'); assert(result.sources[0].detail.includes('5 MB'));
  } finally { global.fetch = original; }
});
