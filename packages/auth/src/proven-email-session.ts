import { auth } from "@zoonk/auth";
import { db, foundRow } from "@zoonk/db";

/**
 * Signs in the owner of a mailbox the caller has just proved in a way of its own. It goes through the
 * sign-in every emailed code uses, so a ban, a new account, a guest's progress and the session's cookie
 * are handled there and nowhere else.
 */
export async function signInProvenEmail({
  email,
  headers,
  name,
}: {
  email: string;
  headers: Headers;
  /** What a new account is called, when the caller knows it. */
  name?: string;
}): Promise<{ sessionId: string; userId: string }> {
  const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });

  const { token, user } = await auth.api.signInEmailOTP({ body: { email, name, otp }, headers });

  const { id } = foundRow(
    await db.query.sessions.findFirst({ columns: { id: true }, where: { token } }),
  );

  return { sessionId: id, userId: user.id };
}
