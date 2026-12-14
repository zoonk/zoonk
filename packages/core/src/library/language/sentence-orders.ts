import "server-only";
import { checkSentenceOrders } from "@zoonk/ai/tasks/language/check-sentence-orders";
import { type LanguageSentenceOrders } from "@zoonk/ai/tasks/language/language-sentence-orders";
import { isSameLanguage } from "@zoonk/utils/languages";
import { keepOtherArrangeOrders } from "../../player/contracts/arrange-word-orders";
import { type ArrangeText } from "../../player/contracts/arrange-words-answers";
import {
  type ArrangeBankSentence,
  getArrangeBankWords,
} from "../../player/contracts/arrange-bank-words";

export type SentenceOrders = { otherOrders: string[]; otherTranslationOrders: string[] };

type OrderLanguages = { learnerLanguage: string; targetLanguage: string };

type Side = ArrangeText["kind"];

/** The bank one side shows: a reading builds the sentence, a listening its translation. */
function toBank({
  kind,
  languages,
  sentence,
}: {
  kind: Side;
  languages: OrderLanguages;
  sentence: ArrangeBankSentence;
}) {
  const language = kind === "reading" ? languages.targetLanguage : languages.learnerLanguage;
  const { distractors } = getArrangeBankWords({ kind, language, sentence });

  return { distractors, kind, text: kind === "reading" ? sentence.sentence : sentence.translation };
}

/**
 * Keeps the other answers a learner can build from each bank: reading builds the sentence, listening
 * its translation. A learner reading the app in the language they learn hears the sentence and builds
 * it again, so its answers are the sentence's.
 */
export function keepSentenceOrders({
  languages,
  sentence,
}: {
  languages: OrderLanguages;
  sentence: Partial<SentenceOrders> & ArrangeBankSentence;
}): SentenceOrders {
  const sameLanguage = isSameLanguage(languages);

  return {
    otherOrders: keepOtherArrangeOrders({
      ...toBank({ kind: "reading", languages, sentence }),
      orders: sentence.otherOrders ?? [],
    }),
    otherTranslationOrders: keepOtherArrangeOrders({
      ...toBank({ kind: "listening", languages, sentence }),
      orders: (sameLanguage ? sentence.otherOrders : sentence.otherTranslationOrders) ?? [],
    }),
  };
}

/** Each buildable answer as written, so the reviewer reads natural text instead of tiles. */
function pickCandidates({
  orders,
  ...bank
}: ReturnType<typeof toBank> & { orders: readonly string[] }) {
  const seen = new Set<string>();

  return orders.filter((order) => {
    const [kept] = keepOtherArrangeOrders({ ...bank, orders: [order] });

    if (!kept || seen.has(kept)) {
      return false;
    }

    seen.add(kept);
    return true;
  });
}

/**
 * The generated answers a learner could build, once each, for review. In the learner's own language
 * the translation's answers are the sentence's, so none are reviewed for it.
 */
export function toOrderCandidates({
  generated,
  languages,
  sentences,
}: {
  generated: LanguageSentenceOrders;
  languages: OrderLanguages;
  sentences: readonly ArrangeBankSentence[];
}): SentenceOrders[] {
  if (generated.sentences.length !== sentences.length) {
    throw new Error("Sentence orders must include one result per requested sentence, in order.");
  }

  const sameLanguage = isSameLanguage(languages);

  return sentences.map((sentence, index) => {
    const written = generated.sentences[index];

    return {
      otherOrders: pickCandidates({
        ...toBank({ kind: "reading", languages, sentence }),
        orders: written?.otherOrders ?? [],
      }),
      otherTranslationOrders: sameLanguage
        ? []
        : pickCandidates({
            ...toBank({ kind: "listening", languages, sentence }),
            orders: written?.otherTranslationOrders ?? [],
          }),
    };
  });
}

function keepApproved({
  candidates,
  verdicts = [],
}: {
  candidates: readonly string[];
  verdicts?: readonly boolean[];
}): string[] {
  if (verdicts.length !== candidates.length) {
    throw new Error("The review must judge every candidate, in order.");
  }

  return candidates.filter((_candidate, index) => verdicts[index]);
}

type OrderVerdicts = Awaited<ReturnType<typeof checkSentenceOrders>>["data"];

/** The candidates the review kept, as written; throws when it didn't judge each one once, in order. */
export function keepReviewedCandidates({
  candidates,
  verdicts,
}: {
  candidates: readonly SentenceOrders[];
  verdicts: OrderVerdicts;
}): SentenceOrders[] {
  if (verdicts.sentences.length !== candidates.length) {
    throw new Error("The review must include one result per requested sentence, in order.");
  }

  return candidates.map((item, index) => ({
    otherOrders: keepApproved({
      candidates: item.otherOrders,
      verdicts: verdicts.sentences[index]?.sentenceKeep,
    }),
    otherTranslationOrders: keepApproved({
      candidates: item.otherTranslationOrders,
      verdicts: verdicts.sentences[index]?.translationKeep,
    }),
  }));
}

/** The candidates a native teacher accepts, as the screen's tiles; a lesson without any skips the review. */
export async function checkOrderCandidates({
  analytics,
  candidates,
  learnerLanguage,
  sentences,
  serviceTier,
  targetLanguage,
}: Pick<
  Parameters<typeof checkSentenceOrders>[0],
  "analytics" | "learnerLanguage" | "serviceTier" | "targetLanguage"
> & { candidates: readonly SentenceOrders[]; sentences: readonly ArrangeBankSentence[] }): Promise<
  SentenceOrders[]
> {
  const keep = (approved: readonly SentenceOrders[]) =>
    sentences.map((sentence, index) =>
      keepSentenceOrders({
        languages: { learnerLanguage, targetLanguage },
        sentence: { ...sentence, ...approved[index] },
      }),
    );

  if (
    candidates.every((item) => [...item.otherOrders, ...item.otherTranslationOrders].length === 0)
  ) {
    return keep(candidates);
  }

  const { data } = await checkSentenceOrders({
    analytics,
    learnerLanguage,
    sentences: sentences.map(({ sentence, translation }, index) => ({
      sentence,
      sentenceCandidates: candidates[index]?.otherOrders ?? [],
      translation,
      translationCandidates: candidates[index]?.otherTranslationOrders ?? [],
    })),
    serviceTier,
    targetLanguage,
  });

  return keep(keepReviewedCandidates({ candidates, verdicts: data }));
}
