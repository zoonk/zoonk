import { type listPeople } from "@zoonk/core/schools/people/list-people";
import { type z } from "zod";

export type ListedPeople = z.output<typeof listPeople.output>;
