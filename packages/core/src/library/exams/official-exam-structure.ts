import { examStructureSchema } from "./blueprint-contract";

export function readOfficialExamStructure(value: unknown) {
  return examStructureSchema.safeParse(value).data;
}
