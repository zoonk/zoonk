import { isDeepStrictEqual } from "node:util";
import {
  type Filter,
  type MemoryFact,
  type MemoryOrigin,
  type TransactionClient,
  and,
  jsonAt,
  or,
} from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { claimAssistInWrite } from "../../../entitlements/claim-usage";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { forgetExampleLines } from "../../../memory/_utils/forget-example-lines";
import { LEARNER_CONFIDENCE } from "../../../memory/_utils/memory-candidates";
import { type ProfileAnswerInput } from "../profile-question-contract";
import { toProfileFacts } from "../profile-statements";

export async function replaceProfileFacts({
  tx,
  userId,
  input,
  locale,
  viewer,
  existing,
  origin = "said",
}: {
  tx: TransactionClient;
  userId: string;
  input: ProfileAnswerInput;
  locale: SupportedLocale;
  viewer: EntitlementViewer | null;
  existing: MemoryFact[];
  origin?: MemoryOrigin;
}): Promise<boolean> {
  const desired = toProfileFacts({ ...input, locale });

  const matches = (fact: MemoryFact, next: (typeof desired)[number]) =>
    fact.statement === next.statement && isDeepStrictEqual(fact.profileAnswer, next.profileAnswer);

  const kept = existing
    .filter((fact) => desired.some((next) => matches(fact, next)))
    .map((fact) => fact.id);

  const added = desired.filter((next) => !existing.some((fact) => matches(fact, next)));

  const questionFacts: Filter<"MemoryFact"> = (fact, tools) =>
    and(
      jsonAt(tools, fact.sourceRef, ["kind"]).eq("profile"),
      jsonAt(tools, fact.sourceRef, ["id"]).eq(input.question),
      fact.userId.eq(userId),
    );

  await tx.orm.public.MemoryFact.where((row, tools) =>
    and(
      questionFacts(row, tools),
      or(row.status.eq("active"), and(row.deletedAt.isNull(), row.status.eq("superseded"))),
      row.id.notIn(kept),
    ),
  ).updateAndCount({ deletedAt: new Date(), status: "superseded" });

  // A newer profile answer closes earlier Memory undos without moving existing purge dates.
  await tx.orm.public.MemoryFact.where((row, tools) =>
    and(questionFacts(row, tools), row.status.in(["deleted", "superseded"])),
  ).updateAndCount({ status: "superseded", supersededById: null });

  const created = await tx.orm.public.MemoryFact.createAll(
    added.map((fact) => ({
      ...fact,
      confidence: LEARNER_CONFIDENCE,
      origin,
      sourceRef: { id: input.question, kind: "profile" },
      userId,
    })),
  );

  const checked: typeof created = [];

  for (const fact of created.filter((item) => item.sensitive)) {
    // oxlint-disable-next-line no-await-in-loop -- Each claim must see the preceding claim in this transaction.
    const check = viewer ? await claimAssistInWrite({ transaction: tx, viewer }) : null;

    if (check?.status === "allowed") {
      checked.push(fact);
    }
  }

  if (checked.length > 0) {
    await oweFollowUps({
      db: tx,
      followUps: checked.map((fact) => ({
        input: { factId: fact.id, statement: fact.statement },
        kind: "checkFactSensitivity",
      })),
      userId,
    });
  }

  if (existing.some((fact) => !kept.includes(fact.id)) || created.length > 0) {
    await forgetExampleLines({ client: tx, userId });
  }

  return checked.length > 0;
}
