import { tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { getFullName } from "../day/shown-name";
import { LEADER_ROLES } from "../roles/leaders";
import { liveRole } from "../roles/role-rules";
import { readAround } from "./around-town";
import { byName } from "./list-town-schools";
import { readTownLine } from "./town-line";

/** How long Today still says that a school said no. */
const NO_SHOWN_DAYS = 30;

const wayInSchema = z.object({ email: z.string().nullable(), name: z.string() });

const outputSchema = z.object({
  /** Schools somebody else opened, waiting for their yes, and the ones that just said no. */
  asks: z.array(
    z.object({ askedAt: z.iso.datetime(), id: z.string(), name: z.string(), saidNo: z.boolean() }),
  ),
  /** Where our team is with whoever answers for the town. Only a confirmed town adds schools. */
  confirmed: z.enum(["checking", "needed", "yes"]),
  hasSchools: z.boolean(),
  /** Its schools nobody signed in to yet, by name. */
  waiting: z.array(
    z.object({
      /** Somebody who found it and says they work there. */
      asked: wayInSchema.nullable(),
      color: z.string().nullable(),
      crestUrl: z.string().nullable(),
      id: z.string(),
      invited: wayInSchema.extend({ until: z.iso.datetime().nullable() }).nullable(),
      name: z.string(),
      /** The official line somebody opened on their own meanwhile, which the town can ask. */
      openedApart: z.string().nullable(),
    }),
  ),
});

export type TownStart = z.output<typeof outputSchema>;

/** What a town's office still has to do so each of its schools works: be confirmed, ask, invite. */
export const seeTownStart = defineSchoolList({
  area: "schools",
  complete: async (start, { schoolId }) => {
    const { accounts, asks, hasAgreement, schools } = await readAround(schoolId);
    const since = new Date(Date.now() - NO_SHOWN_DAYS * MS_PER_DAY);

    return {
      ...start,
      asks: asks
        // One that left wasn't asked by anybody, and an old no is only said where the school would be asked again.
        .filter(({ askedByName, refusedAt }) => askedByName && (!refusedAt || refusedAt > since))
        .map(({ askedAt, id, refusedAt, school }) => ({
          askedAt: askedAt.toISOString(),
          id,
          name: school.officialSchool?.name ?? school.name,
          saidNo: refusedAt !== null,
        })),
      confirmed: start.confirmed === "needed" && hasAgreement ? "checking" : start.confirmed,
      waiting: start.waiting.map((one) => {
        const around = schools.find(({ id }) => id === one.id);
        const account = accounts.find(({ id }) => id === around?.joinAskedById);
        const line = around?.officialSchool;

        const isApart =
          line && readTownLine({ asks, schools: line.schools, townId: schoolId }).ask !== null;

        return {
          ...one,
          asked: account
            ? { email: account.email, name: account.name.trim() || account.email }
            : null,
          openedApart: isApart ? line.id : null,
        };
      }),
    };
  },
  from: ({ schoolId }) => ({ town: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema().describe("The town's") }),
  name: "seeTownStart",
  output: outputSchema,
  run: async ({ now, reach, schools, wholeIds }, { schoolId: townId }) => {
    const inside = schools.filter(({ id }) => id !== townId && wholeIds.includes(id));

    const begun = await reach.schoolPeople
      .select({ schoolId: tables.schoolPeople.schoolId }, { logins: true })
      .groupBy(tables.schoolPeople.schoolId);

    const waiting = inside.filter(({ id }) => !begun.some(({ schoolId }) => schoolId === id));

    const leaders = await reach.schoolPeople.findMany({
      orderBy: { createdAt: "asc" },
      where: {
        mergedIntoId: { isNull: true },
        roles: { ...liveRole(now), role: LEADER_ROLES.school },
        schoolId: { in: waiting.map(({ id }) => id) },
      },
      with: {
        contacts: {
          columns: { address: true },
          where: { channel: "email", stoppedAt: { isNull: true } },
        },
        keys: {
          columns: { endsAt: true },
          where: {
            endsAt: { gt: now },
            kind: "invitation",
            stoppedAt: { isNull: true },
            usedAt: { isNull: true },
          },
        },
      },
    });

    return {
      asks: [],
      confirmed: schools.find(({ id }) => id === townId)?.isConfirmed
        ? ("yes" as const)
        : ("needed" as const),
      hasSchools: inside.length > 0,
      waiting: waiting
        .map(({ color, crestUrl, id, name }) => {
          const leader = leaders.find(({ schoolId }) => schoolId === id);

          return {
            asked: null,
            color,
            crestUrl,
            id,
            invited: leader
              ? {
                  email: leader.contacts[0]?.address ?? null,
                  name: getFullName(leader),
                  until: leader.keys[0]?.endsAt?.toISOString() ?? null,
                }
              : null,
            name,
            openedApart: null,
          };
        })
        .toSorted(byName),
    };
  },
});
