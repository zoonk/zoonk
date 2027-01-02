import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { explanationStep } from "../preview/preview-steps";

const { fields, template } = activityContentFixtures.codeRunner;

const program = "print('Bom dia')";

/** A lesson's screen where a program runs and the learner only watches. */
export const watchedProgram = explanationStep({
  drawn: {
    after: "The quotes only say where the text starts.",
    kind: "tool",
    text: "Watch what the screen shows.",
    word: "it showed Bom dia",
  },
  explore: {
    fields: {
      ...fields,
      editableLines: [1],
      expectedOutput: "Bom dia",
      mistakes: [],
      solution: program,
      starterCode: program,
    },
    template,
  },
  text: "Watch what the screen shows.",
  title: "The program runs",
});
