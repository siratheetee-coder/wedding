// Shared helpers for guest uploads (photos + videos)
const VIDEO_EXT = /\.(mp4|mov|m4v|webm)$/i;
const isVideo = (name) => VIDEO_EXT.test(name || '');
// Photos and their thumbnails share a base name; video thumbnails are <base>.jpg
const baseName = (pathname) => (pathname || '').split('/').pop().replace(/\.\w+$/, '');
module.exports = { isVideo, baseName, VIDEO_EXT };
