import "server-only";
import { endEverySession, endSchoolSession } from "@zoonk/core/schools/sessions/end-school-session";
import { SCHOOL_SESSION_COOKIE } from "@zoonk/core/schools/sessions/school-session-token";
import { cookies } from "next/headers";

/** Ends a child's or a family's session on this device, for whoever is next. */
export async function endSession(): Promise<{ status: "left" }> {
  await endSchoolSession();
  const jar = await cookies();
  jar.delete({ name: SCHOOL_SESSION_COOKIE, path: "/", secure: true });
  return { status: "left" };
}

/** Ends every session of whoever asks, on every device. Nobody's left when none was theirs. */
export async function endSessionsEverywhere(): Promise<{ status: "left" }> {
  await endEverySession();
  return { status: "left" };
}
