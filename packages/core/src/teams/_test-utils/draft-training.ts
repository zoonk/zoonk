import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { type SystemDb } from "../access/system-db";
import { payloadSchema } from "../proposals/proposal-contract";
import { toBrief } from "../trainings/brief";
import { hashText } from "../trainings/points/point-pages";
import { makeCourse } from "./teams-courses";

const WORDS = "Above $2,000, a lead has to agree.";

function toQuestion({ id, question }: { id: string; question: string }) {
  return {
    answer: null,
    answeredById: null,
    choices: ["We do", "The customer"],
    id,
    noteId: null,
    question,
  };
}

/**
 * A course written from a document that nobody said yes to: a rule it leaves out, two questions only the company can
 * answer, and lessons nobody opened. Beside it, a law's course the company took as it is.
 */
export async function makeDraft({ db, organizationId }: { db: SystemDb; organizationId: string }) {
  const [questionId, unansweredId] = [randomUUID(), randomUUID()];

  const [{ courseId, lessonIds }, spanish, library, training, law] = await Promise.all([
    makeCourse({ organizationId }),
    makeCourse({ language: "es", organizationId }),
    makeCourse({ organizationId: null }),
    db.teamsTraining.create({
      data: {
        brief: toBrief({
          questions: [
            toQuestion({ id: questionId, question: "Who pays to send it back?" }),
            toQuestion({ id: unansweredId, question: "Who pays for a new box?" }),
          ],
        }),
        title: "Big orders",
      },
    }),
    db.teamsTraining.create({ data: { cardId: "test-law", state: "ready", title: "Test law" } }),
  ]);

  const trainingId = training.id;

  const [address, oldDocument] = await Promise.all(
    ["Refund policy", "Old handbook"].map((title, index) =>
      prisma.brandDocument.create({
        data: {
          audience: "team",
          // A list of them reads the same every time.
          createdAt: new Date(`2026-05-0${index + 1}`),
          organizationId,
          origin: "site",
          readAt: new Date(),
          state: "ready",
          title,
          url: `https://finch.example/${randomUUID()}`,
        },
      }),
    ),
  );

  const file = await prisma.brandDocument.create({
    data: {
      audience: "team",
      createdAt: new Date("2026-05-03"),
      organizationId,
      origin: "upload",
      readAt: new Date(),
      state: "ready",
      title: "Packing guide.pdf",
      url: getSourceUploadPathname({ fileName: "Packing guide.pdf", userId: organizationId }),
    },
  });

  const edition = await db.teamsEdition.create({ data: { courseId, language: "en", trainingId } });

  const [other, point] = await Promise.all([
    db.teamsEdition.create({ data: { courseId: spanish.courseId, language: "es", trainingId } }),
    db.teamsPoint.create({
      data: { key: "big-orders", page: 5, textHash: hashText(WORDS), trainingId, words: WORDS },
    }),
  ]);

  const proposal = await db.teamsProposal.create({
    data: {
      askedById: randomUUID(),
      clientId: "their-ai",
      kind: "situation",
      payload: payloadSchema.parse({
        give: { to: { kind: "everyone" }, what: { kind: "training", trainingId } },
        reason: "Support keeps asking about big orders",
        situation: { page: READY_SITUATIONS[0]?.page },
      }),
      requestKey: "big-orders",
    },
  });

  return {
    addressId: address?.id ?? "",
    courseId,
    editionId: edition.id,
    /** A document with a file of its own. */
    fileId: file.id,
    lawTrainingId: law.id,
    lessonId: lessonIds[0] ?? "",
    /** Written already, so taking it costs nothing. */
    library,
    oldDocumentId: oldDocument?.id ?? "",
    pointId: point.id,
    proposalId: proposal.id,
    questionId,
    spanishId: other.id,
    trainingId,
    /** Which nobody but `askColleague` touches. */
    unansweredId,
  };
}
