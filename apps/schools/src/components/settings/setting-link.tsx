"use client";

import { ListRowLink } from "@zoonk/learn/_components/list-group";
import { useSideColumn } from "@zoonk/learn/_utils/use-side-column";
import { useSelectedLayoutSegment } from "next/navigation";
import { Suspense } from "react";

type Props = {
  children: React.ReactNode;
  /** The one a wide screen opens before anything is picked. */
  isFirst?: boolean;
  inside?: readonly string[];
  setting: string;
};

function MarkedLink({ children, isFirst = false, inside, setting }: Props) {
  const picked = useSelectedLayoutSegment();
  const isBeside = useSideColumn("place");
  const isOpenByItself = picked === null && isBeside && isFirst;

  return (
    <ListRowLink
      className="min-h-12"
      current={isOpenByItself || picked === setting || Boolean(picked && inside?.includes(picked))}
      // Its own address would open another copy, and lose what somebody just typed in this one.
      href={isOpenByItself ? "/settings" : `/settings/${setting}`}
    >
      {children}
    </ListRowLink>
  );
}

/** A row of the settings, marked while its page is open beside the list. */
export function SettingLink(props: Props) {
  return (
    <Suspense
      fallback={
        <ListRowLink className="min-h-12" href={`/settings/${props.setting}`}>
          {props.children}
        </ListRowLink>
      }
    >
      <MarkedLink {...props} />
    </Suspense>
  );
}
