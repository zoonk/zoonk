import { changeRoute } from "@/lib/change-route";
import { finishReading, startReading } from "@zoonk/core/schools/reading/read-aloud";
import { switchSigning } from "@zoonk/core/schools/signing/switch-signing";
import { takeCertificate } from "@zoonk/core/schools/student/own-certificates";
import { pickBuddy } from "@zoonk/core/schools/student/pick-buddy";
import { answerTest, beatTest, handInTest, startTest } from "@zoonk/core/schools/tests/take-test";
import {
  handIn,
  keepDraft,
  removeWorkFile,
  takeBackHandIn,
} from "@zoonk/core/schools/work/hand-in";
import { answerPractice, finishPractice, startPractice } from "@zoonk/core/schools/work/practice";

/** What a student does in work they were given, each by its capability's own name. */
export const POST = changeRoute("studentWorkRoute", [
  answerPractice,
  answerTest,
  beatTest,
  finishPractice,
  finishReading,
  handIn,
  handInTest,
  keepDraft,
  pickBuddy,
  removeWorkFile,
  startPractice,
  startReading,
  startTest,
  switchSigning,
  takeBackHandIn,
  takeCertificate,
]);
