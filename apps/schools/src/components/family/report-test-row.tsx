"use client";

import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "@zoonk/learn/_components/list-group";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { SkillLine } from "../tests/skill-heading";
import { type Report } from "./child-report";

/** How a test went, and a press away what they got of each skill it asked. */
export function TestRow({
  test: { outOf, points, skills, title },
}: {
  test: Report["tests"][number];
}) {
  const t = useExtracted();
  const format = useFormatNumber();

  const row = (
    <>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {t("{points} of {all}", { all: format(outOf), points: format(points) })}
      </ListRowTrailing>
    </>
  );

  if (!skills.some(({ skill }) => skill)) {
    return <ListRow>{row}</ListRow>;
  }

  return (
    <Collapsible>
      <CollapsibleTrigger className={cn(LIST_ROW_INTERACTIVE_CLASS, "items-center")}>
        {row}
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent className={ROW_FOLD_CLASS}>
        <ul className="flex flex-col gap-2.5 ps-4 pt-1 pb-4">
          {skills.map(({ skill, ...got }) => (
            <li key={skill?.id ?? ""}>
              <SkillLine {...got} className="text-muted-foreground text-sm" skill={skill} />
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
