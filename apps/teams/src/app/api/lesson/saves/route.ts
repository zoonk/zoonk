import { ownRoute } from "@/lib/own-route";
import { saveGivenLesson } from "@zoonk/core/teams/lessons/saved-lessons";

export const POST = ownRoute("teams-lesson-saves", saveGivenLesson);
