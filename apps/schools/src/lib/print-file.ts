import {
  PAPERS_MISSING_HEADER,
  type PapersToPrint,
} from "@zoonk/core/schools/marks/papers-to-print";
import { httpStatus } from "@zoonk/utils/http-status";
import { type z } from "zod";

type Asked = Omit<PapersToPrint, "schoolId">;

/** A class's papers, or a school's, as one file. Each class is asked for as whoever opened this. */
export async function printFile({
  print,
  request,
  schema,
}: {
  print: (asked: Asked) => Promise<Response | null>;
  request: Request;
  schema: z.ZodType<Asked>;
}): Promise<Response> {
  const { searchParams } = new URL(request.url);

  const asked = schema.safeParse({
    classIds: searchParams.getAll("class"),
    sides: Number(searchParams.get("sides") ?? 1),
    termKey: searchParams.get("term"),
  });

  const printed = asked.success ? await print(asked.data) : null;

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
