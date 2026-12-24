import { ownRoute } from "@/lib/own-route";
import { keepClock } from "@zoonk/core/teams/lessons/play-lesson";

export const POST = ownRoute("teams-lesson-clocks", keepClock);
