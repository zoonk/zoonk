import { ownRoute } from "@/lib/own-route";
import { answerReturn } from "@zoonk/core/teams/lessons/returns";

export const POST = ownRoute("teams-lesson-returns", answerReturn);
