const { del } = require('@vercel/blob');
const { redis, KEYS } = require('../../lib/redis');
const { isAdmin } = require('../../lib/auth');
const { listFiles, removeFiles } = require('../../lib/blob-index');

module.exports = async (req, res) => {
  if (req.method !== 'DELETE') {
    res.setHeader('Allow', 'DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const filename = req.query?.filename ||
      decodeURIComponent(new URL(req.url, `http://${req.headers.host || 'x'}`).pathname.split('/').pop());
    if (!filename) return res.status(400).json({ error: 'filename required' });
    const match = (await listFiles()).find((b) => b.pathname === `gallery/${filename}`);
    if (match) {
      await del(match.url);
      await removeFiles([match.pathname]);
    }
    const likes = (await redis.get(KEYS.likes)) || {};
    if (likes[filename] !== undefined) {
      delete likes[filename];
      await redis.set(KEYS.likes, likes);
    }
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error('delete photo error', err);
    return res.status(500).json({ error: 'Internal error' });
  }
};
