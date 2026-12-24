import { printFile } from "@/lib/print-file";
import { diariesToPrintSchema, printDiaries } from "@zoonk/core/schools/diary/diaries-to-print";

const schema = diariesToPrintSchema.omit({ schoolId: true });

/** Class diaries. */
export function GET(request: Request) {
  return printFile({ print: printDiaries, request, schema });
}
