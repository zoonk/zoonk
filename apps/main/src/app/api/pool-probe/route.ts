import { createHmac } from "node:crypto";
import { auth } from "@zoonk/auth";
import { db } from "@zoonk/db";

type Probe = { fresh: () => Promise<{ connect: number; first: number; warm: number }> };

/** Times new connections from inside a function. The preview is behind Vercel's own protection. */
export async function GET() {
  await db.query.users.findFirst({ columns: { id: true } });
  const { poolProbe } = globalThis as unknown as { poolProbe: Probe };
  const runs = [];

  for (let index = 0; index < 30; index += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- One at a time, like a request.
    runs.push(await poolProbe.fresh());
  }

  return Response.json({ region: process.env.VERCEL_REGION, runs });
}

/** Signs in an invented learner the seed wrote (`@zoonk.test` only). */
export async function POST(request: Request) {
  const { email } = (await request.json()) as { email: string };

  if (!email.endsWith("@zoonk.test") || process.env.VERCEL_ENV !== "preview") {
    return new Response(null, { status: 404 });
  }

  const context = await auth.$context;
  const user = await db.query.users.findFirst({ where: { email } });

  if (!user) {
    return new Response(null, { status: 404 });
  }

  const session = await context.internalAdapter.createSession(user.id);
  const signature = createHmac("sha256", context.secret).update(session.token).digest("base64");

  return Response.json({
    cookie: `${context.authCookies.sessionToken.name}=${encodeURIComponent(`${session.token}.${signature}`)}`,
  });
}
