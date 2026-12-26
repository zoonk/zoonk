import { lessonRoute } from "@/lib/own-route";
import { answerGiven } from "@zoonk/core/teams/lessons/answer-given";

export const POST = lessonRoute("teams-lesson-answers", answerGiven);
