import "server-only";
import { CURRENT_SCHOOL_COOKIE } from "@zoonk/core/schools/schools/my-schools";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { cookies } from "next/headers";

const DAYS_KEPT = 365;

/** Whose lists and menu come first from now on. It never says who may see them. */
export async function rememberSchool(schoolId: string): Promise<void> {
  const jar = await cookies();

  jar.set(CURRENT_SCHOOL_COOKIE, schoolId, {
    expires: new Date(Date.now() + DAYS_KEPT * MS_PER_DAY),
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });
}
