"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { Surface } from "@zoonk/learn/_components/surface";
import { CopyButton } from "@zoonk/learner-web/components/copy-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { AppWindowIcon, SquareTerminalIcon } from "lucide-react";
import { OutsideToolRow } from "./outside-tool-row";

type OutsideLink = { href: string; label: string };

const PLACE_ICONS = {
  app: <AppWindowIcon aria-hidden="true" />,
  terminal: <SquareTerminalIcon aria-hidden="true" />,
};

/** What to copy, the steps with it, and where to paste it. `others` are the tool's other places. */
export function ToolGuide({
  copy,
  open,
  others,
  steps,
}: {
  copy: { label: string; value: string };
  open?: OutsideLink;
  others: (OutsideLink & { place: keyof typeof PLACE_ICONS })[];
  steps: string[];
}) {
  return (
    <>
      <Surface className="flex min-h-14 flex-row items-center gap-3 px-4 py-2">
        <code className="min-w-0 flex-1 text-sm wrap-anywhere">{copy.value}</code>
        <CopyButton {...copy} />
      </Surface>

      <ol className="flex flex-col gap-4 text-sm">
        {steps.map((step, index) => (
          <li className="flex gap-3" key={step}>
            <span aria-hidden="true" className="text-muted-foreground w-2 tabular-nums">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>

      <ListGroup>
        {others.map(({ href, label, place }) => (
          <OutsideToolRow href={href} icon={PLACE_ICONS[place]} key={href} name={label} />
        ))}
      </ListGroup>

      {open && (
        <BottomBar>
          <BottomBarActions>
            <EnterLink href={open.href} link={DocumentLink} size="lg">
              {open.label}
            </EnterLink>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
