import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type CompanyDb } from "../../access/company-db";
import { notThere } from "../../access/teams-answer";
import { readThing } from "../../giving/give";
import { type PathThing } from "../path-contract";

type Checking = { db: CompanyDb; organizationId: string; tx: TransactionClient };

/** For a row somebody writes now. One that names whoever left since can still be given: their lead does that part. */
export async function checkWho(
  db: Pick<CompanyDb, "workThere">,
  things: readonly PathThing[],
): Promise<void> {
  const named = things.flatMap((thing) =>
    "who" in thing && thing.who?.kind === "person" ? thing.who.personId : [],
  );

  if (!(await db.workThere(named))) {
    notThere();
  }
}

export async function checkThings(checking: Checking, things: readonly PathThing[]): Promise<void> {
  await Promise.all(
    things.map(async (thing) => {
      if (thing.kind === "learn" && thing.trainingId) {
        await readThing(checking, { kind: "training", trainingId: thing.trainingId });
      }

      if (thing.kind === "practice" && thing.situationId) {
        await readThing(checking, { kind: "situation", situationId: thing.situationId });
      }
    }),
  );
}
