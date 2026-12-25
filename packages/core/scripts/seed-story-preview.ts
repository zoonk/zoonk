import { randomUUID } from "node:crypto";
import { closeDatabase, db, foundRow, tables } from "@zoonk/db";
import {
  getDatabaseUrl,
  getLocalDatabaseUrl,
  isLocalDevelopmentDatabase,
} from "@zoonk/db/local-database";
import fixtures from "../fixtures/completion-stories.json";
import { createRandomCode } from "../src/_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../src/certificates/certificate-contract";
import { completionStorySchema } from "../src/sessions/completion-story-contract";

const [email, scenario] = process.argv.slice(2);
const connection = getDatabaseUrl();

if (
  !isLocalDevelopmentDatabase(connection) ||
  new URL(connection).pathname === "/zoonk" ||
  new URL(connection).pathname !== new URL(getLocalDatabaseUrl()).pathname
) {
  throw new Error("Run this in the persona's worktree with its isolated development database.");
}

if (!email?.startsWith("persona-") || !email.endsWith("@zoonk.test")) {
  throw new Error("Pass the local learner's email from pnpm dev:persona.");
}

const fixture = Object.entries(fixtures).find(([name]) => name === scenario)?.[1];

const parsed = completionStorySchema.safeParse(
  fixture && "story" in fixture ? fixture.story : null,
);

if (!parsed.success) {
  throw new Error(
    `Pass a story scenario: ${Object.keys(fixtures)
      .filter((key) => key !== "old-server")
      .join(", ")}.`,
  );
}

try {
  const user = foundRow(
    await db.query.users.findFirst({ columns: { id: true }, where: { email } }),
  );

  const session = await db.query.studySessions.findFirst({
    columns: { id: true, localDate: true },
    orderBy: { localDate: "desc" },
    where: { userId: user.id },
    with: { blocks: { columns: { position: true } } },
  });

  if (!session) {
    throw new Error("This learner has no study day yet. Finish a lesson as them first.");
  }

  const blockId = randomUUID();

  await db.transaction(async (tx) => {
    const beats = await Promise.all(
      parsed.data.beats.map(async (beat) => {
        if (beat.kind === "milestone") {
          const key = { key: beat.key, kind: beat.milestoneKind, userId: user.id };

          const row = foundRow(
            await tx
              .insert(tables.milestones)
              .values({ ...key, earnedAt: new Date(0) })
              .onConflictDoUpdate({
                set: { shownAt: null },
                target: [tables.milestones.userId, tables.milestones.kind, tables.milestones.key],
              })
              .returning(),
          );

          return beat.carried ? null : { ...beat, id: `milestone:${row.id}`, milestoneId: row.id };
        }

        if (beat.kind === "certificate") {
          const code = createRandomCode(CERTIFICATE_CODE_LENGTH);

          await tx
            .insert(tables.certificates)
            .values({
              code,
              completedOn: new Date(beat.certificate.completedOn),
              courseLevel: beat.certificate.courseLevel,
              issuedAt: new Date(),
              key: blockId,
              kind: "course",
              language: beat.certificate.language,
              title: beat.certificate.title,
              userId: user.id,
            });

          return {
            ...beat,
            certificate: { ...beat.certificate, code },
            code,
            id: `certificate:${code}`,
          };
        }

        if (beat.kind === "duelOutcome" && beat.outcome === "won") {
          const badge = foundRow(
            await tx
              .insert(tables.milestones)
              .values({ key: `trapHunter:${blockId}`, kind: "badge", userId: user.id })
              .returning(),
          );

          return { ...beat, badgeId: badge.id, id: `duelOutcome:${blockId}` };
        }

        return { ...beat, id: `${beat.kind}:${blockId}` };
      }),
    );

    const story = {
      ...parsed.data,
      beats: beats.filter((beat) => beat !== null),
      completionId: blockId,
    };

    const opening = story.beats[0];

    await tx
      .insert(tables.studySessionBlocks)
      .values({
        brainPower: fixture?.brainPower ?? 0,
        completedAt: new Date(),
        finishedOn: session.localDate,
        id: blockId,
        kind: opening?.kind === "done" ? opening.taskKind : "checkpoint",
        payload: {
          ...(opening?.kind === "duelOutcome" && {
            checkpoint: {
              kind: "boss",
              mock: false,
              passMark: opening.passMark,
              rematch: false,
              timeLimitMinutes: null,
            },
          }),
          story,
          title: "Waves",
        },
        position: Math.max(0, ...session.blocks.map(({ position }) => position + 1)),
        sessionId: session.id,
        status: "completed",
      });
  });

  process.stderr.write("Added to the learner's latest day.\n");
  process.stdout.write(`/v1/study-sessions/${session.id}/blocks/${blockId}/completions\n`);
} finally {
  await closeDatabase();
}
