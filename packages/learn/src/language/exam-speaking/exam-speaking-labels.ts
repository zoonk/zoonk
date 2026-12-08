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
    language: t({
      description:
        "[speaking-criterion] A criterion for the learner’s use of language in a speaking assessment.",
      id: "speakingCriterionLanguage",
      message: "Language",
    }),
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
    argueView: t({
      description: "What a speaking exam task asks",
      message: "Argue a point of view",
    }),
    collaborative: t({
      description: "What a speaking exam task asks",
      message: "Work on a task together",
    }),
    conversation: t({
      description: "What a speaking exam task asks",
      message: "Take part in a conversation",
    }),
    debate: t({ description: "What a speaking exam task asks", message: "Debate" }),
    describePhoto: t({
      description: "What a speaking exam task asks",
      message: "Describe a photo",
    }),
    describePhotoAndTalk: t({
      description: "What a speaking exam task asks",
      message: "Describe a photo and talk about it",
    }),
    discussion: t({ description: "What a speaking exam task asks", message: "Discuss a topic" }),
    exchangeInformation: t({
      description: "What a speaking exam task asks",
      message: "Ask for and give information",
    }),
    headlines: t({
      description: "What a speaking exam task asks",
      message: "Discuss news headlines",
    }),
    imaginePhoto: t({
      description: "What a speaking exam task asks",
      message: "Imagine the scene in a photo and talk about it",
    }),
    interview: t({
      description: "What a speaking exam task asks",
      message: "Answer questions about yourself",
    }),
    interviewOnTalk: t({
      description: "What a speaking exam task asks",
      message: "Answer questions on your talk",
    }),
    interviewOnTopic: t({
      description: "What a speaking exam task asks",
      message: "Answer questions on a topic",
    }),
    introduceYourself: t({
      description: "What a speaking exam task asks",
      message: "Introduce yourself",
    }),
    makeRequests: t({
      description: "What a speaking exam task asks",
      message: "Make requests and respond to them",
    }),
    monologue: t({ description: "What a speaking exam task asks", message: "Talk on your own" }),
    monologueAndDiscussion: t({
      description: "What a speaking exam task asks",
      message: "Talk on your own, then discuss",
    }),
    negotiate: t({
      description: "What a speaking exam task asks",
      message: "Negotiate in a casual conversation",
    }),
    planTogether: t({
      description: "What a speaking exam task asks",
      message: "Plan something together",
    }),
    pointOfView: t({
      description: "What a speaking exam task asks",
      message: "Give your point of view",
    }),
    presentDocument: t({
      description: "What a speaking exam task asks",
      message: "Present a document",
    }),
    presentTopic: t({ description: "What a speaking exam task asks", message: "Present a topic" }),
    questionsAboutYou: t({
      description: "What a speaking exam task asks",
      message: "Ask and answer questions about yourselves",
    }),
    rolePlay: t({ description: "What a speaking exam task asks", message: "Act out a situation" }),
    shortPresentation: t({
      description: "What a speaking exam task asks",
      message: "Give a short presentation",
    }),
    surveyOpinion: t({
      description: "What a speaking exam task asks",
      message: "Give your view on survey results",
    }),
    talk: t({ description: "What a speaking exam task asks", message: "Give a talk" }),
    talkAboutTopic: t({
      description: "What a speaking exam task asks",
      message: "Talk about a topic",
    }),
    talkAboutYourself: t({
      description: "What a speaking exam task asks",
      message: "Talk about yourself",
    }),
    talkWithExaminer: t({
      description: "What a speaking exam task asks",
      message: "Talk with the examiner",
    }),
    weighProposals: t({
      description: "What a speaking exam task asks",
      message: "Weigh up proposals and discuss them",
    }),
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
