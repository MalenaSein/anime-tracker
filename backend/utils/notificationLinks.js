const { isValidHttpsUrl } = require('./validation');

const DEFAULT_APP_URL = 'https://malenasein.github.io/anime-tracker/';
const DEFAULT_FALLBACK_LINK = '?view=calendar';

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

function resolveFallbackUrl(fallbackLink) {
  const link = String(fallbackLink || DEFAULT_FALLBACK_LINK).trim();
  if (/^https?:\/\//i.test(link)) return link;
  return `${getAppBaseUrl()}${link.replace(/^\/+/, '')}`;
}

function buildNotificationLinks(streamingUrl, fallbackLink = DEFAULT_FALLBACK_LINK) {
  const fallbackUrl = resolveFallbackUrl(fallbackLink);
  const targetUrl = isValidHttpsUrl(streamingUrl)
    ? streamingUrl.trim()
    : String(fallbackLink || DEFAULT_FALLBACK_LINK).trim();
  return { targetUrl, fallbackUrl };
}

module.exports = { buildNotificationLinks, getAppBaseUrl };
