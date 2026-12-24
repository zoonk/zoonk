import { ownRoute } from "@/lib/own-route";
import { answerLesson } from "@zoonk/core/teams/lessons/play-lesson";

export const POST = ownRoute("teams-lesson-answers", answerLesson);
