import { randomUUID } from "node:crypto";
import { phoneHeaders } from "@/_test-utils/phone-headers";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import {
  signApproval,
  signRegistration,
} from "../../../../../../../packages/auth/src/passkeys/_test-utils/passkey-authenticator";
import { sendVerificationOTP } from "../../../../../../../packages/auth/src/plugins/otp";
import {
  type RestoreKeyAuthenticator,
  makeRestoreKey,
} from "../../../../../../../packages/auth/src/restore-keys/_test-utils/restore-key-authenticator";
import { POST as sendEmailCode } from "../../email-sign-in-codes/route";
import { POST as startSignIn } from "../../passkey-sign-in-attempts/route";
import { POST as signInWithEmailCode } from "../../sessions/email-code/route";
import { POST as signInWithPasskey } from "../../sessions/passkey/route";
import { DELETE as deletePasskey } from "./[passkeyId]/route";
import { POST as startAdding } from "./attempts/route";
import { POST as addPasskey, GET as listPasskeys } from "./route";

const { androidOrigin, iPhoneOrigin } = await vi.hoisted(async () => {
  const { makeSigningCertificate } =
    await import("../../../../../../../packages/auth/src/restore-keys/_test-utils/restore-key-authenticator");

  const certificate = makeSigningCertificate();
  process.env.ANDROID_RELEASE_CERT_FINGERPRINTS = certificate.fingerprint;

  const { PASSKEY_RP_ID } =
    await import("../../../../../../../packages/auth/src/passkeys/relying-party");

  return { androidOrigin: certificate.origin, iPhoneOrigin: `https://${PASSKEY_RP_ID}` };
});

/** Email delivery needs Next's request context. */
vi.mock("../../../../../../../packages/auth/src/plugins/otp", () => ({
  sendVerificationOTP: vi.fn(),
}));

vi.mock(
  "@zoonk/auth",
  async () => (await import("../../../../../../../packages/auth/src/_test-utils/app-auth")).appAuth,
);

type Options = { challenge: string };
type Attempt = { attemptToken: string; requestJson: string };
type Confirmation = { emailCodeWorks: boolean; requestJson: string | null };

function read<T>(json: string | null | undefined): T {
  return JSON.parse(json ?? "null") as T;
}

/** The app's requests, with its bearer when it has one. */
function phone(token?: string) {
  const requestHeaders = phoneHeaders(token ? { authorization: `Bearer ${token}` } : {});

  const request = (path: string, body?: unknown, method = "POST") => {
    vi.mocked(headers).mockResolvedValue(requestHeaders as Awaited<ReturnType<typeof headers>>);

    return new NextRequest(`http://localhost:9002/v1${path}`, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: requestHeaders,
      method,
    });
  };

  async function start(proof = {}) {
    const response = await startAdding(request("/me/passkeys/attempts", proof));
    const body: unknown = await response.json();
    return body as { attempt: Attempt | null; confirmation: Confirmation | null };
  }

  async function add({ attempt, key }: { attempt: Attempt | null; key: RestoreKeyAuthenticator }) {
    const { challenge } = read<Options>(attempt?.requestJson);

    return addPasskey(
      request("/me/passkeys", {
        attemptToken: attempt?.attemptToken,
        name: "iPhone",
        responseJson: JSON.stringify(signRegistration({ challenge, key, origin: iPhoneOrigin })),
      }),
    );
  }

  async function remove(passkeyId: string, proof = {}) {
    return deletePasskey(request(`/me/passkeys/${passkeyId}`, proof, "DELETE"), {
      params: Promise.resolve({ passkeyId }),
    });
  }

  async function logIn({ key, origin }: { key: RestoreKeyAuthenticator; origin: string }) {
    const started = await startSignIn(request("/passkey-sign-in-attempts"));
    const attempt = (await started.json()) as Attempt;
    const { challenge } = read<Options>(attempt.requestJson);

    return signInWithPasskey(
      request("/sessions/passkey", {
        attemptToken: attempt.attemptToken,
        responseJson: JSON.stringify(signApproval({ challenge, key, origin })),
      }),
    );
  }

  function list() {
    request("/me/passkeys", undefined, "GET");
    return listPasskeys();
  }

  async function emailCode(email: string) {
    await sendEmailCode(request("/email-sign-in-codes", { email }));
    const sent = vi.mocked(sendVerificationOTP).mock.calls.findLast(([to]) => to.email === email);
    return sent?.[0].otp ?? "";
  }

  return { add, emailCode, list, logIn, remove, request, start };
}

async function signUp() {
  const email = `app-passkey-${randomUUID()}@example.test`;
  const visitor = phone();
  const code = await visitor.emailCode(email);

  const response = await signInWithEmailCode(
    visitor.request("/sessions/email-code", { code, email }),
  );

  const { token } = (await response.json()) as { token: string };
  return { app: phone(token), email, token };
}

describe("passkeys in the iPhone and Android apps", () => {
  it("adds one as someone signs up, and logs them in with it on another phone", async () => {
    const { app } = await signUp();
    const key = makeRestoreKey();
    const { attempt, confirmation } = await app.start();

    expect(confirmation).toBeNull();
    await expect(app.add({ attempt, key })).resolves.toMatchObject({ status: 201 });

    const [here, elsewhere] = await Promise.all(
      [iPhoneOrigin, "https://not-zoonk.example"].map((origin) => phone().logIn({ key, origin })),
    );

    const onAndroid = await phone().logIn({ key, origin: androidOrigin });

    expect(here?.status).toBe(200);
    expect(elsewhere?.status).toBe(400);
    expect(onAndroid.status).toBe(200);

    const { token } = (await onAndroid.json()) as { token: string };
    const listed = await phone(token).list();

    await expect(listed.json()).resolves.toMatchObject({ passkeys: [{ name: "iPhone" }] });
  });

  it("changes nothing for a session alone, and one thing for each proof", async () => {
    const { app, email, token } = await signUp();
    const first = makeRestoreKey();
    const { attempt } = await app.start();
    await app.add({ attempt, key: first });

    await expect(app.start()).resolves.toMatchObject({
      attempt: null,
      confirmation: { emailCodeWorks: true },
    });

    await expect(app.add({ attempt, key: makeRestoreKey() })).resolves.toMatchObject({
      status: 400,
    });

    const { confirmation } = await app.start();
    const { challenge } = read<Options>(confirmation?.requestJson);

    const passkeyResponseJson = JSON.stringify(
      signApproval({ challenge, key: first, origin: iPhoneOrigin }),
    );

    const proved = await app.start({ passkeyResponseJson });

    await expect(
      app.add({ attempt: proved.attempt, key: makeRestoreKey() }),
    ).resolves.toMatchObject({ status: 201 });

    const { userId } = foundRow(await db.query.sessions.findFirst({ where: { token } }));
    const passkeys = await db.query.passkeys.findMany({ where: { userId } });
    const lost = passkeys.find((passkey) => passkey.credentialID === first.id);
    const passkeyId = lost?.id ?? "";

    const asked = await app.remove(passkeyId);

    await expect(asked.json()).resolves.toMatchObject({ confirmation: { emailCodeWorks: true } });

    const code = await app.emailCode(email);
    const wrong = await app.remove(passkeyId, { emailCode: code === "000000" ? "1" : "000000" });

    expect(wrong.status).toBe(400);

    const deleted = await app.remove(passkeyId, { emailCode: code });

    await expect(deleted.json()).resolves.toStrictEqual({
      confirmation: null,
      deletedPasskey: { credentialId: first.id, rpId: new URL(iPhoneOrigin).hostname },
    });

    const refused = await phone().logIn({ key: first, origin: iPhoneOrigin });

    expect(refused.status).toBe(401);

    await expect(refused.json()).resolves.toMatchObject({ error: { code: "PASSKEY_NOT_FOUND" } });

    await expect(db.$count(tables.passkeys, eq(tables.passkeys.userId, userId))).resolves.toBe(1);
  });
});
