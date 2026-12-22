const fs = require('fs');
const path = require('path');
const { isVideo, baseName } = require('../lib/media');
const { listFiles } = require('../lib/blob-index');

function listStaticGuestUploads() {
  const dir = path.join(process.cwd(), 'uploads', 'guest');
  try {
    return fs.readdirSync(dir)
      .filter((f) => /\.(jpg|jpeg|png|webp|gif|mp4|mov|m4v|webm)$/i.test(f))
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
      const files = await listFiles();
      files.filter((b) => b.pathname.startsWith('thumbs/guest/')).forEach((b) => { thumbByName[baseName(b.pathname)] = b.url; });
      blobItems = files.filter((b) => b.pathname.startsWith('guest/')).map((b) => ({
        url: b.url,
        thumb: thumbByName[baseName(b.pathname)] || null,
        uploadedAt: b.uploadedAt,
      }));
    } catch (e) {
      console.warn('blob list failed', e?.message);
    }
    const sorted = [...blobItems, ...listStaticGuestUploads()]
      .sort((a, b) => b.uploadedAt - a.uploadedAt);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({
      // `photos` stays image-only for older consumers (main page slideshow)
      photos: sorted.filter((x) => !isVideo(x.url)).map((x) => x.url),
      items: sorted.map((x) => ({
        url: x.url,
        thumb: x.thumb || null,
        type: isVideo(x.url) ? 'video' : 'image',
      })),
    });
  } catch (err) {
    console.error('guest-photos list error', err);
    return res.status(200).json({ photos: [] });
  }
};
