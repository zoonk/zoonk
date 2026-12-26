import { randomUUID } from "node:crypto";
import { auth } from "@zoonk/auth";
import {
  createGuestSession,
  createEmailSignInCode,
  createEmailCodeSession,
  sampleMailbox,
} from "@zoonk/auth/native-sessions";
import { db, foundRow, tables, sample } from "@zoonk/db";
import { buildPath } from "./path";
import { burst } from "./stress";

async function signup(request: Request) {
  const requestURL = request.url;
  const headers = new Headers({ origin: new URL(requestURL).origin });
  const email = randomUUID() + "@zoonk.test";
  const guest = await createGuestSession({ requestURL, headers });
  headers.set("authorization", "Bearer " + guest.token);
  const before = await auth.api.getSession({ headers });
  if (!before?.user.isAnonymous) throw Error("No guest");
  const mark = await db
    .insert(tables.feedback)
    .values({ message: "sample", userId: before.user.id })
    .returning()
    .then(foundRow);
  const mailbox = new Map<string, string>();
  await sampleMailbox.run(mailbox, () => createEmailSignInCode({ email, headers, requestURL }));
  const code = mailbox.get(email);
  if (!code) throw Error("No sample mail");
  const count = { calls: 0, active: 0, peak: 0, updates: 0 };
  const at = performance.now();
  const { token } = await sample.run(count, () =>
    createEmailCodeSession({ code, email, headers, requestURL }),
  );
  const ms = performance.now() - at;
  const user = foundRow(await db.query.users.findFirst({ where: { email } }));
  const moved = await db.query.feedback.findFirst({ where: { id: mark.id } });
  const old = await db.query.users.findFirst({ where: { id: before.user.id } });
  if (old || moved?.userId !== user.id) throw Error("Transfer failed");
  return { signup: { ...count, ms }, token, ...(await buildPath(user.id)) };
}

export async function POST(request: Request) {
  const url = new URL(process.env.DATABASE_URL!);
  if (
    process.env.VERCEL_ENV !== "preview" ||
    url.pathname !== "/tx_sample" ||
    !url.hostname.includes("-pooler.") ||
    process.env.ZOONK_NO_AI_SPEND !== "1"
  )
    return new Response(null, { status: 404 });
  const region = process.env.VERCEL_REGION;
  const kind = new URL(request.url).searchParams.get("kind");
  if (kind === "stress") return Response.json({ region, results: await burst() });
  if (kind === "ping")
    return Response.json({
      region,
      pipeline: globalThis.zoonkDatabase?.pool.options.pipeline ?? false,
    });
  return Response.json({ region, ...(await signup(request)) });
}
