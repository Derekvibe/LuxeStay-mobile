import type { ExpoConfig, ConfigContext } from 'expo/config';

/**
 * White-label build settings. Each hotel's app is built with its own name,
 * store identifiers and icon colour, e.g.
 *   APP_NAME="Seaside Hotel" APP_ID=com.seasidehotel.app APP_SCHEME=seaside npx eas build
 * Everything else (colours, logo, currency, menu…) is loaded at runtime from the API.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const name = process.env.APP_NAME ?? config.name ?? 'Hotel';
  const id = process.env.APP_ID ?? 'com.luxestay.app';
  const scheme = process.env.APP_SCHEME ?? (typeof config.scheme === 'string' ? config.scheme : 'hotel');
  const color = process.env.APP_PRIMARY_COLOR ?? '#1B2A4A';
  return {
    ...config,
    name,
    slug: process.env.APP_SLUG ?? config.slug ?? 'hotel',
    scheme,
    ios: { ...config.ios, bundleIdentifier: id },
    android: {
      ...config.android,
      package: id,
      adaptiveIcon: { ...config.android?.adaptiveIcon, backgroundColor: color },
    },
  };
};
