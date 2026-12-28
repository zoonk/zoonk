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
  "AcademyCourse hide": ({ academy }) => ({
    hide: true,
    id: academy.courses.last.id,
    model: "AcademyCourse",
  }),
  "AcademyCourse set": ({ academy }) => ({
    id: academy.courses.last.id,
    model: "AcademyCourse",
    set: {
      line: "Give them a name to call instead.",
      title: "Turn down a job",
      topicId: academy.topics.second.id,
    },
  }),
  "AcademyCourse show": ({ courseId }) => ({ id: courseId, model: "AcademyCourse", show: true }),
  "AnswerExplanation create": ({ screens }) => ({
    create: { answer: "never", explanation: "They pay once you ask.", stepId: screens.check.id },
    model: "AnswerExplanation",
  }),
  "AnswerExplanation forget": ({ answerExplanation }) => ({
    forget: true,
    id: answerExplanation.stepId ?? "",
    model: "AnswerExplanation",
  }),
  "AnswerExplanation remove": ({ answerExplanation }) => ({
    id: answerExplanation.id,
    model: "AnswerExplanation",
    remove: true,
  }),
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
  "BrandDocument takeFindings": ({ website }) => ({
    id: website.id,
    model: "BrandDocument",
    takeFindings: { products: ["P1"], revision: "reading" },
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
  "BrandPage set": ({ page }) => ({
    id: page.id,
    model: "BrandPage",
    set: { line: "Get paid without asking twice." },
  }),
  "BrandPage setCourses": ({ academy, page }) => ({
    id: page.id,
    model: "BrandPage",
    setCourses: [academy.courses.last.id, academy.courses.lead.id],
  }),
  "BrandPage setProducts": ({ page, product, secondProduct }) => ({
    id: page.id,
    model: "BrandPage",
    setProducts: [secondProduct.id, product.id],
  }),
  "BrandPage setTopics": ({ academy, page }) => ({
    id: page.id,
    model: "BrandPage",
    setTopics: [academy.topics.second.id, academy.topics.first.id],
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
  "BrandTopic create": () => ({
    create: { names: { en: "Prices", pt: "Preços" } },
    model: "BrandTopic",
  }),
  "BrandTopic remove": ({ academy }) => ({
    id: academy.topics.first.id,
    model: "BrandTopic",
    remove: true,
  }),
  "BrandTopic set": ({ academy }) => ({
    id: academy.topics.first.id,
    model: "BrandTopic",
    set: { en: "Getting paid", pt: "Receber em dia" },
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
  "ChapterMindMap remove": ({ chapterMap }) => ({
    id: chapterMap.id,
    model: "ChapterMindMap",
    remove: true,
  }),
  "ChapterMindMap set": ({ chapterMap }) => ({
    id: chapterMap.id,
    model: "ChapterMindMap",
    set: { structure: { ...fieldsOf(chapterMap.structure), title: "Paid sooner" } },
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
  "Item create": ({ lessonId, screens }) => ({
    create: { content: rewordQuestion(screens.check.content, "Which one is overdue?"), lessonId },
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
    set: {
      links: ["https://www.linkedin.com/company/papertrail", "https://x.com/papertrail"],
      name: "Papertrail",
      website: `https://${organization.domain ?? ""}/home`,
    },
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
  "Product setUses": ({ academy: { uses }, product }) => ({
    id: product.id,
    model: "Product",
    setUses: [uses.second.id, uses.first.id],
  }),
  "ProductUse create": ({ academy, product }) => ({
    create: {
      productId: product.id,
      topicId: academy.topics.second.id,
      words: { en: { line: null, title: "Close the month" } },
    },
    model: "ProductUse",
  }),
  "ProductUse remove": ({ academy: { uses } }) => ({
    id: uses.first.id,
    model: "ProductUse",
    remove: true,
  }),
  "ProductUse set": ({ academy: { topics, uses } }) => ({
    id: uses.first.id,
    model: "ProductUse",
    set: {
      en: { title: "Get paid without asking" },
      pt: { line: "Ele cobra por você.", title: "Receber sem cobrar" },
      topicId: topics.second.id,
    },
  }),
  "ProductWord set": ({ product }) => ({
    id: product.id,
    model: "ProductWord",
    set: {
      en: { about: "It chases late payers, so you don't.", line: "Chases late payers for you." },
      pt: { line: "Cobra quem atrasa." },
    },
  }),
  "Skill set": ({ skillId }) => ({ id: skillId, model: "Skill", set: { name: "Kind reminders" } }),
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
  "TutorFigure remove": ({ drawing }) => ({ id: drawing.id, model: "TutorFigure", remove: true }),
  "TutorSharedAnswer create": ({ screens }) => ({
    create: {
      answer: "A plumber sends it on Friday and is paid by Monday.",
      stepId: screens.worked.id,
      suggestion: "example",
    },
    model: "TutorSharedAnswer",
  }),
  "TutorSharedAnswer remove": ({ buddyAnswer }) => ({
    id: buddyAnswer.id,
    model: "TutorSharedAnswer",
    remove: true,
  }),
  "TutorSharedAnswer set": ({ buddyAnswer }) => ({
    id: buddyAnswer.id,
    model: "TutorSharedAnswer",
    set: { answer: "You did the work, so ask for the money." },
  }),
};

export function companyChange(operation: string, world: CompanyWorld): object {
  const build = COMPANY_CHANGES[operation];

  if (!build) {
    throw new Error(`Add ${operation} to COMPANY_CHANGES, so it's tested between companies.`);
  }

  return build(world);
}
