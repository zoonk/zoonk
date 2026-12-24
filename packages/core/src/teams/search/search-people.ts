import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { findPeopleByName } from "../people/_utils/find-by-name";
import { pickFew, searchInput } from "./search-contract";

/** The people whose page this person can open, by name. */
export const searchPeople = defineTeamsRead({
  input: searchInput,
  name: "searchPeople",
  needs: "leads",
  output: z.array(z.object({ id: uuidSchema(), name: z.string() })),
  reach: "people",
  run: async ({ db }, { search }) => pickFew(await findPeopleByName(db, search)),
  tool: false,
});
