import { changeRoute } from "@/lib/change-route";
import { takeBackMessage } from "@zoonk/core/schools/messages/send-message";
import { savePlans } from "@zoonk/core/schools/teaching/save-plan";
import { takeBackWork } from "@zoonk/core/schools/work/give-work";

/** What "Undo" does on the page that comes after the one that made the change, which a Server Action isn't part of. */
export const POST = changeRoute("undoRoute", [savePlans, takeBackMessage, takeBackWork]);
