import { generateText } from "ai";
import { describe, expect, it, vi } from "vitest";
import { answerEmptyOnce, answerOnceWith } from "../_test-utils/answer-once-with";
import { readSubjectTopics } from "./read-subject-topics";
import type * as Ai from "ai";

vi.mock("server-only", () => ({}));
vi.mock("./read-subject-topics.prompt.md", () => ({ default: "Copy one subject's topics." }));

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof Ai>()),
  generateText: vi.fn(),
}));

const notice = {
  file: null,
  images: [],
  text: "LÍNGUA PORTUGUESA: 1 Compreensão de textos. 2 Ortografia oficial.",
  title: "Edital",
  url: null,
};

const topics = { matrix: [], topicHeadings: [], topics: ["1 Compreensão de textos"] };

describe(readSubjectTopics, () => {
  it("reads a subject again with the next model when the first stops the copy as a recitation", async () => {
    vi.mocked(generateText).mockClear();
    await answerEmptyOnce("content-filter");
    await answerOnceWith(topics);

    const { data } = await readSubjectTopics({
      documents: [notice],
      exam: "TJ, Analista",
      subject: 0,
      subjects: [{ choiceGroup: null, group: null, name: "Língua Portuguesa" }],
    });

    expect(data).toStrictEqual(topics);

    expect(vi.mocked(generateText).mock.calls.map(([options]) => options.model)).toStrictEqual([
      "google/gemini-3.8-flash",
      "openai/gpt-6.1-terra",
    ]);
  });
});
