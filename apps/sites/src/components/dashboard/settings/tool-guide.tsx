"use client";

import { CopyButton } from "@zoonk/dashboard/page/copy-button";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Surface } from "@zoonk/learn/_components/surface";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { AppWindowIcon, ExternalLinkIcon, SquareTerminalIcon } from "lucide-react";

type OutsideLink = { href: string; label: string };

const PLACE_ICONS = { app: AppWindowIcon, terminal: SquareTerminalIcon };

function OtherPlace({ href, label, place }: OutsideLink & { place: keyof typeof PLACE_ICONS }) {
  const Icon = PLACE_ICONS[place];

  return (
    <a
      className="hover:text-muted-foreground flex items-center gap-3 py-2 text-sm font-medium"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      <Icon aria-hidden="true" className="text-muted-foreground size-4" />
      {label}
      <ExternalLinkIcon aria-hidden="true" className="text-muted-foreground ms-auto size-4" />
    </a>
  );
}

/** What to copy, the steps with it, and where to paste it. `others` are the tool's other places. */
export function ToolGuide({
  copy,
  open,
  others,
  steps,
}: {
  copy: { label: string; value: string };
  open?: OutsideLink;
  others: React.ComponentProps<typeof OtherPlace>[];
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

      <div className="flex flex-col">
        {others.map((other) => (
          <OtherPlace key={other.href} {...other} />
        ))}
      </div>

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
