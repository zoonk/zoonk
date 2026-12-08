"use client";

import { type PlanToolView } from "@zoonk/core/plans/plan-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { CalculatorIcon, CodeIcon, SheetIcon, TerminalIcon, WrenchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { usePlanScreen } from "./plan-context";
import { PlanToolSheet } from "./plan-tool-sheet";
import { useSystemName } from "./use-system-name";
import { useToolChoice } from "./use-tool-choice";

/** "Spreadsheet (Google Sheets or Excel)": the tool, then its usual choices. */
const CHOICES_PATTERN = /^(?<tool>.+?)\s*\((?<choices>[^()]+)\)$/u;

const ICONS = [
  { icon: CalculatorIcon, pattern: /calculat|calculad|rechner/iu },
  { icon: SheetIcon, pattern: /sheet|excel|planilha|hoja|tabell|tableur/iu },
  { icon: TerminalIcon, pattern: /terminal|shell|comand|command|konsole/iu },
  { icon: CodeIcon, pattern: /python|code|código|javascript|sql|editor|\bR\b/iu },
] as const;

/** Centered beside a name and its status, on the name's line once the choices add a third line. */
function ToolIcon({ firstLine, name }: { firstLine: boolean; name: string }) {
  const Icon = ICONS.find((entry) => entry.pattern.test(name))?.icon ?? WrenchIcon;

  return (
    <span aria-hidden="true" className={cn("flex h-5 items-center", firstLine && "self-start")}>
      <Icon className="text-muted-foreground size-4 shrink-0" />
    </span>
  );
}

function ToolStatus({ tool }: { tool: PlanToolView }) {
  const t = useExtracted();
  const systemName = useSystemName();

  switch (tool.choice) {
    case "have":
      return <span className="text-success-text">{t("You have it")}</span>;
    case "setup":
      return tool.system
        ? t("Setup lesson for {device}", { device: systemName(tool.system) })
        : t("Setup lesson first");
    case "none":
      return t("Examples only");
    case null:
      return tool.essential
        ? t("Needed to practice")
        : t({
            description:
              "[plan-label] Marks a tool or study material as optional in the learning plan.",
            message: "Optional",
          });
    default:
      return tool.choice satisfies never;
  }
}

function ToolRow({ onChoose, tool }: { onChoose: () => void; tool: PlanToolView }) {
  const t = useExtracted();
  const match = CHOICES_PATTERN.exec(tool.name)?.groups;

  return (
    <li className="grid min-h-14 grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 py-2 @max-2xs:grid-cols-[auto_1fr]">
      <ToolIcon firstLine={Boolean(match?.choices)} name={tool.name} />

      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-medium">{match?.tool ?? tool.name}</p>
        {match?.choices && <p className="text-muted-foreground text-xs">{match.choices}</p>}
        <p className="text-muted-foreground text-xs">
          <ToolStatus tool={tool} />
        </p>
      </div>

      <Button
        aria-haspopup="dialog"
        aria-label={
          tool.choice
            ? t("Change how you'll use {tool}", { tool: tool.name })
            : t("Choose how you'll use {tool}", { tool: tool.name })
        }
        className="@max-2xs:col-start-2 @max-2xs:justify-self-start"
        edge={tool.choice ? "end" : undefined}
        onClick={onChoose}
        size="lg"
        variant={tool.choice ? "ghost" : "outline"}
      >
        {tool.choice ? t("Change") : t("Choose")}
      </Button>
    </li>
  );
}

function NoToolsPath({ tools }: { tools: PlanToolView[] }) {
  const t = useExtracted();
  const holderRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  const chose = useRef(false);
  const { choose, failed, isPending } = useToolChoice();
  const withoutTools = tools.every((tool) => tool.choice === "none");

  // The button leaves with the saved plan, and the sheet would take its focus, so focus waits on
  // this card while saving, then goes to the note (or back to the button on failure).
  useEffect(() => {
    if (!chose.current) {
      return;
    }

    if (withoutTools) {
      chose.current = false;
      noteRef.current?.focus();
    } else if (failed) {
      chose.current = false;
      buttonRef.current?.focus();
    }
  }, [failed, withoutTools]);

  return (
    <div className="flex flex-col gap-2 outline-none" ref={holderRef} tabIndex={-1}>
      {withoutTools ? (
        <p
          className="text-muted-foreground focus-visible:ring-ring/50 rounded-sm text-sm outline-none focus-visible:ring-[3px]"
          ref={noteRef}
          tabIndex={-1}
        >
          {t(
            "You won't practice on your own device. Lessons use examples and simulations instead.",
          )}
        </p>
      ) : (
        <Button
          busy={isPending}
          className="self-start"
          onClick={() => {
            chose.current = true;
            holderRef.current?.focus();
            choose({ choice: "none", system: null, tools: tools.map((tool) => tool.name) });
          }}
          ref={buttonRef}
          variant="link"
        >
          {t({
            description:
              "A link that switches the plan to learning from examples, without installing tools.",
            message: "No tools? You can do it all with examples.",
          })}
        </Button>
      )}
    </div>
  );
}

function LaterTools({
  onChoose,
  tools,
}: {
  onChoose: (tool: PlanToolView) => void;
  tools: PlanToolView[];
}) {
  const t = useExtracted();

  if (tools.length === 0) {
    return null;
  }

  return (
    <details className="group flex flex-col open:gap-2">
      {/* A flex summary drops the native triangle, so the chevron says it opens. */}
      <summary className="text-muted-foreground min-h-control flex cursor-pointer items-center gap-1 text-sm [&::-webkit-details-marker]:hidden">
        {t(
          "{count, plural, one {# more tool later: {tools}} other {# more tools later: {tools}}}",
          {
            count: tools.length,
            tools: tools
              .map((tool) => CHOICES_PATTERN.exec(tool.name)?.groups?.tool ?? tool.name)
              .join(", "),
          },
        )}
        <FoldChevron inline />
      </summary>

      <ul className="divide-border flex flex-col divide-y">
        {tools.map((tool) => (
          <ToolRow key={tool.name} onChoose={() => onChoose(tool)} tool={tool} />
        ))}
      </ul>
    </details>
  );
}

export function PlanTools() {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const [editing, setEditing] = useState<PlanToolView | null>(null);

  const now = plan.tools.filter((tool) => !tool.later);
  const later = plan.tools.filter((tool) => tool.later);

  if (plan.tools.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="plan-tools-title" className="@container flex flex-col gap-1">
      <h3 className="text-sm font-medium" id="plan-tools-title">
        {t("You'll use")}
      </h3>

      {now.length > 0 && (
        <ul className="divide-border flex flex-col divide-y">
          {now.map((tool) => (
            <ToolRow key={tool.name} onChoose={() => setEditing(tool)} tool={tool} />
          ))}
        </ul>
      )}

      <LaterTools onChoose={setEditing} tools={later} />
      <NoToolsPath tools={plan.tools} />
      <PlanToolSheet onClose={() => setEditing(null)} tool={editing} />
    </section>
  );
}
