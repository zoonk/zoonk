import "server-only";
import { sendTeacherAddressCode } from "@zoonk/auth/teacher-alone-emails";
import { changeSchool, mayChangeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { digestSecret } from "../access/seal";
import { type CodeFor, sendCode, sixDigitsSchema, tryCode } from "../access/sent-code";
import { keepSchoolEmail } from "./ask-admission";
import { isPublicAddress, schoolAddressSchema } from "./school-address";

type Typed = { email: string; schoolId: string };

/** The code opens this address for this space alone. */
const codeFor = ({ email, schoolId }: Typed): CodeFor => ({
  opens: schoolId,
  owner: digestSecret(`teacher-address:${email}`),
  what: "teacher-address",
});

type Refused = { reason: string; status: "refused" };

const refused = (reason: string): Refused => ({ reason, status: "refused" });

/** Whoever may change this space, and an address that says something of a school. */
async function readTyped(
  typed: Typed,
): Promise<
  { status: "ready"; typed: Typed } | Exclude<SchoolAnswer<unknown>, { status: "ready" }>
> {
  const { data: email } = schoolAddressSchema.safeParse(typed.email);

  if (!email) {
    return refused("unreadableEmail");
  }

  const read = { ...typed, email };
  const may = await mayChangeSchool(keepSchoolEmail, read);

  if (may.status !== "ready") {
    return may;
  }

  return isPublicAddress(email) ? refused("publicAddress") : { status: "ready", typed: read };
}

/** Sends a code to the address the teacher says they have at their school. */
export async function askSchoolEmailCode(typed: Typed): Promise<SchoolAnswer<object>> {
  const read = await readTyped(typed);

  if (read.status !== "ready") {
    return read;
  }

  const { email } = read.typed;

  const isSent = await sendCode(codeFor(read.typed), (code) =>
    sendTeacherAddressCode({ code, email }),
  );

  return isSent ? { data: {}, status: "ready" } : refused("tooManyEmails");
}

/** The right code proves the address, and only then is it kept. */
export async function proveSchoolEmail({
  code,
  ...typed
}: Typed & { code: string }): Promise<SchoolAnswer<object>> {
  const read = await readTyped(typed);

  if (read.status !== "ready") {
    return read;
  }

  if (!sixDigitsSchema.safeParse(code).success) {
    return refused("codeWrong");
  }

  const tried = await tryCode(codeFor(read.typed), code);

  return tried === "right"
    ? changeSchool(keepSchoolEmail, read.typed)
    : refused(tried === "gone" ? "codeGone" : "codeWrong");
}
