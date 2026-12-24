import "server-only";
import { DbNull, prisma } from "@zoonk/db";
import { inSchools } from "../access/in-schools";
import { readTypedCode } from "../keys/key-code";
import { type RoomBoard, readBoardJson } from "./board";
import { digestBoardCode } from "./board-code";

export type FollowedBoard = {
  /** Null while the teacher has nothing on it. */
  board: RoomBoard | null;
  className: string;
};

/**
 * What a class has on its board, for a computer that typed its code. It names no student and holds no answer
 * the teacher hasn't shown. Null for a code that opens nothing, or not anymore.
 */
export async function followBoard(typed: string): Promise<FollowedBoard | null> {
  const key = await prisma.schoolKey.findUnique({
    select: { classId: true, endsAt: true, kind: true, schoolId: true, stoppedAt: true },
    where: { digest: digestBoardCode(readTypedCode(typed)) },
  });

  const now = new Date();
  const { classId } = key ?? {};

  if (
    !key ||
    !classId ||
    key.kind !== "board" ||
    key.stoppedAt ||
    !key.endsAt ||
    key.endsAt <= now
  ) {
    return null;
  }

  return inSchools({ read: [key.schoolId] }, async (db) => {
    const { name } = await db.schoolClass.findUniqueOrThrow({
      select: { name: true },
      where: { id: classId },
    });

    const sessions = await db.classSession.findMany({
      orderBy: { updatedAt: "desc" },
      select: { board: true },
      take: 1,
      where: { board: { not: DbNull }, classSubject: { classId } },
    });

    const board = readBoardJson(sessions[0]?.board);
    return { board: board && board.until > now.getTime() ? board : null, className: name };
  });
}
