import { codeLanguageCatalogSchema } from "@zoonk/core/library/activities/programs/code-language-contract";
import { jsonResponse } from "../schemas/responses";

export const codeLanguagePaths = {
  "/code-languages": {
    get: {
      operationId: "listCodeLanguages",
      responses: {
        "200": jsonResponse(
          codeLanguageCatalogSchema,
          "Programming languages and their syntax profiles",
        ),
      },
      security: [],
      summary: "List code languages",
    },
  },
};
