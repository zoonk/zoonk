import "server-only";
import { matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import { hurrySchoolWorks } from "../due/school-due";
import { type ProviderEvent } from "./channels/channel";
import { saveTryResult, toDeliveryKind } from "./deliver-message";
import { readReference } from "./delivery-reference";
import { receiveReply } from "./receive-reply";

type Reported = Extract<ProviderEvent, { kind: "report" }>;

/**
 * What became of one we sent. An address nobody has sends the message another way at once, and one the person
 * read counts as opened.
 */
async function receiveReport({ phone, reference, result }: Reported): Promise<void> {
  const named = readReference(reference);

  if (!named) {
    return;
  }

  const { deliveryId, schoolId, tryId } = named;
  const now = new Date();

  await workInSchool(schoolId, async ({ db }) => {
    const outcome = { phone, result: result === "read" ? ("sent" as const) : result };
    const saved = await saveTryResult({ db, now, outcome, rowId: deliveryId, tryId });

    if (result === "read") {
      await db
        .update(tables.messageDeliveries)
        .set({ openedAt: now })
        .where(matching.messageDeliveries({ id: deliveryId, openedAt: { isNull: true } }));
    }

    if (saved?.isLast && outcome.result !== "sent") {
      await hurrySchoolWorks(db, { dueAt: now, kind: toDeliveryKind(saved), rowIds: [deliveryId] });
    }
  });

  revalidateCacheTags([getSchoolTag({ area: "messages", schoolId })]);
}

/** Everything a provider told us in one call. One that fails is asked for again by the provider itself. */
export async function receiveEvents(events: readonly ProviderEvent[]): Promise<void> {
  for (const event of events) {
    // oxlint-disable-next-line no-await-in-loop -- In the order they happened: read comes after sent.
    await (event.kind === "report" ? receiveReport(event) : receiveReply(event));
  }
}
