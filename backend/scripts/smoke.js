// End-to-end check against a running, seeded stack: node scripts/smoke.js [apiBaseUrl]
const API = process.argv[2] || 'http://localhost:5000/api/v1';
// 8x8 brown PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFElEQVR4nGOclufGgA0wYRUdtBIABqMBWjZ+ESQAAAAASUVORK5CYII=', 'base64');

async function call(method, path, { token, json, form } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(json && { 'Content-Type': 'application/json' }) },
    body: form || (json && JSON.stringify(json)),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${body.message}`);
  return body.data;
}

const withImage = (fields) => {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  form.append('image', new Blob([PNG], { type: 'image/png' }), 'smoke.png');
  return form;
};

(async () => {
  const citizen = (await call('POST', '/auth/login', { json: { phone: '+919876543210', password: 'citizen123' } })).accessToken;
  const officer = (await call('POST', '/auth/login', { json: { phone: '+919876543211', password: 'authority123' } })).accessToken;
  console.log('ok  sign in');

  const { result } = await call('POST', '/ai/classify', { token: citizen, form: withImage({}) });
  if (!result.disposal) throw new Error('no disposal advice returned');
  console.log(`ok  photo classified as ${result.label}, advice: ${result.disposal.bin}`);

  const { complaint } = await call('POST', '/complaints', {
    token: citizen,
    form: withImage({ issue_type: 'overflowing_bin', lat: '18.5206', lng: '73.8571', description: 'smoke test' }),
  });
  console.log('ok  complaint submitted');

  const { hotspots } = await call('POST', '/ai/hotspots/refresh', { token: officer, json: { days: 7 } });
  console.log(`ok  ${hotspots.length} hotspot(s) detected`);

  await call('PUT', `/complaints/${complaint._id}/status`, { token: officer, json: { status: 'resolved' } });
  const { summary } = await call('GET', '/reports/dashboard', { token: officer });
  console.log(`ok  complaint resolved, resolution rate ${summary.resolution_rate}%`);
  console.log('Smoke test passed.');
})().catch((err) => {
  console.error(`Smoke test failed: ${err.message}`);
  process.exit(1);
});
