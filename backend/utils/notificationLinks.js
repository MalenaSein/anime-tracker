const { isValidHttpsUrl } = require('./validation');

const DEFAULT_APP_URL = 'https://malenasein.github.io/anime-tracker/';

function getAppBaseUrl() {
  const raw = (process.env.PUBLIC_APP_URL || DEFAULT_APP_URL).trim();
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return DEFAULT_APP_URL;
    return raw.endsWith('/') ? raw : `${raw}/`;
  } catch {
    return DEFAULT_APP_URL;
  }
}

function buildNotificationLinks(animeId, streamingUrl) {
  const fallbackUrl = `${getAppBaseUrl()}?anime=${encodeURIComponent(animeId)}`;
  const targetUrl = isValidHttpsUrl(streamingUrl) ? streamingUrl.trim() : fallbackUrl;
  return { targetUrl, fallbackUrl };
}

module.exports = { buildNotificationLinks, getAppBaseUrl };
