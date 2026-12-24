import {
  type ChangeCapability,
  type SeeCapability,
} from "@zoonk/core/schools/access/define-school-capability";
import { askByLink, changeByLink } from "@zoonk/core/schools/access/run-by-link";
import { askSchoolNow, changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { bookMeeting, seeMeetingTimes } from "@zoonk/core/schools/meetings/book-meeting";
import { answerMessage } from "@zoonk/core/schools/messages/answer-message";
import { openMessage, stopMessages } from "@zoonk/core/schools/messages/open-message";
import { startSendingMessages } from "@zoonk/core/schools/messages/run-due-messages";
import { seeMessage } from "@zoonk/core/schools/messages/see-message";
import { readDeliveryLink } from "@zoonk/core/schools/sessions/delivery-link";
import { appPostRoute, readJsonBody } from "@zoonk/learner-web/lib/http/app-post-route";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_LINK = 120;

/** What the page a message opens may read and do, each by its capability's own name. */
const READS = new Map<string, SeeCapability<"messages">>([
  [seeMessage.name, seeMessage],
  [seeMeetingTimes.name, seeMeetingTimes],
]);

const CHANGES = new Map<string, ChangeCapability>(
  [answerMessage, bookMeeting, openMessage, stopMessages].map((change) => [change.name, change]),
);

const sentSchema = z.strictObject({
  /** What the change says, besides which message it's about. */
  input: z.record(z.string(), z.unknown()).default({}),
  key: uuidSchema().optional(),
  /** The message's own address. Without it, whoever is signed in opens one of theirs. */
  link: z.string().max(MAX_LINK).optional(),
});

/**
 * A route, not a Server Action: this page stays open on a phone for days, and nobody on it is signed in. The
 * link is the only proof there is, and it's read again with each request.
 */
export const POST = appPostRoute<{ name: string }>("messagesRoute", async (request, { name }) => {
  const sent = sentSchema.safeParse(await readJsonBody(request));

  if (!sent.success) {
    return { status: "invalid" };
  }

  const { input, key, link } = sent.data;
  const opened = link ? readDeliveryLink(link, new Date()) : null;
  const { deliveryId, way } = opened ?? {};
  // "Stop" is about the phone or address this very link went to.
  const isStop = name === stopMessages.name;
  const asked = opened ? { ...input, deliveryId, ...(isStop && { way }) } : input;
  const read = READS.get(name);

  if (read) {
    const parsed = read.input.safeParse(asked);

    if (!parsed.success) {
      return { status: link ? "notFound" : "invalid" };
    }

    return link ? askByLink(link, read, parsed.data) : askSchoolNow(read, parsed.data);
  }

  const change = CHANGES.get(name);
  const parsed = change?.input.safeParse(asked);

  if (!change || !parsed?.success) {
    return { status: link && !opened ? "notFound" : "invalid" };
  }

  const answer = link
    ? await changeByLink(link, change, parsed.data, { key })
    : await changeSchool(change, parsed.data, { key });

  // "I didn't know" rings at the school now, and not at the next minute's check.
  if (answer.status === "ready" && change === answerMessage) {
    startSendingMessages();
  }

  return answer;
});
