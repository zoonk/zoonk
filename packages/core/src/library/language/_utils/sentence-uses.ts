import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  type LanguageLessonPlace,
  readStageRules,
} from "@zoonk/ai/tasks/language/language-lesson-stage";
import { isSameLanguage } from "@zoonk/utils/languages";
import { isSentenceToSay } from "../spoken-answer-match";

type Sentence = LanguageLessonContent["sentences"][number];

/** Saying a sentence out loud is the most tiring screen, so a lesson asks for two at most. */
const MAX_SPOKEN = 2;

type SentenceUsesInput = {
  content: Pick<LanguageLessonContent, "sentences">;
  place: LanguageLessonPlace;
};

/**
 * What the learner does with each sentence: builds it from tiles, or hears it and builds what it
 * means, and says one or two of them. A course's first lesson builds nothing in the language, and
 * nobody translates their own language.
 */
export function listSentenceUses({ content: { sentences }, place }: SentenceUsesInput): {
  built: Sentence[];
  heard: Sentence[];
  said: (Sentence & { speakingPrompt: string })[];
} {
  const { builds, stage } = readStageRules(place);
  const hearsAll = !builds || isSameLanguage(place);
  const builtCount = hearsAll ? 0 : Math.ceil(sentences.length / 2);

  const said = sentences.flatMap((sentence) =>
    sentence.speakingPrompt && isSentenceToSay(sentence.sentence)
      ? [{ ...sentence, speakingPrompt: sentence.speakingPrompt }]
      : [],
  );

  return {
    built: sentences.slice(0, builtCount),
    heard: sentences.slice(builtCount),
    said: said.slice(0, stage === "first" ? 1 : MAX_SPOKEN),
  };
}
