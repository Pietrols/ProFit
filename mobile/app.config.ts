import type { ConfigContext, ExpoConfig } from 'expo/config';

// app.json holds the static config; this file adds what depends on environment variables.
//
// The Google sign-in plugin is only needed for iOS, and it refuses to run without the reversed
// iOS client ID. Android needs only the Web client ID, which the app reads at runtime. So the plugin
// is added once EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME is set (see docs/GOOGLE_SIGN_IN.md).
//
// A build for the store must talk to a real server over HTTPS and must not carry developer settings.
// Stopping here is cheaper than finding out from testers.
function checkRelease() {
  if (process.env.EAS_BUILD_PROFILE !== 'production') return;
  const problems = [
    /^https:\/\/[^/]+\/?$/.test(process.env.EXPO_PUBLIC_API_URL ?? '')
      ? null
      : 'EXPO_PUBLIC_API_URL must be the https:// address of the server',
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
      ? null
      : 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID is missing',
    process.env.EXPO_PUBLIC_DEV_LOGIN === 'true' ? 'EXPO_PUBLIC_DEV_LOGIN must be off' : null,
  ].filter(Boolean);
  if (problems.length)
    throw new Error(`This release build is not set up (docs/RELEASE.md): ${problems.join('; ')}.`);
}

export default ({ config }: ConfigContext): ExpoConfig => {
  checkRelease();
  const iosUrlScheme = process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME;
  const plugins: ExpoConfig['plugins'] = [...(config.plugins ?? [])];
  if (iosUrlScheme) plugins.push(['react-native-nitro-google-signin', { iosUrlScheme }]);
  return { ...config, name: config.name ?? 'ProFit', slug: config.slug ?? 'profit', plugins };
};
