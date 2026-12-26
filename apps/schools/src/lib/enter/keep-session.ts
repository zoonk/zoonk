import "server-only";
import { SCHOOL_SESSION_COOKIE } from "@zoonk/core/schools/sessions/school-session-token";
import { cookies } from "next/headers";

/** A child's or a family's token goes in a cookie no script reads, and never in an answer. */
export async function keepSession({
  endsAt,
  token,
}: {
  endsAt: Date;
  token: string;
}): Promise<void> {
  const jar = await cookies();

  jar.set(SCHOOL_SESSION_COOKIE, token, {
    expires: endsAt,
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });
}
