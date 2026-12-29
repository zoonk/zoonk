import { getAndroidApps } from "@zoonk/utils/android-apps";

/**
 * Tells Android which apps may use this address's passkeys. Google asks for both relations, and a
 * password manager may check either (https://developer.android.com/identity/credential-manager/prerequisites).
 * The apps claim no link here, so `handle_all_urls` opens none in them.
 */
export function GET() {
  return Response.json(
    getAndroidApps()
      .filter((app) => app.fingerprints.length > 0)
      .map((app) => ({
        relation: [
          "delegate_permission/common.handle_all_urls",
          "delegate_permission/common.get_login_creds",
        ],
        target: {
          namespace: "android_app",
          package_name: app.packageName,
          sha256_cert_fingerprints: app.fingerprints,
        },
      })),
  );
}
