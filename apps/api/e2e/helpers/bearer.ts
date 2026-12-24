import { request } from "@playwright/test";
import { found, prisma } from "@zoonk/db";
import { z } from "zod";
import {
  passkeyFixture,
  signApproval,
} from "../../../../packages/auth/src/passkeys/_test-utils/passkey-authenticator";
import { guestSessionResponseSchema } from "../../src/lib/openapi/schemas/guests";
import { createAuthenticatedApiContext } from "./auth";
import { readBody } from "./response";

const CREATED = 201;

function createBearerContext({ baseURL, token }: { baseURL: string; token: string }) {
  return request.newContext({ baseURL, extraHTTPHeaders: { Authorization: `Bearer ${token}` } });
}

export async function createBearerLearner({
  baseURL,
  prefix,
}: {
  baseURL: string;
  prefix: string;
}) {
  const { apiContext, token, user } = await createAuthenticatedApiContext({ baseURL, prefix });
  await apiContext.dispose();

  return { api: await createBearerContext({ baseURL, token }), userId: user.id };
}

const APPROVAL_REQUIRED = 428;

const approvalRequiredSchema = z.object({
  options: z.object({ challenge: z.string(), rpId: z.string() }),
});

/**
 * Staff with a passkey, and their high-impact writes sent as Admin sends them: once for the
 * challenge, then again with their passkey's signature.
 */
export async function createBearerStaff({ baseURL, prefix }: { baseURL: string; prefix: string }) {
  const { apiContext, token, user } = await createAuthenticatedApiContext({ baseURL, prefix });

  const [key] = await Promise.all([
    passkeyFixture(user.id),
    found(prisma.orm.public.User.where({ id: user.id }).updateAll({ role: "admin" })),
    apiContext.dispose(),
  ]);

  const api = await createBearerContext({ baseURL, token });

  async function postApproved(path: string, data: Record<string, unknown> = {}) {
    const first = await api.post(path, { data });

    if (first.status() !== APPROVAL_REQUIRED) {
      return first;
    }

    const { options } = approvalRequiredSchema.parse(await first.json());
    const approval = signApproval({ challenge: options.challenge, key, rpId: options.rpId });

    return api.post(path, { data: { ...data, approval } });
  }

  return { api, postApproved };
}

export async function createGuest(baseURL: string) {
  const anonymous = await request.newContext({ baseURL });

  const { token } = await readBody({
    response: await anonymous.post("/v1/guests"),
    schema: guestSessionResponseSchema,
    status: CREATED,
  });

  await anonymous.dispose();

  const [guestApi, user] = await Promise.all([
    createBearerContext({ baseURL, token }),
    prisma.orm.public.User.where((row) =>
      row.sessions.some((session) => session.token.eq(token)),
    ).firstOrThrow(),
  ]);

  return { guestApi, token, userId: user.id };
}
