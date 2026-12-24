"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { SchoolCrest } from "../class/school-crest";
import { CardFrame } from "./card-frame";
import { type WaitingLine } from "./use-waiting-lines";

/** The one thing to do first. Who asked for someone is never fetched ahead, since opening it is written down. */
export function WaitingCard({
  line: { action, end, href, kind, quantity, school, title },
}: {
  line: WaitingLine;
}) {
  return (
    <CardFrame>
      <div className="flex min-w-0 flex-col gap-1.5">
        {school && <SchoolCrest className="size-5" isNamed school={school} />}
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
        {end && !quantity?.startsWith(end) && (
          <p className="text-muted-foreground font-mono text-sm wrap-anywhere">{end}</p>
        )}
      </div>
      <EnterLink
        aria-label={`${action}: ${title}`}
        className="shrink-0"
        href={href}
        prefetch={kind === "ask" ? false : undefined}
        size="lg"
      >
        {action}
      </EnterLink>
    </CardFrame>
  );
}

export function WaitingRow({
  line: { end, href, icon: Icon, kind, school, title },
}: {
  line: WaitingLine;
}) {
  return (
    <ListRowLink href={href} prefetch={kind === "ask" ? false : undefined}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>
        {end}
        {school && <SchoolCrest className="size-5" isNamed school={school} />}
      </ListRowTrailing>
    </ListRowLink>
  );
}
