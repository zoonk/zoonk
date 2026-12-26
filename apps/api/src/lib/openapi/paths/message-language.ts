import { messageLanguageSchema } from "@zoonk/core/users/message-language-contract";
import { authenticatedErrors, jsonBody } from "../schemas/responses";

export const messageLanguagePaths = {
  "/me/message-language": {
    put: {
      description:
        "The learner switched the app's language on this device, so their study reminders and newsletter are written in it from now on. It turns nothing on. Send it only for a switch, since another device may show the app in another language.",
      operationId: "setCurrentUserMessageLanguage",
      requestBody: jsonBody(messageLanguageSchema),
      responses: { "204": { description: "Saved" }, ...authenticatedErrors },
      summary: "Set the language of the current user's messages",
    },
  },
};
