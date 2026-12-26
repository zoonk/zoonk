import "server-only";
import { type SignInClass, findSignInClass } from "@zoonk/core/schools/keys/sign-in-student";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { cookies } from "next/headers";
import { DEVICE_CLASSES_COOKIE } from "./device-classes-cookie";

/** A cart of tablets goes from room to room. */
const MOST_CLASSES = 8;
const DAYS_KEPT = 200;

async function readCodes(): Promise<string[]> {
  const jar = await cookies();
  return jar.get(DEVICE_CLASSES_COOKIE)?.value.split(".").filter(Boolean) ?? [];
}

/** What a class that shares this device sees before anyone signs in. A code that stopped is gone. */
export async function getDeviceClasses(): Promise<{ classes: SignInClass[]; hasLeft: boolean }> {
  const codes = await readCodes();
  const found = await Promise.all(codes.map((code) => findSignInClass(code)));
  const classes = found.filter((known) => known !== null && known !== "schoolLeft");
  return { classes, hasLeft: classes.length === 0 && found.includes("schoolLeft") };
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

  jar.set(DEVICE_CLASSES_COOKIE, next.join("."), {
    expires: new Date(Date.now() + DAYS_KEPT * MS_PER_DAY),
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: true,
  });
}
