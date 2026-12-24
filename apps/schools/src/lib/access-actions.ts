"use server";

import { exportHistory } from "@zoonk/core/schools/history/see-history";
import { emailInvitations } from "@zoonk/core/schools/invitations/email-invitations";
import { getJoinAsks } from "@zoonk/core/schools/invitations/get-join-asks";
import { inviteFamilies, inviteStaff } from "@zoonk/core/schools/invitations/invite";
import { closeJoinAsk, takeInWhoAsked } from "@zoonk/core/schools/invitations/join-asks";
import { changeSignInSettings } from "@zoonk/core/schools/keys/sign-in-settings";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import { dropRole, saveRole } from "@zoonk/core/schools/roles/school-roles";
import { endRole, giveRole } from "@zoonk/core/schools/roles/staff-roles";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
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

export async function giveRoleAction(sent: Unchecked<z.input<typeof giveRole.input>>) {
  return runChange(giveRole, sent);
}

export async function endRoleAction(sent: Unchecked<z.input<typeof endRole.input>>) {
  return runChange(endRole, sent);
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

  const found = await getPeople({ kind, query, schoolId, skip: 0 });
  return found.status === "ready" ? found.data.people : [];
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

const answerSchema = z.strictObject({
  askId: uuidSchema(),
  /** Null for somebody the school lists already, who keeps the job they have. */
  job: z.strictObject({ classId: uuidSchema().nullable(), role: z.string() }).nullable(),
  schoolId: uuidSchema(),
});

/**
 * Takes in whoever asked, and emails the invitation to the address of the account that asked: neither comes
 * from the page. When the email fails, they wait among the staff to invite.
 */
export async function inviteWhoAskedAction(sent: Unchecked<z.input<typeof answerSchema>>) {
  const parsed = answerSchema.safeParse(sent);

  if (!parsed.success) {
    return { status: "invalid" as const };
  }

  const { askId, job, schoolId } = parsed.data;
  const [asks, mine] = await Promise.all([getJoinAsks({ schoolId }), getMySchools()]);
  const ask = asks.find(({ id }) => id === askId);
  const school = mine?.schools.find(({ id }) => id === schoolId);

  if (!ask || !school || (!job && !ask.known)) {
    return { reason: "answered", status: "refused" as const };
  }

  const [givenName = "", ...rest] = ask.name.split(/\s+/u);

  const taken =
    job || !ask.known
      ? await runChange(takeInWhoAsked, {
          askId,
          classId: job?.classId ?? null,
          role: job?.role ?? "",
          schoolId,
          studentId: null,
          who: { familyName: rest.join(" "), givenName },
        })
      : await runChange(closeJoinAsk, { askId, isClosed: true, schoolId });

  if (taken.status !== "ready") {
    return taken;
  }

  const personId = "personId" in taken.data ? taken.data.personId : ask.known?.personId;

  const mailed = await emailInvitations({
    people: personId ? [{ email: ask.email, personId }] : [],
    school: school.name,
    schoolId,
  });

  return {
    data: { sent: mailed.status === "ready" && mailed.data.unsent.length === 0 },
    status: "ready" as const,
  };
}

export async function closeJoinAskAction(sent: Unchecked<z.input<typeof closeJoinAsk.input>>) {
  return runChange(closeJoinAsk, sent);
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

  const given = await runChange(giveRole, {
    classId: null,
    role: "principal",
    schoolId,
    studentId: null,
    who: { familyName: rest.join(" "), givenName },
  });

  return given.status === "ready"
    ? emailInvitationsAction({ people: [{ email, personId: given.data.personId }], schoolId })
    : given;
}
