"use client";

import {
  ListRow,
  ListRowBody,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

/** A name, how far it is, and the number. */
export function ShareBar({
  aside,
  name,
  share,
  under,
  value,
}: {
  /** What it was before, or by how much it moved. Left out where nothing is compared, and empty where this can't be. */
  aside?: string;
  name: string;
  share: number;
  /** One small thing about it, under its name. */
  under?: string;
  /** The number as it's written, where it isn't a percent. */
  value?: string;
}) {
  const toShare = useFormatShare();

  return (
    <ListRowBody>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {under && <ListRowDescription className="tabular-nums">{under}</ListRowDescription>}
      </ListRowContent>
      <span className="flex min-w-0 items-center gap-3">
        {aside !== undefined && (
          <span className="text-muted-foreground w-8 shrink-0 text-end font-mono text-xs tabular-nums">
            {aside}
          </span>
        )}
        <Meter as="span" className="w-20 shrink-0 sm:w-48">
          <MeterFill as="span" share={share} />
        </Meter>
        <ListRowTrailing className="w-14 justify-end font-mono tabular-nums">
          {value ?? toShare(share)}
        </ListRowTrailing>
      </span>
    </ListRowBody>
  );
}

/** A class or a school beside itself before, by its name and never by its number. */
export function GroupRow({
  aside,
  href,
  isBesideLinks = false,
  isWriting = false,
  name,
  share,
  under,
  value,
}: {
  aside?: string;
  /** What it opens. A group too small to say opens nothing. */
  href?: string;
  /** Others in its list open something, so its end lines up with theirs. */
  isBesideLinks?: boolean;
  /** Nothing was answered there, and it opens on how they write. */
  isWriting?: boolean;
  name: string;
  share: number | null;
  under?: string;
  value?: string;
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
        <ListRowTrailing className="font-sans">{t("Too few students to say")}</ListRowTrailing>
        {isBesideLinks && <ListRowChevronSpace />}
      </ListRow>
    );
  }

  const bar = <ShareBar aside={aside} name={name} share={share} under={under} value={value} />;
  return href ? <ListRowLink href={href}>{bar}</ListRowLink> : <ListRow>{bar}</ListRow>;
}
