import "server-only";
import { randomUUID } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { isCountryCode } from "@zoonk/utils/countries";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type StaffSessionRefusal } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { writeZoonkHistory } from "../access/history";
import { systemDb } from "../access/system-db";
import { findAddress } from "../company/open-company";
import { oweMessages } from "../messages/owe-message";
import { openStay } from "../people/stays";

const MAX_NAME = 80;

const newCompanySchema = z.strictObject({
  country: z.string().refine((code) => isCountryCode(code)),
  language: z.enum(SUPPORTED_LOCALES),
  name: z.string().trim().min(1).max(MAX_NAME),
  ownerEmail: z.email().transform((email) => email.toLowerCase()),
  ownerName: z.string().trim().min(1).max(MAX_NAME),
  requestId: uuidSchema().nullable(),
  timeZone: z.string().refine((zone) => isValidTimeZone(zone)),
});

export type OpenedTeamsCompany =
  | StaffSessionRefusal
  | StaffWriteHold
  | { organizationId: string; status: "opened" }
  | { status: "invalid" };

/**
 * For a company that never signed up and agreed with our team. Whoever will run it gets an invitation, with
 * the account it needs, and never sees a card once the plan is given.
 */
export async function openTeamsCompany({
  approval,
  sent,
}: {
  approval?: PasskeyAssertion;
  sent: unknown;
}): Promise<OpenedTeamsCompany> {
  const { data } = newCompanySchema.safeParse(sent);

  if (!data) {
    return { status: "invalid" };
  }

  const gate = await approveStaffWrite({ approval, write: { ...data, kind: "openTeamsCompany" } });

  if (gate.status !== "ready") {
    return gate;
  }

  const { country, language, name, ownerEmail, ownerName, requestId, timeZone } = data;

  return db.transaction(async (tx) => {
    const now = new Date();
    const organizationId = randomUUID();
    const address = await findAddress(tx, { domain: null, name });

    await tx
      .insert(tables.organizations)
      .values({ id: organizationId, kind: "teams", name, slug: `teams-${organizationId}` });

    if (requestId) {
      const count =
        (
          await tx
            .update(tables.organizationContracts)
            .set({ organizationId })
            .where(
              matching.organizationContracts({
                id: requestId,
                organizationId: { isNull: true },
                product: "teams",
                state: "asked",
              }),
            )
        ).rowCount ?? 0;

      if (count === 0) {
        throw new Error("The request this company answers was already settled");
      }
    }

    const client = systemDb(tx, organizationId);

    await client
      .insert(tables.teamsCompanies)
      .values({ address, country, languages: [language], timeZone });

    const owner = foundRow(
      await client
        .insert(tables.teamsPeople)
        .values({ approvedAt: now, email: ownerEmail, name: ownerName, role: "owns" })
        .returning(),
    );

    await openStay(tx, { now, organizationId, personId: owner.id });

    // From nobody at the company, which is how the message knows it's from us.
    await oweMessages(tx, { about: organizationId, kind: "invite", personIds: [owner.id] });

    await writeZoonkHistory(tx, {
      entry: { after: { name }, before: null, what: "openCompany" },
      organizationId,
    });

    return { organizationId, status: "opened" as const };
  });
}
