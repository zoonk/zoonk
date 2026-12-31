"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { SchoolCrest } from "../class/school-crest";
import { CardFrame } from "./card-frame";
import { RemindButton } from "./remind-button";
import { type WaitingLine } from "./use-waiting-lines";

/** The one thing to do first. Who asked for someone is never fetched ahead, since opening it is written down. */
export function WaitingCard({
  line: { action, end, href, icon: Icon, kind, quantity, remind, school, title, until },
}: {
  line: WaitingLine;
}) {
  return (
    <CardFrame>
      <div className="flex min-w-0 flex-col gap-1.5">
        {school && !until && <SchoolCrest className="size-5" isNamed school={school} />}
        {until && (
          <p className="text-muted-foreground mb-1.5 flex items-center gap-2.5 text-sm">
            <Icon aria-hidden="true" className="text-foreground size-5" />
            {until}
            {school && <SchoolCrest className="size-5" isNamed school={school} />}
          </p>
        )}
        {quantity && <BigQuantity>{quantity}</BigQuantity>}
        <h2
          className={
            quantity
              ? "text-base font-medium"
              : "text-2xl font-semibold tracking-tight text-balance wrap-anywhere"
          }
        >
          {title}
        </h2>
        {end && !quantity?.includes(end) && (
          <p
            className={cn(
              "text-muted-foreground wrap-anywhere",
              until || remind || kind === "families" ? "text-base" : "font-mono text-sm",
            )}
          >
            {end}
          </p>
        )}
      </div>
      {remind ? (
        <RemindButton isMain remind={remind} />
      ) : (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page.
        <EnterLink
          aria-label={`${action}: ${title}`}
          className="shrink-0"
          href={href}
          prefetch={kind === "ask" ? false : undefined}
          size="lg"
        >
          {action}
        </EnterLink>
      )}
    </CardFrame>
  );
}

export function WaitingRow({
  line: { end, href, icon: Icon, kind, remind, school, title, until },
}: {
  line: WaitingLine;
}) {
  if (remind) {
    return (
      <ListRow>
        <ListRowIcon>
          <Icon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
          <ListRowDescription>{end}</ListRowDescription>
        </ListRowContent>
        <RemindButton remind={remind} />
      </ListRow>
    );
  }

  return (
    <ListRowLink href={href} prefetch={kind === "ask" ? false : undefined}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {until && <ListRowDescription>{until}</ListRowDescription>}
      </ListRowContent>
      <ListRowTrailing>
        {end}
        {school && <SchoolCrest className="size-5" isNamed school={school} />}
      </ListRowTrailing>
    </ListRowLink>
  );
}
