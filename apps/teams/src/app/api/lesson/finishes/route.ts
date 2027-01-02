import { ownRoute } from "@/lib/own-route";
import { finishLesson } from "@zoonk/core/teams/lessons/finish-lesson";

export const POST = ownRoute("teams-lesson-finishes", finishLesson);
