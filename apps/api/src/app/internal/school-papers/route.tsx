import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import { FOLLOW_UP_SECRET_HEADER } from "@zoonk/core/follow-ups/follow-up-contract";
import {
  PAPERS_MISSING_HEADER,
  papersToPrintSchema,
  readPapersToPrint,
} from "@zoonk/core/schools/marks/papers-to-print";
import { ReportCard } from "@zoonk/print/documents/report-card";
import { getPaper } from "@zoonk/print/paper";
import { printSet } from "@zoonk/print/server/print-set";
import { matchesSharedSecret } from "@zoonk/utils/shared-secret";

/** Report cards as one file for the printer. The schools app checked who asks, class by class. */
async function printPapers(request: Request) {
  if (
    !matchesSharedSecret(
      process.env.APP_FOLLOW_UP_SECRET,
      request.headers.get(FOLLOW_UP_SECRET_HEADER),
    )
  ) {
    return errors.unauthorized();
  }

  const asked = await readBody(request, papersToPrintSchema);

  return runWithAiClosed(async () => {
    const papers = await readPapersToPrint(asked);
    const [first] = papers;

    if (!first) {
      return errors.notFound();
    }

    const { missing, pdf } = await printSet({
      items: papers.map(({ card, id, language, place, school }) => ({
        content: (
          <ReportCard {...card} id={id} lang={language} paper={getPaper(place)} school={school} />
        ),
        id,
      })),
      lang: first.language,
      sides: asked.sides,
      title: first.card.details[0] ?? "",
    });

    if (!pdf) {
      throw new Error("None of the report cards could be drawn", { cause: missing[0]?.error });
    }

    const names = missing.flatMap(
      ({ id }) => papers.find((one) => one.id === id)?.card.student ?? [],
    );

    return new Response(Uint8Array.from(pdf), {
      headers: {
        [PAPERS_MISSING_HEADER]: encodeURIComponent(names.join(", ")),
        "content-type": "application/pdf",
      },
    });
  });
}

export const POST = withApiErrorBoundary("/internal/school-papers", printPapers);
