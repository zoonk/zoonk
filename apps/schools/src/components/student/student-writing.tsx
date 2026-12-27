import { getWritingRoad } from "@zoonk/core/schools/writing/get-writing";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { WritingRoad } from "../writing/writing-road";

/** How a child came to write, for whoever may see their work. Nothing before their first check. */
export async function StudentWriting({ personId }: { personId: string }) {
  const [t, answer] = await Promise.all([getExtracted(), getWritingRoad({ personId })]);

  return answer.status === "ready" && answer.data ? (
    <PageSection className="gap-4">
      <PageSectionTitle>
        {t({ description: "Over how one child has learned to write so far.", message: "Writing" })}
      </PageSectionTitle>
      <WritingRoad road={answer.data} />
    </PageSection>
  ) : null;
}
