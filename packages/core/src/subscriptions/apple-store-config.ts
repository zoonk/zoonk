import {
  AppStoreServerAPIClient,
  Environment,
  SignedDataVerifier,
} from "@apple/app-store-server-library";
import { z } from "zod";
import { AppleSubscriptionError } from "./apple-subscription-error";
import { APPLE_ROOT_CERTIFICATES } from "./resources/apple-root-certificates";

export type AppleSubscriptionEnvironment = "production" | "sandbox" | "xcode";

type SignedDataKind = "notification" | "transaction";

const recordSchema = z.record(z.string(), z.unknown());

function getBundleId() {
  return process.env.APPLE_IAP_BUNDLE_ID?.trim() || "com.zoonk";
}

function getXcodeBundleId() {
  return process.env.APPLE_IAP_XCODE_BUNDLE_ID?.trim() || "com.zoonk.dev";
}

function getUnverifiedPayload(signedData: string) {
  const payload = signedData.split(".")[1];

  if (!payload) {
    throw new AppleSubscriptionError("invalidTransaction");
  }

  try {
    return getRecord(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
  } catch (error) {
    throw new AppleSubscriptionError("invalidTransaction", { cause: error });
  }
}

function getRecord(value: unknown) {
  const result = recordSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** Unverified metadata selects the environment only; the selected Apple verifier must authenticate every claim. */
function getClaimedEnvironment({ kind, signedData }: { kind: SignedDataKind; signedData: string }) {
  const payload = getUnverifiedPayload(signedData);

  const metadata =
    kind === "transaction"
      ? payload
      : (getRecord(payload?.data) ?? getRecord(payload?.summary) ?? getRecord(payload?.appData));

  switch (metadata?.environment) {
    case Environment.PRODUCTION:
      return Environment.PRODUCTION;
    case Environment.SANDBOX:
      return Environment.SANDBOX;
    case Environment.XCODE:
      return Environment.XCODE;
    default:
      throw new AppleSubscriptionError("invalidTransaction");
  }
}

function getProductionAppId() {
  const value = process.env.APPLE_IAP_APP_ID?.trim();
  const appId = value ? Number(value) : Number.NaN;

  if (!Number.isSafeInteger(appId) || appId <= 0) {
    throw new AppleSubscriptionError("configuration");
  }

  return appId;
}

function assertXcodeTransactionsAllowed() {
  const isTestRuntime = process.env.NODE_ENV !== "production" || process.env.E2E_TESTING === "true";

  if (!isTestRuntime || process.env.APPLE_IAP_ALLOW_XCODE_TRANSACTIONS !== "true") {
    throw new AppleSubscriptionError("invalidTransaction");
  }
}

/** Live verification requires revocation and app-identity checks; Xcode remains behind the non-production gate. */
function createVerifier(environment: Environment) {
  if (environment === Environment.XCODE) {
    assertXcodeTransactionsAllowed();

    return new SignedDataVerifier(
      APPLE_ROOT_CERTIFICATES,
      false,
      Environment.XCODE,
      getXcodeBundleId(),
    );
  }

  return new SignedDataVerifier(
    APPLE_ROOT_CERTIFICATES,
    true,
    environment,
    getBundleId(),
    environment === Environment.PRODUCTION ? getProductionAppId() : undefined,
  );
}

export function getSignedDataVerifier({
  kind,
  signedData,
}: {
  kind: SignedDataKind;
  signedData: string;
}) {
  const environment = getClaimedEnvironment({ kind, signedData });
  return { environment, verifier: createVerifier(environment) };
}

function getServerConfiguration() {
  const issuerId = process.env.APPLE_IAP_ISSUER_ID?.trim();
  const keyId = process.env.APPLE_IAP_KEY_ID?.trim();
  const privateKey = process.env.APPLE_IAP_PRIVATE_KEY?.trim();

  if (!issuerId || !keyId || !privateKey) {
    throw new AppleSubscriptionError("configuration");
  }

  return { issuerId, keyId, privateKey: privateKey.replaceAll(String.raw`\n`, "\n") };
}

/** Xcode has no App Store Server API state; live environments must use Apple as the current-chain authority. */
export function getAppStoreServerClient(environment: Environment) {
  if (environment === Environment.XCODE) {
    return null;
  }

  const configuration = getServerConfiguration();

  return new AppStoreServerAPIClient(
    configuration.privateKey,
    configuration.keyId,
    configuration.issuerId,
    getBundleId(),
    environment,
  );
}

export function normalizeAppleEnvironment(
  environment: Environment | string | undefined,
): AppleSubscriptionEnvironment {
  if (environment === Environment.PRODUCTION) {
    return "production";
  }

  if (environment === Environment.SANDBOX) {
    return "sandbox";
  }

  if (environment === Environment.XCODE) {
    assertXcodeTransactionsAllowed();
    return "xcode";
  }

  throw new AppleSubscriptionError("invalidTransaction");
}
