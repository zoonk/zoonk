import { db, eq, foundRow, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { headers } from "next/headers";
import { expect, vi } from "vitest";
import { mockAdminSession } from "../../../_test-utils/mock-session";
import { type signInStaffWithPasskey, withApproval } from "../../../_test-utils/staff-approval";
import { signOutOfSchool } from "../../_test-utils/sign-in";
import { type TeacherAlone } from "../../_test-utils/teacher-alone";
import { ready } from "../../_test-utils/test-school";
import { changeSchool } from "../../access/run-school-capability";
import { makeClassCards } from "../../keys/class-keys";
import { signInWithCard } from "../../keys/sign-in-student";
import { SCHOOL_SESSION_HEADER } from "../../sessions/school-session-token";
import { settleAdmission, stopAdmission } from "../../staff/settle-admission";
import { ADMISSION_VERSIONS } from "../admission-version";
import { nameColleague, sayWhereYouTeach } from "../ask-admission";
import { askSchoolEmailCode, proveSchoolEmail } from "../prove-school-email";
import { askToLetStudentsIn } from "../write-to-colleague";

type AgreedVersion = Parameters<typeof askToLetStudentsIn>[0]["version"];

export type Staff = Awaited<ReturnType<typeof signInStaffWithPasskey>>;

export const mailsTo = (address: string) =>
  vi.mocked(sendEmail).mock.calls.flatMap(([mail]) => (mail.to === address ? [mail] : []));

export const codeTo = (address: string) =>
  /\b\d{6}\b/u.exec(mailsTo(address).at(-1)?.htmlBody ?? "")?.[0] ?? "";

export const wrongFor = (code: string) => (code === "111111" ? "222222" : "111111");

/** What the colleague's own email holds after the `#`. */
function linkTo(address: string): string {
  const body = mailsTo(address).at(-1)?.htmlBody ?? "";
  return /href="[^"]*colleague#(?<link>[^"]+)"/u.exec(body)?.groups?.link ?? "";
}

export const teamMails = () => mailsTo("hello@zoonk.com").map(({ subject }) => subject);

export async function readAdmission(schoolId: string) {
  return db.query.schoolAdmissions
    .findFirst({ orderBy: { createdAt: "desc" }, where: { schoolId } })
    .then(foundRow);
}

/** Every question answered but the last. */
export async function fillIn({ address, schoolId }: TeacherAlone, colleague = address("rita")) {
  await ready(
    changeSchool(sayWhereYouTeach, {
      place: { from: "typed", name: "Riverbend School", town: "Alder, OR" },
      schoolId,
    }),
  );

  const email = address("teresa");
  await ready(askSchoolEmailCode({ email, schoolId }));
  await ready(proveSchoolEmail({ code: codeTo(email), email, schoolId }));

  await ready(changeSchool(nameColleague, { email: colleague, name: "Rita Bloom", schoolId }));
}

export const agree = (
  { schoolId }: TeacherAlone,
  version: AgreedVersion = ADMISSION_VERSIONS.students,
) => askToLetStudentsIn({ name: "Teresa Orr", schoolId, version });

/** The colleague's link, once the teacher agreed. */
export async function askColleague(alone: TeacherAlone, version?: AgreedVersion) {
  await fillIn(alone);

  await expect(agree(alone, version)).resolves.toMatchObject({ data: { isSent: true } });

  return linkTo(alone.address("rita"));
}

export function settle(staff: Staff, admissionId: string, isApproved = true) {
  mockAdminSession(staff.user.id);

  return withApproval(staff.key, (approval) =>
    settleAdmission({ admissionId, approval, isApproved, note: "Called the school" }),
  );
}

export function stop(staff: Staff, admissionId: string) {
  mockAdminSession(staff.user.id);

  return withApproval(staff.key, (approval) =>
    stopAdmission({ admissionId, approval, note: "They left the school" }),
  );
}

/** A student's device, in with their card. */
export async function enterWithCard({ classId, schoolId, signIn }: TeacherAlone, className = "8A") {
  await signIn();

  const { cards, classCode } = await ready(
    changeSchool(makeClassCards, { classId: classId(className) }),
  );

  const link = cards[0]?.link ?? "";
  signOutOfSchool();
  const { session } = await signInWithCard({ isSharedDevice: true, link });

  if (session.status !== "ready") {
    throw new Error(`The card didn't open: ${session.status} at ${schoolId}`);
  }

  const { token } = session;

  return {
    cards,
    classCode,
    comeBack: () => {
      signOutOfSchool();
      vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));
    },
    link,
  };
}

export const countSessions = (schoolId: string) =>
  db.$count(tables.schoolSessions, eq(tables.schoolSessions.schoolId, schoolId));
