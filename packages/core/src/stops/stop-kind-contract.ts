import { z } from "zod";

export const stopKindSchema = z
  .enum(["lesson", "practice", "trickster", "call", "mock", "essay", "test", "review", "mistakes"])
  .meta({
    description:
      "`practice`: a set to play, which closes an instrument course's stages. `trickster`: the Trickster's fight. `call`: a language goal's call, for a learner with Plus. `test`: an all-topic test, where the learner's plan has no mocks. `review`: a word match when meanings are due in a language course, a question on each topic the plan took as known that no answer has confirmed yet, and the skills due for review. `mistakes`: ten of the goal's own mistakes from earlier days, asked again",
    id: "GoalStopKind",
  });
