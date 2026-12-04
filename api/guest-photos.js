const { list } = require('@vercel/blob');
const fs = require('fs');
const path = require('path');

function listStaticGuestUploads() {
  const dir = path.join(process.cwd(), 'uploads', 'guest');
  try {
    return fs.readdirSync(dir)
      .filter((f) => /\.(jpg|jpeg|png|webp|gif)$/i.test(f))
      .map((f) => ({
        url: `/uploads/guest/${f}`,
        uploadedAt: fs.statSync(path.join(dir, f)).mtimeMs,
      }));
  } catch {
    return [];
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    let blobItems = [];
    const thumbByName = {};
    try {
      const [main, thumbs] = await Promise.all([
        list({ prefix: 'guest/', limit: 1000 }),
        list({ prefix: 'thumbs/guest/', limit: 1000 }).catch(() => ({ blobs: [] })),
      ]);
      thumbs.blobs.forEach((b) => { thumbByName[b.pathname.split('/').pop()] = b.url; });
      blobItems = main.blobs.map((b) => ({
        url: b.url,
        thumb: thumbByName[b.pathname.split('/').pop()] || null,
        uploadedAt: new Date(b.uploadedAt).getTime(),
      }));
    } catch (e) {
      console.warn('blob list failed', e?.message);
    }
    const sorted = [...blobItems, ...listStaticGuestUploads()]
      .sort((a, b) => b.uploadedAt - a.uploadedAt);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      photos: sorted.map((x) => x.url),
      items: sorted.map((x) => ({ url: x.url, thumb: x.thumb || null })),
    });
  } catch (err) {
    console.error('guest-photos list error', err);
    return res.status(200).json({ photos: [] });
  }
};
