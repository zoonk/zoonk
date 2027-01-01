import { type CompanyCourse } from "@zoonk/core/brands/lessons/company-course";
import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { describe, expect, it } from "vitest";
import { getStepWords } from "./lesson-words";
import { writeLessonMarkdown, writeSiteMarkdown } from "./page-markdown";

const toUrl = (href: string) => `https://marlowick.com${href}`;

const CODE = `Send the invoice from your server.

\`\`\`ts title="app/api/invoice/route.ts" {2}
export async function POST() {
  return Response.json({ sent: true });
}
\`\`\`

\`\`\`bash
curl -X POST http://localhost:3000/api/invoice \\
  -d '{ "job": 7 }'
\`\`\`

| It says | Do this |
| --- | --- |
| \`401\` | Log in again |`;

const course: CompanyCourse = {
  chapters: [
    {
      id: "first",
      lessons: [
        { id: "one", slug: "send-it", title: "Send it [by code]" },
        { id: "two", slug: "get-paid", title: "Get paid" },
      ],
      title: "The first invoice",
    },
  ],
  cover: { icon: null, picture: null },
  id: "course",
  kind: "howTo",
  language: "en",
  line: "From a job to money in your account.",
  minutes: 5,
  needs: "You need a free account.",
  opening: null,
  product: { id: "invoices", name: "Invoices", slug: "invoices" },
  slug: "invoices-by-code",
  title: "Invoices by code",
  topicId: null,
};

const base = { citation: null, skillId: null };

const lesson = {
  canDo: null,
  chapter: null,
  description: "",
  id: "one",
  language: "en",
  level: "beginner",
  skills: [],
  steps: [
    {
      ...base,
      content: { text: CODE },
      id: "step-0",
      image: null,
      kind: "explanation",
      position: 0,
    },
    {
      ...base,
      content: {
        options: [
          { id: "a", isCorrect: false, text: "The bank" },
          { id: "b", isCorrect: true, text: "Your client" },
        ],
        question: "Who gets the email?",
        reveal: "Your client does, with a button to pay.",
        variant: "guess",
      },
      id: "step-1",
      image: {
        alt: "The email",
        height: 844,
        id: "email",
        url: "https://files.zoonk.com/email.webp",
        width: 390,
      },
      kind: "hook",
      position: 1,
    },
  ],
  summary: null,
  targetLanguage: null,
  title: "Send it [by code]",
} as unknown as PlayableLibraryLesson;

describe("a company's page for an AI agent", () => {
  it("keeps a lesson's code as it's written, with the guess's answer and the way on", () => {
    const text = writeLessonMarkdown(
      {
        address: { courseSlug: "invoices-by-code", lessonSlug: "send-it" },
        course,
        lesson,
        next: { courseSlug: "invoices-by-code", lessonSlug: "get-paid", title: "Get paid" },
      },
      toUrl,
    );

    expect(text).toBe(`# Send it [by code]

[Invoices by code](https://marlowick.com/courses/invoices-by-code.md) 1/2

${CODE}

**Who gets the email?**

![The email](https://files.zoonk.com/email.webp)

- The bank
- ✓ Your client

Your client does, with a button to pay.

→ [Get paid](https://marlowick.com/lessons/invoices-by-code/get-paid.md)
`);
  });

  it("lists each product with its courses and their lessons", () => {
    expect(
      writeSiteMarkdown(
        {
          courses: [course],
          line: "Invoices for people who work for themselves.",
          name: "Marlowick",
          products: [{ id: "invoices", line: "Get paid", name: "Invoices", slug: "invoices" }],
        },
        toUrl,
      ),
    ).toBe(`# Marlowick

> Invoices for people who work for themselves.

## [Invoices](https://marlowick.com/products/invoices)

Get paid

- [Invoices by code](https://marlowick.com/courses/invoices-by-code.md): From a job to money in your account.
  - [Send it \\[by code\\]](https://marlowick.com/lessons/invoices-by-code/send-it.md)
  - [Get paid](https://marlowick.com/lessons/invoices-by-code/get-paid.md)
`);
  });
});

describe(getStepWords, () => {
  it("leaves code and tables on their screen", () => {
    expect(lesson.steps.map((step) => getStepWords(step))).toStrictEqual([
      "Send the invoice from your server.",
      "Who gets the email? Your client does, with a button to pay.",
    ]);
  });
});
