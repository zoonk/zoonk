import { printFile } from "@/lib/print-file";
import { papersToPrintSchema, printPapers } from "@zoonk/core/schools/marks/papers-to-print";

const schema = papersToPrintSchema.omit({ schoolId: true });

/** Report cards. */
export function GET(request: Request) {
  return printFile({ print: printPapers, request, schema });
}
