"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFocusOnRemovedControl } from "@zoonk/learn/_components/suggestion-focus";
import { useId, useRef } from "react";

/** Rows that each go away with a press, which leaves the focus on the next one. */
export function LeavingRowsSection({
  children,
  title,
}: {
  children: React.ReactNode;
  title: string;
}) {
  const id = useId();
  const section = useRef<HTMLElement>(null);
  useFocusOnRemovedControl(section, () => section.current?.querySelector("button") ?? null);

  return (
    <PageSection aria-labelledby={id} ref={section}>
      <PageSectionHeader>
        <PageSectionTitle id={id}>{title}</PageSectionTitle>
      </PageSectionHeader>
      <ListGroup>{children}</ListGroup>
    </PageSection>
  );
}
