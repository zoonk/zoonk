import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { readChanges, submitChanges } from "../../brands/changes/_utils/submit-changes";
import { type CompanyAuthor } from "../../companies/get-company-editor";
import { PAGE_BREAK } from "../../library/sources/source-contract";
import { openLessonsProposal, proposeToTeam } from "../proposals/propose";
import { toBrief } from "../trainings/brief";
import { hashText } from "../trainings/points/point-pages";
import { type CompanyWriter } from "./write-company";

type Course = Awaited<ReturnType<CompanyWriter["addCourse"]>>;

const TOOL = { clientId: "seed-claude", name: "Claude" };

/** A file somebody sent, read already. What its pages say is what courses teach. */
async function addDocument(
  { organizationId }: CompanyWriter,
  { pages, title }: { pages: readonly string[]; title: string },
) {
  const text = pages.join(PAGE_BREAK);
  const id = randomUUID();

  const document = await prisma.brandDocument.create({
    data: {
      audience: "team",
      id,
      organizationId,
      origin: "upload",
      readAt: new Date(),
      sources: {
        create: {
          source: {
            create: {
              contentHash: hashText(text),
              extractedText: text,
              fetchedAt: new Date(),
              identityKey: scopeCompanyKey({ key: `file:${id}`, organizationId, teamOnly: true }),
              kind: "upload",
              language: "en",
              mimeType: "application/pdf",
              organizationId,
              structure: { images: 0, pages: pages.length, topic: "product" },
              title,
              visibility: "private",
            },
          },
        },
      },
      state: "ready",
      title,
      topic: "product",
      url: `seed/${id}.pdf`,
    },
    include: { sources: true },
  });

  return { documentId: id, sourceId: document.sources[0]?.sourceId ?? null };
}

const PACKING = [
  { lesson: 0, page: 1, words: "Foam on all four corners before anything else." },
  { lesson: 0, page: 1, words: "Tape never touches the glass." },
  { lesson: 1, page: 2, words: "Glass travels standing, tied to the wall in two places." },
  { lesson: 2, page: 3, words: "Take a photo of each corner before the box closes." },
  { lesson: null, page: 4, words: "Two people carry anything over 50 pounds." },
  { lesson: null, page: 5, words: "Tabletops over 6 feet go in the wooden crate." },
] as const;

/** Written from the packing guide, with two of its rules in no lesson and a question only they can answer. */
async function writeDraft(finch: CompanyWriter, course: Course): Promise<void> {
  const { documentId, sourceId } = await addDocument(finch, {
    pages: [...Map.groupBy(PACKING, ({ page }) => page).values()].map((rules) =>
      rules.map(({ words }) => words).join("\n"),
    ),
    title: "Packing guide.pdf",
  });

  await finch.db.teamsTraining.updateMany({
    data: {
      brief: toBrief({
        documentIds: [documentId],
        questions: [
          {
            answer: null,
            answeredById: null,
            choices: ["We do", "The customer does"],
            id: randomUUID(),
            noteId: null,
            question: "Who unpacks it at the customer's home?",
          },
        ],
        readAt: new Date().toISOString(),
        words: "pack a glass table so it never breaks",
      }),
    },
    where: { id: course.trainingId },
  });

  await finch.db.teamsPoint.createMany({
    data: PACKING.map(({ lesson, page, words }) => ({
      key: hashText(words),
      lessonId: lesson === null ? null : (course.lessons[lesson]?.id ?? null),
      page,
      sourceId,
      state: lesson === null ? ("open" as const) : ("taught" as const),
      textHash: hashText(`page ${page}`),
      trainingId: course.trainingId,
      words,
    })),
  });
}

/** The answering guide says "by 2" since Monday, and a lesson people took says 4. */
async function changeGuide(finch: CompanyWriter, course: Course): Promise<void> {
  const words = "Write back by 2 the same day.";

  const { documentId, sourceId } = await addDocument(finch, {
    pages: ["The answer goes first, with a day in it.", words],
    title: "Answering customers 2027.pdf",
  });

  await finch.db.teamsTraining.updateMany({
    data: { brief: toBrief({ documentIds: [documentId], readAt: new Date().toISOString() }) },
    where: { id: course.trainingId },
  });

  await finch.db.teamsPoint.create({
    data: {
      earlierWords: "Write back by 4 the same day.",
      key: hashText(words),
      lessonId: course.lessons[1]?.id ?? null,
      page: 2,
      sourceId,
      textHash: hashText("page 2"),
      trainingId: course.trainingId,
      words,
    },
  });
}

function toCheck({
  context,
  question,
  right,
  wrong,
}: Record<"context" | "question" | "right" | "wrong", string>) {
  return {
    content: {
      context,
      options: [right, wrong].map((text, index) => ({
        id: index === 0 ? "a" : "b",
        isCorrect: index === 0,
        reason: index === 0 ? "It's what the policy says." : "The policy says the other one.",
        text,
      })),
      question,
    },
    kind: "check",
  };
}

const DELIVERY = {
  chapters: [
    {
      description: "What to do when a delivery can't happen.",
      lessons: [
        {
          description: "Which reason moves a delivery, and which doesn't.",
          screens: [
            {
              content: {
                text: "Snow, a closed road or nobody home moves a delivery. A full van doesn't: call Elena first.",
                title: "Three reasons to move it",
              },
              kind: "explanation",
            },
            toCheck({
              context: "The van is full and one sofa is left.",
              question: "What do you do?",
              right: "Call Elena",
              wrong: "Move it to tomorrow",
            }),
          ],
          title: "When it can move",
        },
        {
          description: "What to say, and how fast.",
          screens: [
            {
              content: {
                text: "Call before 10, say the new day in the first sentence, and send it in writing after.",
                title: "Before 10, with a new day",
              },
              kind: "explanation",
            },
            toCheck({
              context: "It snowed all night. It's 9.",
              question: "How do you start the call?",
              right: "“Your sofa comes on Thursday instead of today.”",
              wrong: "“We have a problem with today's deliveries.”",
            }),
          ],
          title: "Tell them before 10",
        },
      ],
      title: "When a delivery moves",
    },
  ],
  description: "Move a delivery without losing the customer.",
  language: "en",
  title: "When a delivery moves",
};

/** What Claude sent for Maya: two lessons, who gets them and by when, on one page to approve. */
async function askFromTheirAi(finch: CompanyWriter): Promise<void> {
  const { organizationId } = finch;

  await finch.db.teamsCompany.updateMany({ data: { aiProposes: true }, where: {} });

  await prisma.oauthClient.upsert({
    create: { ...TOOL, redirectUris: [], scopes: [] },
    update: {},
    where: { clientId: TOOL.clientId },
  });

  const author: CompanyAuthor = {
    clientId: TOOL.clientId,
    organizationId,
    product: "teams",
    seesTeam: true,
    userId: finch.person("Maya Torres").userId ?? "",
  };

  const submission = readChanges(author, {
    fixes: [{ changes: [{ create: DELIVERY, model: "Course" }] }],
    reason: "Three customers waited at home last week for a van that never came.",
    requestKey: "seed-delivery",
  });

  const stored = "status" in submission ? submission : await submitChanges(author, submission);

  if (stored.status !== "stored") {
    throw new Error(`The seeded course wasn't stored: ${JSON.stringify(stored)}`);
  }

  const { batchId } = stored;
  await openLessonsProposal({ batchId, caller: author });
  const [warehouse] = await finch.db.teamsGroup.findMany({ where: { name: "Warehouse" } });

  await proposeToTeam({
    caller: author,
    input: {
      batchId,
      give: {
        by: { day: finch.day(-16).toISOString().slice(0, "2027-01-15".length), kind: "day" },
        everyMonths: null,
        to: { groupIds: warehouse ? [warehouse.id] : [], kind: "teams" },
        what: { kind: "newCourse" },
        whoeverJoins: true,
      },
      reason: "Three customers waited at home last week for a van that never came.",
      requestKey: "seed-delivery-give",
    },
  });
}

/** What whoever writes courses at Finch Home has in front of them. */
export async function seedFinchCourses(
  finch: CompanyWriter,
  { answering }: { answering: Course },
): Promise<void> {
  const packing = await finch.addCourse("packing", { isDraft: true, keeper: "Elena Petrova" });
  await writeDraft(finch, packing);
  await changeGuide(finch, answering);

  await addDocument(finch, {
    pages: ["Grade 7 earns 91,400 a year."],
    title: "Pay scales 2027.pdf",
  });

  await askFromTheirAi(finch);
}
