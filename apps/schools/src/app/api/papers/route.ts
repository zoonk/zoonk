import {
  PAPERS_MISSING_HEADER,
  papersToPrintSchema,
  printPapers,
} from "@zoonk/core/schools/marks/papers-to-print";
import { httpStatus } from "@zoonk/utils/http-status";

const askedSchema = papersToPrintSchema.omit({ schoolId: true });

/** A class's report cards, or a school's, as one file. Each class is asked for as whoever opened this. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const asked = askedSchema.safeParse({
    classIds: searchParams.getAll("class"),
    sides: Number(searchParams.get("sides") ?? 1),
    termKey: searchParams.get("term"),
  });

  const printed = asked.success ? await printPapers(asked.data) : null;

  if (!printed) {
    return new Response(null, { status: httpStatus.notFound });
  }

  return new Response(printed.body, {
    headers: {
      [PAPERS_MISSING_HEADER]: printed.headers.get(PAPERS_MISSING_HEADER) ?? "",
      "cache-control": "private, no-store",
      "content-type": "application/pdf",
    },
  });
}
