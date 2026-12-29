import { getAndroidApps } from "@zoonk/utils/android-apps";

const SHA256_HEX = /^[\da-f]{64}$/iu;

function toApkKeyHashOrigin(fingerprint: string): string {
  const hex = fingerprint.replaceAll(":", "");

  if (!SHA256_HEX.test(hex)) {
    throw new Error(`This Android signing fingerprint isn't a SHA-256 digest: ${fingerprint}`);
  }

  return `android:apk-key-hash:${Buffer.from(hex, "hex").toString("base64url")}`;
}

/** What Credential Manager signs as the origin of a request from our Android apps. */
export function getAndroidAppOrigins(): string[] {
  return getAndroidApps()
    .flatMap((app) => app.fingerprints)
    .map((fingerprint) => toApkKeyHashOrigin(fingerprint));
}
