const { handleUpload } = require('@vercel/blob/client');
const { readJsonBody, ADMIN_SECRET } = require('../../lib/auth');
const { isVideo } = require('../../lib/media');
const { addFile } = require('../../lib/blob-index');

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];
const MAX_SIZE = 10 * 1024 * 1024; // 10 MB
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'];
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100 MB

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    const body = await readJsonBody(req);
    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let secret = null;
        if (clientPayload) {
          try {
            const parsed = JSON.parse(clientPayload);
            secret = parsed.secret || null;
          } catch {}
        }
        const isGallery = pathname.startsWith('gallery/');
        const isGuest = pathname.startsWith('guest/') || pathname.startsWith('thumbs/guest/');
        if (!isGallery && !isGuest) {
          throw new Error('Invalid pathname prefix');
        }
        if (isGallery && secret !== ADMIN_SECRET) {
          throw new Error('Unauthorized');
        }
        // Videos only for guests, only straight under guest/
        const video = pathname.startsWith('guest/') && isVideo(pathname);
        return {
          allowedContentTypes: video ? VIDEO_TYPES : ALLOWED_TYPES,
          maximumSizeInBytes: video ? MAX_VIDEO_SIZE : MAX_SIZE,
          addRandomSuffix: false,
          tokenPayload: JSON.stringify({ kind: isGallery ? 'gallery' : 'guest' }),
        };
      },
      onUploadCompleted: async ({ blob }) => {
        await addFile(blob);
      },
    });
    return res.status(200).json(jsonResponse);
  } catch (err) {
    console.error('blob upload error', err);
    return res.status(400).json({ error: err.message || 'Upload error' });
  }
};
