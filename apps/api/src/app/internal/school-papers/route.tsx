import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { printForSchool } from "@/lib/schools/print-for-school";
import { papersToPrintSchema, readPapersToPrint } from "@zoonk/core/schools/marks/papers-to-print";
import { ReportCard } from "@zoonk/print/documents/report-card";
import { getPaper } from "@zoonk/utils/paper-size";

function printPapers(request: Request) {
  return printForSchool(request, async () => {
    const asked = await readBody(request, papersToPrintSchema);
    const papers = await readPapersToPrint(asked);
    const [first] = papers;

    if (!first) {
      return null;
    }

    return {
      items: papers.map(({ card, id, language, place, school }) => ({
        content: (
          <ReportCard {...card} id={id} lang={language} paper={getPaper(place)} school={school} />
        ),
        id,
      })),
      lang: first.language,
      nameOf: (id) => papers.find((one) => one.id === id)?.card.student ?? "",
      sides: asked.sides,
      title: first.card.details[0] ?? "",
    };
  });
}

export const POST = withApiErrorBoundary("/internal/school-papers", printPapers);
