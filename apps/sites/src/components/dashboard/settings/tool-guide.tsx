"use client";

import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Surface } from "@zoonk/learn/_components/surface";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { ExternalLinkIcon, SquareTerminalIcon } from "lucide-react";
import { CopyButton } from "../copy-button";

type OutsideLink = { href: string; label: string };

/** What to copy, the steps with it, and where to paste it. */
export function ToolGuide({
  copy,
  guide,
  open,
  steps,
}: {
  copy: { label: string; value: string };
  guide?: OutsideLink;
  open?: OutsideLink;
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

      {guide && (
        <a
          className="hover:text-muted-foreground flex items-center gap-3 py-2 text-sm font-medium"
          href={guide.href}
          rel="noreferrer"
          target="_blank"
        >
          <SquareTerminalIcon aria-hidden="true" className="text-muted-foreground size-4" />
          {guide.label}
          <ExternalLinkIcon aria-hidden="true" className="text-muted-foreground ms-auto size-4" />
        </a>
      )}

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
