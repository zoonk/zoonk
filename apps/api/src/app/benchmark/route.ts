import { createHmac } from "node:crypto";
import { auth } from "@zoonk/auth";
import { db } from "@zoonk/db";

export async function POST(request: Request) {
  if (
    process.env.VERCEL_TARGET_ENV !== "preview" ||
    !process.env.DATABASE_URL?.includes("/cold_reads?")
  ) {
    return new Response(null, { status: 404 });
  }
  const email = request.headers.has("x-exam") ? "v2-exam@zoonk.test" : "v2-language@zoonk.test";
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
