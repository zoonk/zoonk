import { describe, expect, it } from "vitest";
import { type PracticeBatch, createPracticeState, practiceReducer } from "./mistake-practice-state";
import { getPracticeTutorItem } from "./practice-tutor-item";

type PracticeEntry = PracticeBatch["practice"][number];

const LESSON = { id: "gap-lesson", ideas: ["An idea."], title: "Space complexity" };

function gapEntry(tutorAvailable = true): PracticeEntry {
  return {
    cause: "gap",
    drill: { kind: "reteach", lesson: LESSON },
    ideasFirst: true,
    lesson: null,
    mistakeId: "mistake",
    questions: [
      {
        context: null,
        entry: null,
        format: "multipleChoice",
        image: null,
        itemId: "item",
        key: null,
        left: null,
        options: ["Right", "Wrong"],
        question: "Which takes constant space?",
        right: null,
        select: 1,
        set: null,
        skillId: "skill",
        unit: null,
        visual: null,
      },
    ],
    showing: "mistake:mistake:1",
    snapshot: { answer: "Wrong", question: "Which takes constant space?" },
    tutorAvailable,
  };
}

describe(getPracticeTutorItem, () => {
  it("asks about the drill's lesson on the screen of ideas, then about the question", () => {
    const state = createPracticeState({ practice: [gapEntry()], progress: [], roundId: "round" });
    const [step] = state.steps;

    expect(state.phase.kind).toBe("idea");

    expect(getPracticeTutorItem({ state, step })).toMatchObject({
      lesson: { id: LESSON.id, step: null },
      text: LESSON.title,
    });

    const started = practiceReducer(state, { type: "start" });

    expect(getPracticeTutorItem({ state: started, step })).toMatchObject({
      itemId: "item",
      text: "Which takes constant space?",
    });
  });

  it("keeps the lesson's buddy on the screen of ideas when the replayed question has none", () => {
    const state = createPracticeState({
      practice: [gapEntry(false)],
      progress: [],
      roundId: "round",
    });

    const [step] = state.steps;

    expect(getPracticeTutorItem({ state, step })).toMatchObject({
      lesson: { id: LESSON.id, step: null },
    });

    expect(
      getPracticeTutorItem({ state: practiceReducer(state, { type: "start" }), step }),
    ).toBeNull();
  });
});
