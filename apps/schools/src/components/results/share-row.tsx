"use client";

import {
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { useChangeText } from "./use-change-text";

/** A name, how far it is, and the number. */
export function ShareBar({
  change,
  name,
  share,
}: {
  /** In points. Left out where nothing is compared, and null where this one can't be. */
  change?: number | null;
  name: string;
  share: number;
}) {
  const toShare = useFormatShare();
  const toChange = useChangeText();

  return (
    <>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      {change !== undefined && (
        <span className="text-muted-foreground w-8 shrink-0 self-center text-end font-mono text-xs tabular-nums">
          {toChange(change)}
        </span>
      )}
      <Meter as="span" className="w-20 shrink-0 self-center sm:w-48">
        <MeterFill as="span" share={share} />
      </Meter>
      <ListRowTrailing className="w-14 justify-end font-mono tabular-nums">
        {toShare(share)}
      </ListRowTrailing>
    </>
  );
}

/** A class or a school beside itself before, by its name and never by its number. */
export function GroupRow({
  change,
  href,
  isBesideLinks = false,
  isWriting = false,
  name,
  share,
}: {
  change: number | null;
  /** What it opens. A group too small to say opens nothing. */
  href?: string;
  /** Others in its list open something, so its end lines up with theirs. */
  isBesideLinks?: boolean;
  /** Nothing was answered there, and it opens on how they write. */
  isWriting?: boolean;
  name: string;
  share: number | null;
}) {
  const t = useExtracted();

  if (isWriting && href) {
    return (
      <ListRowLink href={href}>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    );
  }

  if (share === null) {
    return (
      <ListRow>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>{t("Too few students to say")}</ListRowTrailing>
        {isBesideLinks && <ListRowChevronSpace />}
      </ListRow>
    );
  }

  const bar = <ShareBar change={change} name={name} share={share} />;
  return href ? <ListRowLink href={href}>{bar}</ListRowLink> : <ListRow>{bar}</ListRow>;
}
