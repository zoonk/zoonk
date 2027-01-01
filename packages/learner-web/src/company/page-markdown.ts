import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import {
  getPageLessonTitle,
  isCourse,
  listCourseLessons,
} from "@zoonk/core/brands/lessons/course-lessons";
import { type PageLesson } from "@zoonk/core/brands/lessons/get-company-lesson";
import {
  type PlayableLibraryLesson,
  type PlayableStepImage,
} from "@zoonk/core/lesson-player/playable-lesson";
import { getCourseHref, getLessonHref } from "./lesson-href";
import { readSort } from "./lesson-words";

type Step = PlayableLibraryLesson["steps"][number];
type StepOf<Kind extends Step["kind"]> = Extract<Step, { kind: Kind }>;

/** The whole address of a page of the site, from its path. */
type ToUrl = (href: string) => string;

const toText = (parts: readonly (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join("\n\n");

const writeLink = (title: string, url: string) =>
  `[${title.replaceAll(/[[\]]/gu, String.raw`\$&`)}](${url})`;

const toMarkdownUrl = (toUrl: ToUrl, href: string) => `${toUrl(href)}.md`;

const writePicture = (image: PlayableStepImage | null | undefined, toUrl: ToUrl) =>
  image && `!${writeLink(image.alt, new URL(image.url, toUrl("/")).href)}`;

const toCell = (text: string) => text.replaceAll("|", String.raw`\|`);

function writeVisual(visual: StepOf<"explanation">["content"]["visual"]): string | null {
  if (visual?.kind !== "chart") {
    return null;
  }

  const { categories, series, source, unit } = visual;

  const rows = categories.map((name, index) => [
    toCell(name),
    ...series.map(({ values }) => `${values[index] ?? ""}${unit ?? ""}`),
  ]);

  const [first = []] = rows;

  return toText([
    [first.map(() => ""), first.map(() => "---"), ...rows]
      .map((cells) => `| ${cells.join(" | ")} |`)
      .join("\n"),
    source,
  ]);
}

function writeExplanation({ content, image }: StepOf<"explanation">, toUrl: ToUrl): string {
  const { action, compare, text, title, video, visual } = content;

  return toText([
    title && `## ${title}`,
    writePicture(image, toUrl),
    video && writeLink("▶", video.url),
    text,
    writeVisual(visual),
    ...(compare ? [...compare.others, compare.ours] : []).map(
      ({ goodFor, name, stopsAt }) => `**${name}**\n\n- ✓ ${goodFor}\n- – ${stopsAt}`,
    ),
    action && writeLink(action.label, action.url),
  ]);
}

function writeHook({ content, image, optionPictures }: StepOf<"hook">, toUrl: ToUrl): string {
  if (content.variant === "text") {
    return toText([writePicture(image, toUrl), content.text]);
  }

  return toText([
    `**${content.question}**`,
    writePicture(image, toUrl),
    writeVisual(content.visual),
    content.options
      .map(({ id, isCorrect, text }) =>
        ["-", isCorrect && "✓", writePicture(optionPictures?.[id], toUrl), text]
          .filter(Boolean)
          .join(" "),
      )
      .join("\n"),
    content.reveal,
  ]);
}

function writeSort({ content }: StepOf<"activity">): string {
  const sort = readSort(content);

  return toText([
    `**${content.prompt}**`,
    ...(sort?.groups ?? []).flatMap(({ cases, label }) => [
      `**${label}**`,
      cases.map(({ text, why }) => `- ${text} (${why})`).join("\n"),
    ]),
    sort?.reveal,
  ]);
}

function writeStep(step: Step, toUrl: ToUrl): string | null {
  if (step.kind === "explanation") {
    return writeExplanation(step, toUrl);
  }

  if (step.kind === "hook") {
    return writeHook(step, toUrl);
  }

  return step.kind === "activity" ? writeSort(step) : null;
}

const writeSteps = ({ steps }: Pick<PlayableLibraryLesson, "steps">, toUrl: ToUrl) =>
  steps.map((step) => writeStep(step, toUrl));

/** A lesson by itself, for someone's notes or their own AI. */
export const copyLessonMarkdown = (
  lesson: Pick<PlayableLibraryLesson, "steps" | "title">,
  toUrl: ToUrl,
): string => `${toText([`# ${lesson.title}`, ...writeSteps(lesson, toUrl)])}\n`;

/** A lesson for an AI agent to read: its screens in order, their code as it's written. */
export function writeLessonMarkdown(
  { address, course, lesson, next }: Pick<PageLesson, "address" | "course" | "lesson" | "next">,
  toUrl: ToUrl,
): string {
  const lessons = listCourseLessons(course);
  const place = lessons.findIndex(({ slug }) => slug === address.lessonSlug) + 1;

  return `${toText([
    `# ${getPageLessonTitle({ course, lesson })}`,
    isCourse(course) &&
      `${writeLink(course.title, toMarkdownUrl(toUrl, getCourseHref({ course, home: "" })))} ${place}/${lessons.length}`,
    ...writeSteps(lesson, toUrl),
    next &&
      `→ ${writeLink(next.title, toMarkdownUrl(toUrl, getLessonHref({ ...next, home: "" })))}`,
  ])}\n`;
}

function listLessonLinks(course: CompanyCourse, toUrl: ToUrl): string[] {
  return listCourseLessons(course).map(({ slug, title }) =>
    writeLink(
      title,
      toMarkdownUrl(toUrl, getLessonHref({ courseSlug: course.slug, home: "", lessonSlug: slug })),
    ),
  );
}

export function writeCourseMarkdown(course: CompanyCourse, toUrl: ToUrl): string {
  const links = listLessonLinks(course, toUrl);
  const lessons = listCourseLessons(course);

  return `${toText([
    `# ${course.title}`,
    course.line,
    course.needs,
    ...course.chapters.flatMap((chapter) => [
      course.chapters.length > 1 && `## ${chapter.title}`,
      chapter.lessons
        .map(({ id }) => {
          const index = lessons.findIndex((lesson) => lesson.id === id);
          return `${index + 1}. ${links[index]}`;
        })
        .join("\n"),
    ]),
  ])}\n`;
}

function writeCourseItem(course: CompanyCourse, toUrl: ToUrl): string {
  const link = writeLink(course.title, toMarkdownUrl(toUrl, getCourseHref({ course, home: "" })));

  return [
    `- ${link}${course.line ? `: ${course.line}` : ""}`,
    ...(isCourse(course) ? listLessonLinks(course, toUrl).map((lesson) => `  - ${lesson}`) : []),
  ].join("\n");
}

/** Everything a company teaches, for its `llms.txt`: each product with its courses and lessons. */
export function writeSiteMarkdown(
  {
    courses,
    line,
    name,
    products,
  }: {
    courses: readonly CompanyCourse[];
    line: string | null;
    name: string;
    products: readonly { id: string; line: string | null; name: string; slug: string }[];
  },
  toUrl: ToUrl,
): string {
  return `${toText([
    `# ${name}`,
    line && `> ${line}`,
    ...products.flatMap((product) => [
      `## ${writeLink(product.name, toUrl(`/products/${product.slug}`))}`,
      product.line,
      courses
        .filter((course) => course.product.id === product.id)
        .map((course) => writeCourseItem(course, toUrl))
        .join("\n"),
    ]),
  ])}\n`;
}
