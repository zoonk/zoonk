import { getAndroidApps } from "@zoonk/utils/android-apps";

const HANDLE_ALL_URLS = "delegate_permission/common.handle_all_urls";

/**
 * The links that open in the native apps instead of the browser, in any locale: a plan someone
 * shared, a public mind map, a map shared by link and the learner's own map. Everything else stays
 * on the web until the apps have a place for it. Every installed version obeys this list at once,
 * and one that can't place a link shows nothing, so a path joins it only when the oldest version we
 * keep (`oldest`) opens it: people's (`/@*`) and companies' pages wait for that, and a company's
 * public course pages (those under `/c/`) stay out. Apple's `apple-app-site-association` and Android's
 * `assetlinks.json` read paths the same way.
 */
export const APP_LINK_COMPONENTS = [
  "/plan-link/*",
  "/map/*",
  // A share code is 16 characters, and the learner's map is a UUID, so `/mind-maps/study` stays.
  "/m/????????????????",
  "/mind-maps/????????-????-????-????-????????????",
].flatMap((path) => [{ "/": path }, { "/": `/*${path}` }]);

/**
 * Apple sign-in's return on Android (the API's `/auth/apple/android` redirects there). The Auth Tab
 * catches it itself; a browser without Auth Tab hands it to the app as an App Link.
 */
const ANDROID_APPLE_RETURN = { "/": "/auth/apple" };

/**
 * Android's Digital Asset Links, verified by each app's signing fingerprints. An app without
 * fingerprints is left out. Android 15 and later open only these paths; earlier versions use the
 * app's manifest.
 */
export function getAndroidAssetLinks() {
  return getAndroidApps()
    .filter((app) => app.fingerprints.length > 0)
    .map((app) => ({
      relation: [HANDLE_ALL_URLS],
      relation_extensions: {
        [HANDLE_ALL_URLS]: {
          dynamic_app_link_components: [...APP_LINK_COMPONENTS, ANDROID_APPLE_RETURN],
        },
      },
      target: {
        namespace: "android_app",
        package_name: app.packageName,
        sha256_cert_fingerprints: app.fingerprints,
      },
    }));
}
