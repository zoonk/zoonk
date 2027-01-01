import { type TownSchools } from "@zoonk/core/schools/town/get-town";

type Counted = Pick<TownSchools["schools"][number], "here" | "lateAt" | "students">;

/** Whether some class of a school that has classes today hasn't said who's here. A school that takes none never is. */
export function isSoFar({ here, lateAt, students }: Counted): boolean {
  return here ? students !== null && here.of < students : lateAt !== null;
}
