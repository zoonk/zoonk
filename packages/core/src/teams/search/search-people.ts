import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { findPeopleByName } from "../people/_utils/find-by-name";
import { personLookSchema } from "../people/person-look-contract";
import { pickFew, searchInput } from "./search-contract";

export const searchPeople = defineTeamsRead({
  input: searchInput,
  name: "searchPeople",
  needs: "leads",
  output: z.array(z.object({ id: uuidSchema(), look: personLookSchema, name: z.string() })),
  reach: "people",
  run: async ({ db }, { search }) => {
    const found = pickFew(await findPeopleByName(db, search));
    const lookOf = await db.findLooks(found.map(({ id }) => id));
    return found.map((person) => ({ ...person, look: lookOf(person.id) }));
  },
  tool: false,
});
