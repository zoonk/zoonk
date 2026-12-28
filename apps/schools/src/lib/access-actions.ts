"use server";

import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { exportHistory } from "@zoonk/core/schools/history/see-history";
import { emailFamilies, emailInvitations } from "@zoonk/core/schools/invitations/email-invitations";
import { inviteFamilies, inviteStaff } from "@zoonk/core/schools/invitations/invite";
import {
  inviteWhoAsked,
  inviteWhoAskedInput,
} from "@zoonk/core/schools/invitations/invite-who-asked";
import { closeJoinAsk } from "@zoonk/core/schools/invitations/join-asks";
import { changeSignInSettings } from "@zoonk/core/schools/keys/sign-in-settings";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import { dropRole, saveRole } from "@zoonk/core/schools/roles/school-roles";
import { endRole, giveRole, leaveStaff } from "@zoonk/core/schools/roles/staff-roles";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { runChange } from "./run-change";

export async function saveRoleAction(sent: Unchecked<z.input<typeof saveRole.input>>) {
  return runChange(saveRole, sent);
}

export async function dropRoleAction(sent: Unchecked<z.input<typeof dropRole.input>>) {
  return runChange(dropRole, sent);
}

export async function endRoleAction(sent: Unchecked<z.input<typeof endRole.input>>) {
  return runChange(endRole, sent);
}

export async function leaveStaffAction(sent: Unchecked<z.input<typeof leaveStaff.input>>) {
  return runChange(leaveStaff, sent);
}

export async function exportHistoryAction(sent: Unchecked<z.input<typeof exportHistory.input>>) {
  return runChange(exportHistory, sent);
}

export async function inviteStaffAction(sent: Unchecked<z.input<typeof inviteStaff.input>>) {
  return runChange(inviteStaff, sent);
}

export async function inviteFamiliesAction(sent: Unchecked<z.input<typeof inviteFamilies.input>>) {
  return runChange(inviteFamilies, sent);
}

export async function changeSignInSettingsAction(
  sent: Unchecked<z.input<typeof changeSignInSettings.input>>,
) {
  return runChange(changeSignInSettings, sent);
}

/** People of the school by any part of their name, for a role that's given to or for one. */
export async function findPeopleAction(
  schoolId: Unchecked<string>,
  kind: Unchecked<"staff" | "students">,
  query: Unchecked<string>,
) {
  if (!isUuid(schoolId) || typeof query !== "string" || (kind !== "staff" && kind !== "students")) {
    return [];
  }

  // A teacher whose child goes to the school is in its records already, and is one person.
  const kinds = kind === "staff" ? (["staff", "families"] as const) : [kind];

  const found = await Promise.all(
    kinds.map((one) => getPeople({ kind: one, query, schoolId, skip: 0 })),
  );

  const people = found.flatMap((answer) => (answer.status === "ready" ? answer.data.people : []));

  return people.filter(({ id }, index) => people.findIndex((one) => one.id === id) === index);
}

const MOST_EMAILS = 400;
const toEmailSchema = z.strictObject({ email: z.email(), personId: uuidSchema() });

const emailsSchema = z.strictObject({
  people: z.array(toEmailSchema).min(1).max(MOST_EMAILS),
  schoolId: uuidSchema(),
});

export async function emailInvitationsAction(sent: Unchecked<z.input<typeof emailsSchema>>) {
  const parsed = emailsSchema.safeParse(sent);
  const mine = parsed.success ? await getMySchools() : null;
  const school = mine?.schools.find(({ id }) => parsed.success && id === parsed.data.schoolId);

  return parsed.success && school
    ? emailInvitations({ ...parsed.data, school: school.name })
    : { status: "notFound" as const };
}

const classFamiliesSchema = z.strictObject({
  classId: uuidSchema(),
  personIds: z.array(uuidSchema()).min(1).max(MOST_EMAILS),
});

/** Emails the adults of a class their way in. */
export async function emailFamiliesAction(sent: Unchecked<z.input<typeof classFamiliesSchema>>) {
  const parsed = classFamiliesSchema.safeParse(sent);
  return parsed.success ? emailFamilies(parsed.data) : { status: "invalid" as const };
}

export async function inviteWhoAskedAction(sent: Unchecked<z.input<typeof inviteWhoAskedInput>>) {
  const parsed = inviteWhoAskedInput.safeParse(sent);
  return parsed.success ? inviteWhoAsked(parsed.data) : { status: "invalid" as const };
}

export async function closeJoinAskAction(sent: Unchecked<z.input<typeof closeJoinAsk.input>>) {
  return runChange(closeJoinAsk, sent);
}

const giveJobSchema = z.strictObject({
  email: z.email().nullable(),
  /** The form's own, so sent again after a lost answer it goes on with the person it added. */
  key: uuidSchema(),
  role: giveRole.input,
});

/** Gives somebody their role here and, with an email, their invitation in the same press. */
export async function giveJobAction(sent: Unchecked<z.input<typeof giveJobSchema>>) {
  const parsed = giveJobSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "invalid" as const };
  }

  const { email, key, role } = parsed.data;
  const given = await changeSchool(giveRole, role, { key });

  if (given.status !== "ready") {
    return given;
  }

  return email === null
    ? { data: { sent: 0, unsent: [] }, status: "ready" as const }
    : emailInvitationsAction({
        people: [{ email, personId: given.data.personId }],
        schoolId: role.schoolId,
      });
}

const agreementSchema = z.strictObject({
  email: z.email(),
  name: z.string().trim().min(1),
  schoolId: uuidSchema(),
});

/** Whoever can say yes for a school joins it as its principal, and finds the agreement on their Today. */
export async function sendAgreementAction(sent: Unchecked<z.input<typeof agreementSchema>>) {
  const parsed = agreementSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "invalid" as const };
  }

  const { email, name, schoolId } = parsed.data;
  const [givenName = "", ...rest] = name.split(/\s+/u);

  const given = await changeSchool(
    giveRole,
    {
      role: "principal",
      schoolId,
      studentId: null,
      who: { familyName: rest.join(" "), givenName },
    },
    // Sent again the same day, it's the same person.
    { key: getHashedUuid(JSON.stringify([schoolId, name, email, toIsoDay(new Date())])) },
  );

  return given.status === "ready"
    ? emailInvitationsAction({ people: [{ email, personId: given.data.personId }], schoolId })
    : given;
}
