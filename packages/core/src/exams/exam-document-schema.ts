import { z } from "zod";
import { EXAM_DOCUMENTS } from "./exam-document";

export const examDocumentSchema = z
  .enum(EXAM_DOCUMENTS)
  .meta({
    description:
      "What the exam's official documents are: `notice` for an exam a public notice announces, `guide` for a language certificate's official guide and site",
    id: "ExamDocument",
  });
