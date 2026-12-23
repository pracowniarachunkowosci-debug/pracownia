// Distinguish the primary conversion request from the companion DoubleClick
// request in Edge. A page view or gtag.config must never count as conversion.
module.exports = function adsRequest(url) {
  if (url.searchParams.get('en') !== 'conversion') return null;
  if (url.hostname === 'www.googleadservices.com' && /^\/pagead\/conversion\/\d+\/?$/.test(url.pathname)) return 'conversion';
  if (url.hostname === 'www.google.com' && /^\/pagead\/1p-conversion\/\d+\/?$/.test(url.pathname)) return '1p-conversion';
  if (url.hostname === 'googleads.g.doubleclick.net' && /^\/pagead\/viewthroughconversion\/\d+\/?$/.test(url.pathname)) return 'companion';
  return null;
};
