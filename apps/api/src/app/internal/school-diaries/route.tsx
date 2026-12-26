import { withApiErrorBoundary } from "@/lib/api-handler";
import { readBody } from "@/lib/request-input";
import { printForSchool } from "@/lib/schools/print-for-school";
import {
  diariesToPrintSchema,
  readDiariesToPrint,
} from "@zoonk/core/schools/diary/diaries-to-print";
import { ClassDiary } from "@zoonk/print/documents/class-diary";
import { getPaper } from "@zoonk/utils/paper-size";

function printDiaries(request: Request) {
  return printForSchool(request, async () => {
    const asked = await readBody(request, diariesToPrintSchema);
    const diaries = await readDiariesToPrint(asked);
    const [first] = diaries;

    if (!first) {
      return null;
    }

    return {
      items: diaries.map(({ content, id, language, place, school }) => ({
        content: (
          <ClassDiary
            {...content}
            id={id}
            lang={language}
            paper={getPaper(place)}
            school={school}
          />
        ),
        id,
      })),
      lang: first.language,
      nameOf: (id) => {
        const one = diaries.find((diary) => diary.id === id);
        return one ? [one.content.subjects, ...one.content.details].join(" · ") : "";
      },
      sides: asked.sides,
      title: first.content.title,
    };
  });
}

export const POST = withApiErrorBoundary("/internal/school-diaries", printDiaries);
