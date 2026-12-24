import { ownRoute } from "@/lib/own-route";
import { keepPlace } from "@zoonk/core/teams/lessons/play-lesson";

export const POST = ownRoute("teams-lesson-places", keepPlace);
