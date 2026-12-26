import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { sha256 } from "@zoonk/utils/sha256";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { type SystemDb } from "../access/system-db";
import { payloadSchema } from "../proposals/proposal-contract";
import { toBrief } from "../trainings/brief";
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

export async function makeDraft({
  db: client,
  organizationId,
}: {
  db: SystemDb;
  organizationId: string;
}) {
  const [questionId, unansweredId] = [randomUUID(), randomUUID()];

  const [{ courseId, lessonIds }, spanish, library, training, law] = await Promise.all([
    makeCourse({ organizationId }),
    makeCourse({ language: "es", organizationId }),
    makeCourse({ organizationId: null }),
    client
      .insert(tables.teamsTrainings)
      .values({
        brief: toBrief({
          questions: [
            toQuestion({ id: questionId, question: "Who pays to send it back?" }),
            toQuestion({ id: unansweredId, question: "Who pays for a new box?" }),
          ],
        }),
        title: "Big orders",
      })
      .returning()
      .then(foundRow),
    client
      .insert(tables.teamsTrainings)
      .values({ cardId: "test-law", state: "ready", title: "Test law" })
      .returning()
      .then(foundRow),
  ]);

  const trainingId = training.id;

  const [address, oldDocument] = await Promise.all(
    ["Refund policy", "Old handbook"].map((title, index) =>
      db
        .insert(tables.brandDocuments)
        .values({
          audience: "team",
          createdAt: new Date(`2026-05-0${index + 1}`),
          organizationId,
          origin: "site",
          readAt: new Date(),
          state: "ready",
          title,
          url: `https://finch.example/${randomUUID()}`,
        })
        .returning()
        .then(foundRow),
    ),
  );

  const file = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({
        audience: "team",
        createdAt: new Date("2026-05-03"),
        organizationId,
        origin: "upload",
        readAt: new Date(),
        state: "ready",
        title: "Packing guide.pdf",
        url: getSourceUploadPathname({ fileName: "Packing guide.pdf", userId: organizationId }),
      })
      .returning(),
  );

  const edition = foundRow(
    await client
      .insert(tables.teamsEditions)
      .values({ courseId, language: "en", trainingId })
      .returning(),
  );

  const [other, point] = await Promise.all([
    client
      .insert(tables.teamsEditions)
      .values({ courseId: spanish.courseId, language: "es", trainingId })
      .returning()
      .then(foundRow),
    client
      .insert(tables.teamsPoints)
      .values({ key: "big-orders", page: 5, textHash: sha256(WORDS), trainingId, words: WORDS })
      .returning()
      .then(foundRow),
  ]);

  const proposal = foundRow(
    await client
      .insert(tables.teamsProposals)
      .values({
        askedById: randomUUID(),
        clientId: "their-ai",
        kind: "situation",
        payload: payloadSchema.parse({
          give: { to: { kind: "everyone" }, what: { kind: "training", trainingId } },
          reason: "Support keeps asking about big orders",
          situation: { page: READY_SITUATIONS[0]?.page },
        }),
        requestKey: "big-orders",
      })
      .returning(),
  );

  return {
    addressId: address?.id ?? "",
    courseId,
    editionId: edition.id,
    fileId: file.id,
    lawTrainingId: law.id,
    lessonId: lessonIds[0] ?? "",
    library,
    oldDocumentId: oldDocument?.id ?? "",
    pointId: point.id,
    proposalId: proposal.id,
    questionId,
    spanishId: other.id,
    trainingId,
    unansweredId,
  };
}
