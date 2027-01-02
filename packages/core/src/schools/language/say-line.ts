import "server-only";
import { STUDENT_TRANSCRIBER } from "@zoonk/ai/_utils/ai-exit";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { loadGivenScreen } from "../../lesson-player/given-lesson";
import { type SpokenAudio, isValidSpokenAudio } from "../../library/language/_utils/spoken-audio";
import {
  MAX_SPOKEN_ANSWER_DURATION_MS,
  spokenAnswerGradeSchema,
} from "../../library/language/spoken-answer-contract";
import { matchSpokenAnswer } from "../../library/language/spoken-answer-match";
import { takeTry } from "../access/daily-tries";
import { defineSchoolChange } from "../access/define-school-capability";
import { workInSchool } from "../access/work-in-school";
import { askAboutStudent } from "../ai/ask-about-student";
import { defineSchoolTask } from "../phone/define-school-task";
import { holdLessonWork } from "../work/hold-work";
import { readLessonAnswer } from "../work/lesson-answers";
import { decideAnswer } from "../work/record-answers";
import { checkStudentAnswer } from "../work/student-lesson";

const attempt = z.strictObject({ attemptId: uuidSchema(), workId: uuidSchema() });

const spoken = attempt.extend({
  durationMs: z.int().min(0).max(MAX_SPOKEN_ANSWER_DURATION_MS),
  stepId: uuidSchema(),
  usedHelp: z.boolean().optional(),
});

const DAILY_LINES = 200;

async function hearLine(input: z.output<typeof spoken>, audio: SpokenAudio) {
  const { attemptId, workId, stepId } = input;

  if (!(await isValidSpokenAudio(audio))) {
    return { status: "unreadable" as const };
  }

  const screen = await loadGivenScreen(stepId);

  if (!screen || !("step" in screen.loaded) || screen.loaded.step.kind !== "spokenAnswer") {
    return { status: "notThere" as const };
  }

  const { language, targetText } = screen.loaded.step.content;

  const text = await askAboutStudent({
    ask: async ({ schoolId }) => {
      const work = await workInSchool(schoolId, async ({ db }) => {
        const held = await holdLessonWork(db, workId);

        if (
          !held ||
          held.assignment.lessonId !== screen.row.lessonId ||
          held.assignment.version !== screen.row.version ||
          held.work.state !== "started"
        ) {
          return null;
        }

        const saved = held.answers.find(
          (answer) => answer.submissionId === attemptId && answer.questionKey === stepId,
        );

        const heard = saved && readLessonAnswer(saved).answer;

        return {
          personId: held.work.personId,
          said: heard?.kind === "spokenAnswer" ? heard.text : null,
        };
      });

      if (!work || work.said !== null) {
        return work?.said ?? null;
      }

      if (
        !(await takeTry({ key: `school-speech:${workId}:${attemptId}`, limit: 1 })) ||
        !(await takeTry({ key: `school-lines:${work.personId}`, limit: DAILY_LINES }))
      ) {
        return null;
      }

      const response = await transcribeSpeech({
        analytics: { contentScope: "personal" },
        audio: audio.bytes,
        language,
        model: STUDENT_TRANSCRIBER,
      });

      return response.data.text;
    },
    tool: "readAloud",
    workId,
  });

  // Turned off meanwhile, past the day's limit or nobody answered: never their fault, so they aren't asked again.
  if (text === null) {
    return { status: "unheard" as const };
  }

  if (!text.trim()) {
    return { status: "noSpeech" as const };
  }

  const heard = await checkStudentAnswer({ ...input, answer: { kind: "spokenAnswer", text } });

  if (heard.status !== "checked") {
    return { status: "notThere" as const };
  }

  const { words, isCorrect, score } = matchSpokenAnswer({
    expected: targetText,
    heard: text,
    language,
  });

  return {
    grade: {
      attemptId,
      checked: heard.result.checked,
      disputeId: isCorrect ? null : attemptId,
      explanation: null,
      isCorrect,
      score: heard.result.score ?? score,
      transcript: text,
      words,
      wordsToPractice: [],
    },
    status: "graded" as const,
  };
}

export const sendSpokenLine = defineSchoolTask({
  files: "one",
  input: spoken,
  name: "sendSpokenLine",
  output: spokenAnswerGradeSchema,
  run: async (input, { files: [file] }) => {
    if (!file) {
      return { reason: "unreadable", status: "refused" };
    }

    const answer = await hearLine(input, { bytes: file.bytes, mediaType: file.type });

    if (answer.status === "graded") {
      return { data: answer.grade, status: "ready" };
    }

    if (answer.status === "notThere") {
      return { status: "notFound" };
    }

    return { reason: answer.status === "unheard" ? "unheard" : "unreadable", status: "refused" };
  },
});

export const dismissSpokenLine = defineSchoolChange({
  area: "learning",
  audiences: ["student"],
  input: attempt,
  isOnPhone: true,
  isOwnWork: true,
  name: "dismissSpokenLine",
  needsLessons: true,
  output: z.object({ dismissed: z.boolean() }),
  run: async ({ db }, { workId, attemptId }) => {
    const held = await holdLessonWork(db, workId);
    const row = held?.answers.find((one) => one.submissionId === attemptId);
    const spokenRow = row && readLessonAnswer(row).answer?.kind === "spokenAnswer";

    if (spokenRow && held?.work.state === "started" && row.verdict === "wrong") {
      await decideAnswer({
        answerId: row.id,
        db,
        markedById: null,
        points: null,
        verdict: "practice",
      });

      return { after: {}, before: {}, output: { dismissed: true } };
    }

    return {
      after: {},
      before: null,
      output: { dismissed: Boolean(spokenRow && row.verdict === "practice") },
    };
  },
  target: ({ workId }) => ({ work: workId }),
});
