import { auth } from "@zoonk/auth";
import { db, foundRow } from "@zoonk/db";

/**
 * Signs in the owner of a mailbox the caller has just proved with a code of its own, and answers with
 * the new session's id. It goes through the sign-in every emailed code uses, so a ban, a new account,
 * a guest's progress and the session's cookie are handled there and nowhere else.
 */
export async function signInProvenEmail({
  email,
  headers,
}: {
  email: string;
  headers: Headers;
}): Promise<string> {
  const otp = await auth.api.createVerificationOTP({ body: { email, type: "sign-in" } });
  const { token } = await auth.api.signInEmailOTP({ body: { email, otp }, headers });

  const { id } = foundRow(
    await db.query.sessions.findFirst({ columns: { id: true }, where: { token } }),
  );

  return id;
}
