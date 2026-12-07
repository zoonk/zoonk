"use client";

import {
  type ExamSpeakingFeedbackView,
  type SpeakingCriterionView,
  type SpeakingEstimate,
  type SpeakingTaskView,
} from "@zoonk/core/language/exam-speaking/speaking-contract";
import { useExtracted, useFormatter } from "next-intl";
import { useFormatRange } from "../../_utils/range";

const POINT_DIGITS = 2;

type Standing = ExamSpeakingFeedbackView["criteria"][number]["standing"];

export function useCriterionGloss() {
  const t = useExtracted();

  const glosses: Record<string, string> = {
    accuracy: t("Accuracy"),
    coherence: t("Coherence"),
    discourse: t("Organizing what you say"),
    fluency: t("Fluency"),
    global: t("Overall impression"),
    grammar: t("Grammar"),
    grammarVocabulary: t("Grammar and vocabulary"),
    holistic: t("Overall impression"),
    interaction: t("Interaction"),
    interviewer: t("The examiner's overall rating"),
    language: t("Language"),
    languageUse: t("Use of language"),
    lexis: t("Vocabulary"),
    pronunciation: t("Pronunciation"),
    questions: t("Questions and answers"),
    range: t("Range of language"),
    taskCompletion: t("Doing the task"),
    vocabulary: t("Vocabulary"),
  };

  return (criterion: Pick<SpeakingCriterionView, "key" | "name">) =>
    glosses[criterion.key] ?? criterion.name;
}

/** A task by what it asks, in the learner's words; a key this app doesn't know yet keeps the official name. */
export function useTaskActivity() {
  const t = useExtracted();

  const activities: Record<string, string> = {
    argueView: t("Argue a point of view"),
    collaborative: t("Work on a task together"),
    conversation: t("Take part in a conversation"),
    debate: t("Debate"),
    describePhoto: t("Describe a photo"),
    describePhotoAndTalk: t("Describe a photo and talk about it"),
    discussion: t("Discuss a topic"),
    exchangeInformation: t("Ask for and give information"),
    headlines: t("Discuss news headlines"),
    imaginePhoto: t("Imagine the scene in a photo and talk about it"),
    interview: t("Answer questions about yourself"),
    interviewOnTalk: t("Answer questions on your talk"),
    interviewOnTopic: t("Answer questions on a topic"),
    introduceYourself: t("Introduce yourself"),
    makeRequests: t("Make requests and respond to them"),
    monologue: t("Talk on your own"),
    monologueAndDiscussion: t("Talk on your own, then discuss"),
    negotiate: t("Negotiate in a casual conversation"),
    planTogether: t("Plan something together"),
    pointOfView: t("Give your point of view"),
    presentDocument: t("Present a document"),
    presentTopic: t("Present a topic"),
    questionsAboutYou: t("Ask and answer questions about yourselves"),
    rolePlay: t("Act out a situation"),
    shortPresentation: t("Give a short presentation"),
    surveyOpinion: t("Give your view on survey results"),
    talk: t("Give a talk"),
    talkAboutTopic: t("Talk about a topic"),
    talkAboutYourself: t("Talk about yourself"),
    talkWithExaminer: t("Talk with the examiner"),
    weighProposals: t("Weigh up proposals and discuss them"),
  };

  return (task: Pick<SpeakingTaskView, "activity" | "name">) =>
    activities[task.activity] ?? task.name;
}

/** Always marked as the AI. */
export function useTaskRoleLabel() {
  const t = useExtracted();

  return (role: SpeakingTaskView["role"]) =>
    role === "partner" ? t("With another candidate (AI)") : t("With an examiner (AI)");
}

export function useTaskRoleNoun() {
  const t = useExtracted();

  return (role: SpeakingTaskView["role"]) =>
    role === "partner" ? t("other candidate (AI)") : t("examiner (AI)");
}

export function useEstimateText() {
  const t = useExtracted();
  const format = useFormatter();
  const span = useFormatRange();

  const number = (value: number) => format.number(value, { maximumFractionDigits: POINT_DIGITS });

  return (estimate: SpeakingEstimate): string => {
    if (estimate.display === "letter") {
      return span(estimate.high, estimate.low);
    }

    const range = span(number(estimate.low), number(estimate.high));
    const max = number(estimate.max);

    return estimate.display === "points"
      ? t("{range} of {max} points", { max, range })
      : t("{range} of {max}", { max, range });
  };
}

export function useStandingText() {
  const t = useExtracted();

  return (standing: Standing, level: string) => {
    const texts = {
      at: t("At {level}", { level }),
      below: t("Below {level}", { level }),
      near: t("Near {level}", { level }),
    };

    return texts[standing];
  };
}
