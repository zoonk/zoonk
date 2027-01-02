import { ownRoute } from "@/lib/own-route";
import { sayItHelped } from "@zoonk/core/teams/lessons/say-it-helped";

export const POST = ownRoute("teams-lesson-helped", sayItHelped);
