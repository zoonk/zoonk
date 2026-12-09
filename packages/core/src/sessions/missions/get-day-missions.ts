import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type StudySessionRow } from "../_utils/study-session-access";
import { type Mission } from "../missions";
import { readMissionDocument } from "./catalog";
import { loadMissionCounts } from "./goal-missions";

/** Read-only mission projection from the goal's activity on the record's local day. */
export async function getDayMissions({
  session: { goal, localDate, missions },
  client = prisma,
}: {
  session: Pick<StudySessionRow, "goal" | "localDate" | "missions">;
  client?: TransactionClient;
}): Promise<Mission[]> {
  const document = readMissionDocument(missions);

  return goal && document
    ? loadMissionCounts({ client, goal, localDate, picks: document.picks })
    : [];
}
