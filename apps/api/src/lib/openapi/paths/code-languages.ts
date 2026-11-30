import { codeLanguageCatalogSchema } from "@zoonk/core/library/activities/programs/code-language-contract";

export const codeLanguagePaths = {
  "/code-languages": {
    get: {
      operationId: "listCodeLanguages",
      responses: {
        "200": {
          content: { "application/json": { schema: codeLanguageCatalogSchema } },
          description: "Programming languages and their syntax profiles",
        },
      },
      security: [],
      summary: "List code languages",
      tags: ["Code"],
    },
  },
};
