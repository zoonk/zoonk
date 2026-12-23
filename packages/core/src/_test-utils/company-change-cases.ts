import { isJsonObject } from "@zoonk/utils/json";
import { type CompanyWorld } from "./company-world";

function fieldsOf(content: unknown) {
  return isJsonObject(content) ? content : {};
}

function reworded(content: unknown): object {
  return { ...fieldsOf(content), text: "Send the invoice the day you finish the work." };
}

function rewordQuestion(content: unknown, question: string): object {
  return { ...fieldsOf(content), question };
}

function withoutLastOption(content: unknown): object {
  const screen = fieldsOf(content);
  return { ...screen, options: Array.isArray(screen.options) ? screen.options.slice(0, 2) : [] };
}

const lesson = { description: "Remind a customer without sounding rude.", title: "Kind reminders" };

/** A valid change for every operation a company's team can propose. */
export const COMPANY_CHANGES: Record<string, (world: CompanyWorld) => object> = {
  "AnswerExplanation set": ({ answerExplanation }) => ({
    id: answerExplanation.id,
    model: "AnswerExplanation",
    set: { explanation: "That one shows chances, not a path." },
  }),
  "BrandDocument archive": ({ document }) => ({
    archive: true,
    id: document.id,
    model: "BrandDocument",
  }),
  "BrandDocument create": () => ({
    create: { title: "Pricing", url: "https://papertrail.example/pricing" },
    model: "BrandDocument",
  }),
  "BrandDocument set": ({ document }) => ({
    id: document.id,
    model: "BrandDocument",
    set: { title: "Help and guides" },
  }),
  "BrandOpening create": () => ({
    create: {
      applicantsKnow: "They have sold to small companies.",
      applyUrl: "https://jobs.example/sales",
      title: "Sales lead",
    },
    model: "BrandOpening",
  }),
  "BrandOpening set": ({ opening }) => ({
    id: opening.id,
    model: "BrandOpening",
    set: {
      applicantsKnow: "They write to customers every day.",
      applyUrl: "https://jobs.example/apply",
      status: "closed",
    },
  }),
  "BrandPage set": ({ page, product }) => ({
    id: page.id,
    model: "BrandPage",
    set: {
      productLines: [{ line: "Chases late payers for you.", productId: product.id }],
      question: "Who still owes you money?",
    },
  }),
  "BrandProblem set": ({ otherProblem, problem }) => ({
    id: otherProblem.id,
    model: "BrandProblem",
    set: { mergedIntoId: problem.id },
  }),
  "BrandSite set": ({ site }) => ({
    id: site.id,
    model: "BrandSite",
    set: { color: "#1a5fb4", languages: ["en", "pt"] },
  }),
  "Chapter archive": ({ chapterId }) => ({ archive: true, id: chapterId, model: "Chapter" }),
  "Chapter create": ({ courseId }) => ({
    create: { courseId, description: "Ask for money kindly.", lessons: [lesson], title: "Asking" },
    model: "Chapter",
  }),
  "Chapter set": ({ chapterId }) => ({
    id: chapterId,
    model: "Chapter",
    set: { title: "Get paid on time" },
  }),
  "Chapter setLessons": ({ chapterId, lessonId, otherLessonId }) => ({
    id: chapterId,
    model: "Chapter",
    setLessons: [otherLessonId, lessonId],
  }),
  "Course archive": ({ courseId }) => ({ archive: true, id: courseId, model: "Course" }),
  "Course create": ({ product }) => ({
    create: {
      chapters: [{ description: "Before you send it.", lessons: [lesson], title: "First invoice" }],
      description: "Everything about a first invoice.",
      language: "en",
      productId: product.id,
      title: "Your first invoice",
    },
    model: "Course",
  }),
  "Course set": ({ courseId }) => ({
    id: courseId,
    model: "Course",
    set: { title: "Invoices that get paid" },
  }),
  "Course setChapters": ({ chapterId, courseId, otherChapterId }) => ({
    id: courseId,
    model: "Course",
    setChapters: [
      { area: null, chapterId: otherChapterId, level: "beginner" },
      { area: null, chapterId, level: "beginner" },
    ],
  }),
  "Item create": ({ lessonId }) => ({
    create: {
      lessonId,
      options: [
        { isCorrect: true, reason: "They still remember the job.", text: "Today" },
        { isCorrect: false, reason: "The time to pay starts late too.", text: "Next month" },
      ],
      question: "When do you send it?",
    },
    model: "Item",
  }),
  "Item replace": ({ bankItem }) => ({
    id: bankItem.id,
    model: "Item",
    replace: { content: rewordQuestion(bankItem.content, "Which invoice is late?") },
  }),
  "Item retire": ({ bankItem }) => ({ id: bankItem.id, model: "Item", retire: true }),
  "Item set": ({ bankItem }) => ({
    id: bankItem.id,
    model: "Item",
    set: { content: rewordQuestion(bankItem.content, "Which one is late?") },
  }),
  "Lesson archive": ({ lessonId }) => ({ archive: true, id: lessonId, model: "Lesson" }),
  "Lesson create": ({ chapterId }) => ({ create: { chapterId, ...lesson }, model: "Lesson" }),
  "Lesson set": ({ lessonId }) => ({
    id: lessonId,
    model: "Lesson",
    set: { title: "Send it today" },
  }),
  "Lesson setScreens": ({ lessonId, screens, stepIds }) => ({
    id: lessonId,
    model: "Lesson",
    setScreens: {
      screens: stepIds.map((id) =>
        id === screens.explanation.id
          ? { content: reworded(screens.explanation.content), id }
          : { id },
      ),
      version: 1,
    },
  }),
  "Organization set": ({ organization, organizationId }) => ({
    id: organizationId,
    model: "Organization",
    set: { name: "Papertrail", website: `https://${organization.domain ?? ""}/home` },
  }),
  "Product archive": ({ product }) => ({ archive: true, id: product.id, model: "Product" }),
  "Product create": ({ organization }) => ({
    create: {
      description: "Turns a photo into an expense.",
      name: "Papertrail Receipts",
      website: `https://${organization.domain ?? ""}/receipts`,
    },
    model: "Product",
  }),
  "Product set": ({ product }) => ({
    id: product.id,
    model: "Product",
    set: { name: "Papertrail Billing", website: product.website.replace(/\/?$/u, "/billing") },
  }),
  "Step detachPicture": ({ screens }) => ({
    detachPicture: true,
    id: screens.worked.id,
    model: "Step",
  }),
  "Step set": ({ screens }) => ({
    id: screens.explanation.id,
    model: "Step",
    set: { content: reworded(screens.explanation.content) },
  }),
  "Step setOptions": ({ screens }) => ({
    id: screens.check.id,
    model: "Step",
    setOptions: { content: withoutLastOption(screens.check.content) },
  }),
  "TutorSharedAnswer set": ({ buddyAnswer }) => ({
    id: buddyAnswer.id,
    model: "TutorSharedAnswer",
    set: { answer: "Send it while they remember the job." },
  }),
};

export function companyChange(operation: string, world: CompanyWorld): object {
  const build = COMPANY_CHANGES[operation];

  if (!build) {
    throw new Error(`Add ${operation} to COMPANY_CHANGES, so it's tested between companies.`);
  }

  return build(world);
}
