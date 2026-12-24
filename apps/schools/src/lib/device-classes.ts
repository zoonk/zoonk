import "server-only";
import { type SignInClass, findSignInClass } from "@zoonk/core/schools/keys/sign-in-student";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { cookies } from "next/headers";

/** The codes of the classes that share this device, the last one used first. */
const COOKIE = "__Host-zoonk-school-classes";
/** A cart of tablets goes from room to room. */
const MOST_CLASSES = 8;
const DAYS_KEPT = 200;

async function readCodes(): Promise<string[]> {
  const jar = await cookies();
  return jar.get(COOKIE)?.value.split(".").filter(Boolean) ?? [];
}

/** What a class that shares this device sees before anyone signs in. A code that stopped is gone. */
export async function getDeviceClasses(): Promise<SignInClass[]> {
  const codes = await readCodes();
  const found = await Promise.all(codes.map((code) => findSignInClass(code)));
  return found.filter((known) => known !== null);
}

export async function hasDeviceClasses(): Promise<boolean> {
  const codes = await readCodes();
  return codes.length > 0;
}

export async function isDeviceOf(code: string): Promise<boolean> {
  const codes = await readCodes();
  return codes.includes(code);
}

export async function rememberClass(code: string): Promise<void> {
  const [codes, jar] = await Promise.all([readCodes(), cookies()]);
  const next = [code, ...codes.filter((known) => known !== code)].slice(0, MOST_CLASSES);

  jar.set(COOKIE, next.join("."), {
    expires: new Date(Date.now() + DAYS_KEPT * MS_PER_DAY),
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });
}
