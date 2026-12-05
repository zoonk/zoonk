import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import {
  getDatabaseUrl,
  getLocalDatabaseUrl,
  isLocalDevelopmentDatabase,
} from "@zoonk/db/local-database";
import fixtures from "../fixtures/completion-stories.json";
import { createCertificateCode } from "../src/certificates/_utils/certificate-code";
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
  const user = await prisma.user.findUniqueOrThrow({ select: { id: true }, where: { email } });

  const session = await prisma.studySession.findFirst({
    orderBy: { localDate: "desc" },
    select: { blocks: { select: { position: true } }, id: true, status: true },
    where: { status: { not: "planned" }, userId: user.id },
  });

  if (!session) {
    throw new Error(
      "This learner hasn't started a study day. Start one as them first: a day in progress ends the story on Up next, a finished day on the day's end.",
    );
  }

  const blockId = randomUUID();

  await prisma.$transaction(async (tx) => {
    const beats = await Promise.all(
      parsed.data.beats.map(async (beat) => {
        if (beat.kind === "milestone") {
          const key = { key: beat.key, kind: beat.milestoneKind, userId: user.id };

          const row = await tx.milestone.upsert({
            create: { ...key, earnedAt: new Date(0) },
            update: { shownAt: null },
            where: { userMilestone: key },
          });

          return beat.carried ? null : { ...beat, id: `milestone:${row.id}`, milestoneId: row.id };
        }

        if (beat.kind === "certificate") {
          const code = createCertificateCode();

          await tx.certificate.create({
            data: {
              code,
              completedOn: new Date(beat.certificate.completedOn),
              courseLevel: beat.certificate.courseLevel,
              issuedAt: new Date(),
              key: blockId,
              kind: "course",
              language: beat.certificate.language,
              title: beat.certificate.title,
              userId: user.id,
            },
          });

          return {
            ...beat,
            certificate: { ...beat.certificate, code },
            code,
            id: `certificate:${code}`,
          };
        }

        if (beat.kind === "duelOutcome" && beat.outcome === "won") {
          const badge = await tx.milestone.create({
            data: { key: `trapHunter:${blockId}`, kind: "badge", userId: user.id },
          });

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
    const weekly = opening?.kind === "duelOutcome" && scenario?.startsWith("weekly-trickster-");

    await tx.studySessionBlock.create({
      data: {
        brainPower: fixture?.brainPower ?? 0,
        completedAt: new Date(),
        id: blockId,
        kind: opening?.kind === "done" ? opening.taskKind : "checkpoint",
        payload: {
          ...(weekly && {
            checkpoint: {
              kind: "weekly",
              mock: false,
              passMark: opening.passMark,
              phase: null,
              rematch: false,
              timeLimitMinutes: null,
              weeklyActivity: "trickster",
            },
          }),
          story,
          title: "Waves",
        },
        position: Math.max(0, ...session.blocks.map(({ position }) => position + 1)),
        sessionId: session.id,
        status: "completed",
      },
    });
  });

  process.stderr.write(`Added to the learner's latest day, which is ${session.status}.\n`);
  process.stdout.write(`/v1/study-sessions/${session.id}/blocks/${blockId}/completions\n`);
} finally {
  await prisma.$disconnect();
}
