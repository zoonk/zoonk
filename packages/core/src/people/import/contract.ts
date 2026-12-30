import { z } from "zod";

export const pageImportInputSchema = z
  .object({
    pathname: z
      .string()
      .min(1)
      .meta({ description: "The uploaded CV's pathname, a PDF or a DOCX" }),
  })
  .strict()
  .meta({ id: "PageImportInput" });

/** `openCv`: the file. `findWork`: what it says. `fillPage`: their page. */
export type CvImportStepName = "cvReady" | "fillPage" | "findWork" | "openCv";

export const CV_READY_STEP: CvImportStepName = "cvReady";
