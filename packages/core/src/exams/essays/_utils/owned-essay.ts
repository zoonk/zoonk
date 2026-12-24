import "server-only";
import { type Goal, type Item, type StudySessionBlock, prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readBlockPayload } from "../../../sessions/block-payload";
import { getLearnerSession } from "../../../users/get-session";
import { type EssayContent, readEssayContent } from "./essay-content";

type OwnedEssay = {
  block: StudySessionBlock;
  content: EssayContent;
  goal: Goal | null;
  item: Item;
  sessionId: string;
  userId: string;
};

export type OwnedEssayResult =
  | { owned: OwnedEssay; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

export async function findOwnedEssay(blockId: string): Promise<OwnedEssayResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const organizationId = session.site?.organizationId;

  const block = isUuid(blockId)
    ? await prisma.orm.public.StudySessionBlock.where({ id: blockId, kind: "produce" })
        .where((row) => row.session.some({ userId }))
        .with(
          (query) =>
            organizationId &&
            query.where((row) => row.session.some((day) => day.goal.some({ organizationId }))),
        )
        .include("session", (sessions) => sessions.include("goal"))
        .first()
    : null;

  const payload = block ? readBlockPayload(block) : null;
  const itemId = payload?.writing && !payload.writing.admissionId ? undefined : payload?.itemIds[0];
  const item = itemId ? await prisma.orm.public.Item.where({ id: itemId }).first() : null;
  const content = readEssayContent(item);

  if (!block || !item || !content) {
    return { status: "notFound" };
  }

  const { session: studySession, ...row } = block;

  return {
    owned: {
      block: row,
      content,
      goal: related(studySession).goal,
      item,
      sessionId: block.sessionId,
      userId,
    },
    status: "ready",
  };
}
