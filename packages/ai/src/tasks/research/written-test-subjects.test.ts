import { describe, expect, it } from "vitest";
import { reading, section, subject } from "./_test-utils/written-reading";
import { withWrittenTestSubjects } from "./written-test-subjects";

const DURATION = "A prova discursiva terá a duração de 3 horas e 30 minutos.";

const DURATION_PASSAGE = { document: 1, passage: DURATION };

function timed(...params: Parameters<typeof section>) {
  return { ...section(...params), passages: [DURATION_PASSAGE] };
}

const OBJECTIVE = subject("Língua Portuguesa", "Conhecimentos básicos (P1)");

describe(withWrittenTestSubjects, () => {
  it("makes a written test the notice only times or scores a subject in its own part", () => {
    const read = reading({
      sections: [timed("Provas objetivas", "objective"), timed("Prova discursiva (P4)", "written")],
      subjects: [OBJECTIVE],
    });

    expect(withWrittenTestSubjects(read).subjects).toStrictEqual([
      OBJECTIVE,
      {
        ...subject("Prova discursiva (P4)", "Prova discursiva (P4)"),
        passages: [DURATION_PASSAGE],
      },
    ]);
  });

  it("leaves a written test the reading already made a subject", () => {
    const read = reading({
      sections: [timed("Prova discursiva (P4)", "written")],
      subjects: [OBJECTIVE, subject("Prova discursiva", "Prova discursiva (P4)")],
    });

    expect(withWrittenTestSubjects(read)).toBe(read);
  });

  it("leaves out a written test timed with the objective questions, named for the paper they share", () => {
    const read = reading({
      sections: [
        timed("Экзаменационная работа", "objective"),
        timed("Экзаменационная работа", "written"),
      ],
      subjects: [subject("Механика", null)],
    });

    expect(withWrittenTestSubjects(read)).toBe(read);
  });
});
