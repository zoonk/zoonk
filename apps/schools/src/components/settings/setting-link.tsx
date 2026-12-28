"use client";

import { ListRowLink } from "@zoonk/learn/_components/list-group";
import { useSideColumn } from "@zoonk/learn/_utils/use-side-column";
import { useSelectedLayoutSegment } from "next/navigation";
import { Suspense } from "react";

type Props = {
  children: React.ReactNode;
  /** The one a wide screen opens before anything is picked. */
  isFirst?: boolean;
  setting: string;
};

function MarkedLink({ children, isFirst = false, setting }: Props) {
  const picked = useSelectedLayoutSegment();
  const isBeside = useSideColumn("place");
  const isOpen = picked === null ? isBeside && isFirst : picked === setting;

  return (
    <ListRowLink current={isOpen} href={`/settings/${setting}`}>
      {children}
    </ListRowLink>
  );
}

/** A row of the settings, marked while its page is open beside the list. */
export function SettingLink(props: Props) {
  return (
    <Suspense
      fallback={<ListRowLink href={`/settings/${props.setting}`}>{props.children}</ListRowLink>}
    >
      <MarkedLink {...props} />
    </Suspense>
  );
}
