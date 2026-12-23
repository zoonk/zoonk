import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../access/define-teams-capability";

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

/** What somebody is at a company, for the places their pages show and who they turn to. */
export const seeMyPlace = defineOwnRead({
  input: z.strictObject({}),
  name: "seeMyPlace",
  output: z.object({
    address: z.string(),
    buddy: namedSchema.nullable(),
    id: uuidSchema(),
    /** Whether they lead a team. */
    leads: z.boolean(),
    name: z.string(),
    role: z.enum(["learns", "writes", "runs", "owns"]),
  }),
  run: async ({ actor, db }) => {
    const [company, person] = await Promise.all([
      db.teamsCompany.findFirst(),
      db.teamsPerson.findFirst(),
    ]);

    const buddy = person?.buddyId
      ? await db.names.findFirst({ where: { id: person.buddyId } })
      : null;

    return {
      address: company?.address ?? "",
      buddy,
      id: actor.personId,
      leads: actor.leads.length > 0,
      name: actor.name,
      role: actor.role,
    };
  },
});
