import { type FigureContent } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { RichTable } from "@zoonk/learn/_components/rich-table";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { keyedByPosition } from "../../activities/_utils/position-keys";
import { type ActivityExplore } from "../../activities/activity-explore";

const explore = createOnDemand(() => import("../../activities/activity-explore"));

function FigureActivity(props: React.ComponentProps<typeof ActivityExplore>) {
  const { ActivityExplore } = explore.useRequiredModule();
  return <ActivityExplore {...props} />;
}

export function FigureBody({
  content,
  ...props
}: {
  content: FigureContent;
  fallback?: React.ReactNode;
  labelId: string;
}) {
  const t = useExtracted();

  if (content.template === "table") {
    return (
      <RichTable
        align={[]}
        header={content.fields.headings}
        label={t("Table")}
        renderCell={(cell) => <LessonRichText text={cell} />}
        rows={content.fields.rows}
      />
    );
  }

  if (content.template === "workedSteps") {
    return (
      <ol className="flex list-decimal flex-col gap-2 ps-5">
        {keyedByPosition(content.fields.steps, (step) => step).map(({ item, key }) => (
          <li key={key}>
            <LessonRichText text={item} />
          </li>
        ))}
      </ol>
    );
  }

  return <FigureActivity content={content} {...props} />;
}
