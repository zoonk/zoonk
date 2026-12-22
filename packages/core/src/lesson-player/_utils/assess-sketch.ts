import "server-only";
import { Buffer } from "node:buffer";
import { type SketchEvidence } from "@zoonk/ai/tasks/grading/sketch-feedback";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import sharp from "sharp";
import { type ActivityContentFor } from "../../library/activities/activity-templates";
import {
  type SketchPoint,
  inkRemaining,
  sketchPhotoAttempt,
  sketchSubmissionSchema,
} from "../../library/activities/sketch-contract";
import { isOwnUploadPathname } from "../../library/sources/create-upload-token";
import { matchesSourceImageSignature } from "../../library/sources/source-image-signature";
import { MAX_SKETCH_PHOTO_BYTES } from "../../library/sources/source-limits";
import { readUploadedBlob } from "../../library/sources/upload-blob";
import { type LessonStepCheckInput } from "../contract";
import { NOT_CHECKED } from "./check-results";
import { gradeAnswerOnce } from "./grade-answer-once";
import { practiceFeedback } from "./practice-feedback";

const SIDE = 512;
const LABEL = 224;
type Content = ActivityContentFor<"sketch">;

type Submission = {
  attemptId: string;
  content: Content;
  input: LessonStepCheckInput;
  row: { lessonId: string };
  step: { id: string };
  userId: string;
};

async function render(strokes: SketchPoint[][]) {
  const path = strokes
    .map((line) => `M${line.map(({ x, y }) => `${x * SIDE} ${y * SIDE}`).join(" ")}`)
    .join(" ");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDE}" height="${SIDE}"><path d="${path}" stroke="black" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="6"/></svg>`;
  return sharp(Buffer.from(svg)).flatten({ background: "white" }).jpeg().toBuffer();
}

async function readPhoto(pathname: string, userId: string) {
  if (!isOwnUploadPathname({ pathname, userId })) {
    return null;
  }

  const { data, error } = await safeAsync(async () => {
    const blob = await readUploadedBlob(pathname);

    if (
      blob?.contentType !== "image/jpeg" ||
      blob.bytes.length > MAX_SKETCH_PHOTO_BYTES ||
      !matchesSourceImageSignature(blob)
    ) {
      return null;
    }

    return sharp(blob.bytes, { limitInputPixels: 16_000_000 })
      .autoOrient()
      .resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" })
      .jpeg()
      .toBuffer();
  });

  if (error) {
    logWarning("Could not read the sketch photo for comparison.", error);
  }

  return data;
}

function assessment({ subject, present }: SketchEvidence, { criteria }: Content["fields"]) {
  if (subject !== "drawing") {
    return { points: [], right: false, subject };
  }

  if (present.length !== criteria.length) {
    return null;
  }

  const strength = criteria.find((_, i) => present[i])?.strength;
  const revision = criteria.find((_, i) => !present[i])?.revision;

  return {
    points: [...(strength ? [strength] : []), ...(revision ? [revision] : [])],
    right: !revision,
    subject,
  };
}

async function inspect({ attemptId, userId, content, row }: Submission, image: Uint8Array) {
  return practiceFeedback({
    attemptId,
    kind: "sketch",
    lessonId: row.lessonId,
    request: async (abortSignal) => {
      const { inspectSketch } = await import("@zoonk/ai/tasks/grading/sketch-feedback");

      const response = await inspectSketch({
        abortSignal,
        analytics: { contentScope: "personal", distinctId: userId },
        image,
        prompt: content.prompt,
        relations: content.fields.criteria.map((item) => item.strength),
      });

      return assessment(response.data, content.fields);
    },
  });
}

async function grade(submission: Submission) {
  const {
    input: { answer },
    userId,
    content,
  } = submission;

  if (answer.kind !== "activity") {
    return null;
  }

  const drawing = sketchSubmissionSchema.safeParse(answer.answer).data;

  if (
    !drawing ||
    (drawing.kind === "sketchPhoto" &&
      sketchPhotoAttempt(drawing.pathname) !== submission.input.attemptId)
  ) {
    return null;
  }

  const strokes = drawing.kind === "sketch" ? drawing.strokes : [];

  if (drawing.kind === "sketch" && inkRemaining(strokes) > 0) {
    return null;
  }

  const image =
    drawing.kind === "sketch" ? await render(strokes) : await readPhoto(drawing.pathname, userId);

  if (!image) {
    return null;
  }

  const result = await inspect(submission, image);

  // The temporary private upload expires on its own. Only this small JPEG lives with the answer.
  const reduced =
    drawing.kind === "sketchPhoto"
      ? await sharp(image).resize(LABEL, LABEL, { fit: "inside" }).jpeg().toBuffer()
      : null;

  const thumbnail = reduced?.toString("base64");

  return {
    ...NOT_CHECKED,
    feedback: content.check.kind === "explore" ? content.check.explanation : null,
    readings: {
      ...(result && { assessment: result }),
      ...(thumbnail && { thumbnail }),
      kind: "sketch" as const,
      strokes,
    },
  };
}

export async function assessSketch(submission: Submission) {
  const { attemptId, input, step, userId } = submission;

  return gradeAnswerOnce({
    admission: "assist",
    answer: input.answer,
    attemptId,
    durationMs: input.durationMs,
    grade: () => grade(submission),
    stepId: step.id,
    subject: { lessonId: submission.row.lessonId },
    userId,
  });
}
