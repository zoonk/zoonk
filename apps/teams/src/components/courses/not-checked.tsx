import {
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type SeenTraining } from "./course-draft";

/** It's whole, and nobody could look at it since its rules or its lessons changed. */
export function waitsForCheck({ editions: [first], left }: SeenTraining): boolean {
  return left.isUnchecked && first?.isGoing === false && !left.isEmpty && left.unwritten === 0;
}

export function NotChecked() {
  const t = useExtracted();

  return (
    <ListRow>
      <ListRowIcon>
        <CircleAlertIcon className="text-warning" />
      </ListRowIcon>
      <ListRowContent className="py-3">
        <ListRowTitle className="text-base">
          {t({
            description:
              "[unchecked-course] Nobody compared a course with the documents and rules a company gave for it yet.",
            message: "Not checked yet",
          })}
        </ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}
