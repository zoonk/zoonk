"use client";

import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "@zoonk/learn/_components/list-group";
import { PageSection } from "@zoonk/learn/_components/page";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";

/** What the company took off its page, folded under what's on it. */
export function FoldedRows({
  children,
  count,
  icon,
  title,
}: {
  /** Its rows, each an `li`. */
  children: React.ReactNode;
  count: number;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <PageSection aria-label={title}>
      <Collapsible>
        <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
          <ListRowIcon>{icon}</ListRowIcon>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{count}</ListRowTrailing>
          </ListRowBody>
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent className={ROW_FOLD_CLASS}>
          <ListGroup as="ul" className="border-t">
            {children}
          </ListGroup>
        </CollapsibleContent>
      </Collapsible>
    </PageSection>
  );
}
