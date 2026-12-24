import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type CompanyDb } from "../../access/company-db";
import { notThere } from "../../access/teams-answer";
import { readThing } from "../../giving/give";
import { type PathThing } from "../path-contract";

type Checking = { db: CompanyDb; organizationId: string; tx: TransactionClient };

/** What each row names is the company's and ready, by the same rule as anything given. */
export async function checkThings(checking: Checking, things: readonly PathThing[]): Promise<void> {
  const named = things.flatMap((thing) =>
    "who" in thing && thing.who?.kind === "person" ? thing.who.personId : [],
  );

  const ids = [...new Set(named)];

  const found = ids.length > 0 ? await checking.db.names.count({ where: { id: { in: ids } } }) : 0;

  if (found !== ids.length) {
    notThere();
  }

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
