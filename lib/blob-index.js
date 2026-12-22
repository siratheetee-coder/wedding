// Index of uploaded files, kept in Redis.
// Every Blob list() is a billed "advanced operation" (2k/month on Hobby), so page
// views must never call it. Uploads and deletes update the index directly; a full
// list() runs at most once per RESYNC_SECONDS to pick up anything that was missed.
const { list } = require('@vercel/blob');
const { redis } = require('./redis');

const INDEX = 'wedding:blobs';
const FRESH = 'wedding:blobs:fresh';
const LOCK = 'wedding:blobs:lock';
const RESYNC_SECONDS = 6 * 60 * 60;
const RETRY_SECONDS = 10 * 60; // also the back-off when Blob refuses the list

async function resync() {
  const startedAt = Date.now();
  const found = {};
  let cursor;
  do {
    const page = await list({ limit: 1000, cursor });
    page.blobs.forEach((b) => {
      found[b.pathname] = { url: b.url, uploadedAt: new Date(b.uploadedAt).getTime() };
    });
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  const known = (await redis.hgetall(INDEX)) || {};
  // Keep entries added while we were listing
  const gone = Object.keys(known).filter((p) => !found[p] && known[p].uploadedAt < startedAt - 60000);
  if (Object.keys(found).length) await redis.hset(INDEX, found);
  if (gone.length) await redis.hdel(INDEX, ...gone);
  await redis.set(FRESH, 1, { ex: RESYNC_SECONDS });
}

// Returns [{ pathname, url, uploadedAt }]
async function listFiles() {
  if (!(await redis.get(FRESH)) && (await redis.set(LOCK, 1, { nx: true, ex: RETRY_SECONDS }))) {
    try {
      await resync();
    } catch (e) {
      console.warn('blob resync failed, serving the saved index', e?.message);
    }
  }
  const known = (await redis.hgetall(INDEX)) || {};
  return Object.entries(known).map(([pathname, v]) => ({ pathname, ...v }));
}

const addFile = ({ pathname, url }) =>
  redis.hset(INDEX, { [pathname]: { url, uploadedAt: Date.now() } });

const removeFiles = (pathnames) => redis.hdel(INDEX, ...pathnames);

module.exports = { listFiles, addFile, removeFiles };
