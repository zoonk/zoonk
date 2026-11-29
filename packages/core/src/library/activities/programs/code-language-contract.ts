import { z } from "zod";

export const codeLanguageDescriptorSchema = z.object({
  fileName: z.string().describe("The language's default program file name"),
  name: z.string().describe("The language's display name"),
  runsOnDevice: z.boolean().describe("Whether the program runs on the learner's device"),
});

const delimitersSchema = z.object({ close: z.string().min(1), open: z.string().min(1) });

const stringFormSchema = delimitersSchema.extend({
  escape: z.string().optional().describe("How a closing delimiter is escaped: backslash or double"),
  multiline: z.boolean().optional(),
  prefixes: z.array(z.string().min(1)).optional(),
});

const syntaxProfileSchema = z.object({
  blockComments: z.array(delimitersSchema),
  builtins: z.array(z.string()),
  flags: z.array(z.string()).optional().describe("Optional coloring rules"),
  ignoreCase: z.boolean(),
  keywords: z.array(z.string()),
  lineComments: z.array(z.string().min(1)),
  requires: z.array(z.string()).describe("Scanner behaviors needed for token boundaries"),
  strings: z.array(stringFormSchema),
});

const languageSchema = z.object({
  aliases: z.array(z.string()),
  id: z.string(),
  name: z.string(),
  syntax: syntaxProfileSchema,
});

export const codeLanguageCatalogSchema = z
  .object({ languages: z.array(languageSchema) })
  .meta({ id: "CodeLanguageCatalog" });
