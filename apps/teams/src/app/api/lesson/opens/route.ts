import { ownRoute } from "@/lib/own-route";
import { openLesson } from "@zoonk/core/teams/lessons/play-lesson";

export const POST = ownRoute("teams-lesson-opens", openLesson);
