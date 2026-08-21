import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const baseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const outputDir = process.argv[2];

if (!baseUrl || !secretKey || !outputDir) {
  throw new Error(
    'Usage: SUPABASE_URL=... SUPABASE_SECRET_KEY=... node backup-supabase-storage.mjs OUTPUT_DIR',
  );
}

const headers = {
  apikey: secretKey,
  Authorization: `Bearer ${secretKey}`,
};

async function request(urlPath, init = {}) {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}${urlPath}`, {
    ...init,
    headers: { ...headers, ...init.headers },
  });
  if (!response.ok) {
    throw new Error(`${init.method ?? 'GET'} ${urlPath} failed with ${response.status}`);
  }
  return response;
}

function safeSegment(value) {
  if (!value || value === '.' || value === '..' || value.includes('/') || value.includes('\\')) {
    throw new Error(`Unsafe Storage path segment: ${value}`);
  }
  return value;
}

async function listFolder(bucketId, prefix = '') {
  const entries = [];
  for (let offset = 0; ; offset += 1000) {
    const response = await request(`/storage/v1/object/list/${encodeURIComponent(bucketId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prefix,
        limit: 1000,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      }),
    });
    const page = await response.json();
    entries.push(...page);
    if (page.length < 1000) break;
  }
  return entries;
}

async function downloadFolder(bucketId, prefix = '') {
  const entries = await listFolder(bucketId, prefix);
  for (const entry of entries) {
    const name = safeSegment(entry.name);
    const objectPath = prefix ? `${prefix}/${name}` : name;
    if (!entry.id && !entry.metadata) {
      await downloadFolder(bucketId, objectPath);
      continue;
    }

    const response = await request(
      `/storage/v1/object/authenticated/${encodeURIComponent(bucketId)}/${objectPath
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`,
    );
    const destination = path.join(
      outputDir,
      safeSegment(bucketId),
      ...objectPath.split('/').map(safeSegment),
    );
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, Buffer.from(await response.arrayBuffer()));
  }
}

await mkdir(outputDir, { recursive: true });
const bucketsResponse = await request('/storage/v1/bucket');
const buckets = await bucketsResponse.json();

for (const bucket of buckets) {
  await downloadFolder(bucket.id);
}

await writeFile(
  path.join(outputDir, 'manifest.json'),
  `${JSON.stringify({ createdAt: new Date().toISOString(), buckets: buckets.map(({ id, name, public: isPublic }) => ({ id, name, public: isPublic })) }, null, 2)}\n`,
);
