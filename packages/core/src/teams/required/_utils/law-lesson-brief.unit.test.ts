import { describe, expect, it } from "vitest";
import { lawCourses } from "../../../requirements/course-hours";
import { readLawLessonBrief } from "./law-lesson-brief";
import { getLawKey, listCourseLanguages } from "./law-lessons";

describe(readLawLessonBrief, () => {
  it("stands every lesson of ours on the official words of its law, and never lets one vouch for a company", () => {
    const lessons = lawCourses.flatMap((card) =>
      listCourseLanguages(card).flatMap((language) =>
        card.lessons.map((_, place) => ({
          ...readLawLessonBrief({ identityKey: `${getLawKey(card)}:${place + 1}`, language }),
          name: `${card.id} ${language} ${place + 1}`,
        })),
      ),
    );

    expect(lessons.filter(({ brief, sources }) => !brief || !sources)).toStrictEqual([]);

    expect(
      lessons.filter(({ team }) => !team?.includes("never says or hints that a company meets")),
    ).toStrictEqual([]);
  });

  it("says each line in the course's language with its condition, and what the law wants of the company apart", () => {
    const { brief, sources } =
      readLawLessonBrief({ identityKey: "teams-law:br-phishing:4", language: "pt" }) ?? {};

    expect(brief).toContain("- Avisar na hora quando algo dá errado\n");
    expect(brief).toContain("- What the law wants of the company: Um lugar para avisar de um erro");
    expect(sources).toContain("informar incidentes e vulnerabilidades detectadas");
  });

  it.each(["teams-law:br-phishing-copy:1", "company:finch:teams-law:br-phishing:1", "what-is-ice"])(
    "is nobody else's lesson: %s",
    (identityKey) => {
      expect(readLawLessonBrief({ identityKey, language: "pt" })).toBeNull();
    },
  );
});
