const normalizeHost = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/:\d+$/, '');

const BASE_DOMAIN = normalizeHost(
  process.env.NEXT_PUBLIC_LMS_BASE_DOMAIN || 'localhost'
);

const STOREFRONT_PROTOCOL = String(
  process.env.NEXT_PUBLIC_LMS_STOREFRONT_PROTOCOL ||
    (BASE_DOMAIN === 'localhost' ? 'http' : 'https')
).replace(/:$/, '');

const STOREFRONT_PORT =
  process.env.NEXT_PUBLIC_LMS_STOREFRONT_PORT ??
  (BASE_DOMAIN === 'localhost' ? '3002' : '');

export const getStorefrontUrl = (lms) => {
  const verifiedCustomDomain = Array.isArray(lms?.customDomains)
    ? lms.customDomains.find(Boolean)
    : '';
  const customHost = normalizeHost(verifiedCustomDomain);
  const port = STOREFRONT_PORT ? `:${STOREFRONT_PORT}` : '';

  if (customHost) {
    return `${STOREFRONT_PROTOCOL}://${customHost}${port}`;
  }

  const subdomain = normalizeHost(lms?.subdomain || lms?.domain);
  if (!subdomain) {
    return null;
  }

  const hostname = subdomain.includes('.')
    ? subdomain
    : `${subdomain}.${BASE_DOMAIN}`;
  return `${STOREFRONT_PROTOCOL}://${hostname}${port}`;
};
