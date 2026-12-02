import "server-only";
import { loadExtraWritingAvailability } from "./extra-writing-availability";
import { loadPreparingMockPositions } from "./preparing-mock-blocks";
import { toStudyBlockView } from "./session-view";
import { type StudySessionRow } from "./study-session-access";
import { loadSessionWritingTasks } from "./writing-block-tasks";

export async function loadOpenedBlockViews({
  now,
  session,
  timeZone,
  userId,
}: {
  session: Pick<StudySessionRow, "blocks" | "goal" | "localDate">;
  now: Date;
  timeZone: string;
  userId: string;
}) {
  const { removed, writingTasks } = await loadSessionWritingTasks({ fresh: true, session });
  const blocks = session.blocks.filter(({ id }) => !removed.has(id));

  const [withWritingAvailability, preparing] = await Promise.all([
    loadExtraWritingAvailability({ blocks, now, timeZone, userId }),
    loadPreparingMockPositions({ ...session, blocks }),
  ]);

  return blocks.map((block) =>
    withWritingAvailability(
      toStudyBlockView({
        answeredItemIds: new Set(),
        block,
        blocks,
        goalKind: session.goal?.kind ?? null,
        preparing: preparing.has(block.position),
        writingTasks,
      }),
    ),
  );
}
