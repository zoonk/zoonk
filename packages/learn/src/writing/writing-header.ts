"use client";

import { type WritingPrompt } from "@zoonk/core/exams/essays/writing-contract";
import { useExtracted } from "next-intl";
import { type StudyBlock } from "../session/session-types";

type WritingUnit = WritingPrompt["unit"];

/** Where a task sits in the exam's written test, as the server says it before any question is assigned. */
export type WritingTaskPlace = NonNullable<StudyBlock["writingTask"]>;

/**
 * A writing task by the name a learner knows it: a whole answer by its line limit when that tells
 * it apart ("Answer the 30-line question"), else by its place in the test; a drill as its own short
 * exercise, so the two never share a name on one list. Without its place, the block's own title.
 */
export function useWritingTaskTitle() {
  const t = useExtracted();

  return function writingTitle({
    task,
    title,
    unit,
  }: {
    task?: WritingTaskPlace | null;
    title: string | null;
    unit?: WritingUnit;
  }): string {
    if (unit === "drill") {
      return t({
        description:
          "A few minutes of writing after a lesson, using what it just taught, such as one paragraph of an exam answer.",
        message: "Short writing exercise",
      });
    }

    if (task?.distinctLines && task.lines) {
      return t({
        description:
          "A task's name that asks the learner to write their whole answer to one question of an exam's written test, named by the answer's line limit, such as 30 lines. A verb, as in a to-do list.",
        message: "Answer the {lines}-line question",
        values: { lines: String(task.lines) },
      });
    }

    if (task && task.total > 1) {
      return t({
        description:
          "A task's name that asks the learner to write their whole answer to one question of an exam's written test whose questions share a line limit, named by its place in the test. A verb, as in a to-do list.",
        message: "Answer question {number}",
        values: { number: String(task.number) },
      });
    }

    if (task) {
      return t({
        description:
          "A task's name that asks the learner to write their whole answer to the only question of an exam's written test. A verb, as in a to-do list.",
        message: "Answer the question",
      });
    }

    return title ?? t("Writing practice");
  };
}

/**
 * A task named where it labels something rather than asks for it, such as its points on the
 * written test's page: "The 30-line question", "Question 2", or the notice's name without its place.
 */
export function useWritingTaskName() {
  const t = useExtracted();

  return function writingTaskName({
    task,
    title,
  }: {
    task?: WritingTaskPlace | null;
    title: string;
  }): string {
    if (task?.distinctLines && task.lines) {
      return t({
        description:
          "One question of an exam's written test, named by its line limit, such as 30 lines.",
        message: "The {lines}-line question",
        values: { lines: String(task.lines) },
      });
    }

    if (task && task.total > 1) {
      return t("Question {number}", { number: String(task.number) });
    }

    return task
      ? t({ description: "The only question of an exam's written test.", message: "The question" })
      : title;
  };
}

/** The screen's header: what kind of writing this is. The topic is the page's own title. */
export function useHeaderLabel(writing: Pick<WritingPrompt, "unit">): string {
  const t = useExtracted();
  return writing.unit === "drill" ? t("Writing practice") : t("Written answer");
}
