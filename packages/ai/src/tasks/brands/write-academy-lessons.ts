import "server-only";
import { type BrandAnswer, findPromiseFlaws } from "./brand-answer-rules";
import template from "./write-academy-lessons.prompt.md";
import { type BrandPathOptions, writeBrandPath } from "./write-brand-path";

export type WriteAcademyLessonsParams = BrandPathOptions & {
  company: string;
  /** What everyone who uses the product already has and can do; null when it asks nothing of them. */
  customersKnow: string | null;
  /** The lessons the page lists, in order. */
  lessons: readonly { does: { part: string; quote: string } | null; title: string }[];
  /** What the course's card gives away. */
  line: string;
  /** Pages the company publishes, as text; empty when it has almost nothing online. */
  pages: string;
  product: { line: string; name: string } | null;
  title: string;
};

/** The chain that names a customer's need's lessons, a job of the same size. No eval of its own has run yet. */
const CHAIN = ["openai/gpt-6.1-terra", "openai/gpt-6-luna", "anthropic/claude-haiku-5.5"] as const;

function describeLessons(lessons: WriteAcademyLessonsParams["lessons"]): string {
  return lessons
    .map(({ does, title }, index) =>
      [
        `${index + 1}. ${title}`,
        ...(does ? [`   The product's part: ${does.part}. The website says: "${does.quote}"`] : []),
      ].join("\n"),
    )
    .join("\n");
}

/**
 * What each lesson a course promises teaches. The titles are the page's own, whatever the model
 * returned, and a draft with another number of lessons or another order fails.
 */
export async function writeAcademyLessons({
  company,
  customersKnow,
  lessons,
  line,
  pages,
  product,
  title,
  ...options
}: WriteAcademyLessonsParams) {
  const promised = lessons.map((lesson) => lesson.title);
  const findFlaws = (path: Pick<BrandAnswer, "lessons">) => findPromiseFlaws({ ...path, promised });

  const { data, ...run } = await writeBrandPath({
    ...options,
    chain: CHAIN,
    findFlaws,
    input: {
      COMPANY: company,
      COURSE: title,
      CUSTOMERS_KNOW: customersKnow ?? "(Nothing. They start from zero.)",
      LESSONS: describeLessons(lessons),
      LINE: line,
      PAGES: pages || "(The company has no page that describes how its products work.)",
      PRODUCT: product ? `${product.name}: ${product.line}` : "(None.)",
    },
    task: "write-academy-lessons",
    template,
  });

  const flaws = findFlaws(data);

  if (flaws.length > 0) {
    throw new Error(`A course's lessons aren't the ones its page promises. ${flaws.join(" ")}`);
  }

  return {
    ...run,
    data: {
      ...data,
      lessons: data.lessons.map((lesson, index) => ({
        ...lesson,
        title: promised[index] ?? lesson.title,
      })),
      title,
    } satisfies BrandAnswer,
  };
}
