"use client";

import { type PlanToolView } from "@zoonk/core/plans/plan-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { CalculatorIcon, CodeIcon, SheetIcon, TerminalIcon, WrenchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { PageSectionTitle } from "../_components/page";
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
  const Icon = ICONS.find((entry) => entry.pattern.test(tool.name))?.icon ?? WrenchIcon;
  const name = CHOICES_PATTERN.exec(tool.name)?.groups?.tool ?? tool.name;

  return (
    <ListRowButton aria-haspopup="dialog" onClick={onChoose}>
      <ListRowLeading>
        <ListRowIcon>
          <Icon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing className="font-sans">
          <ToolStatus tool={tool} />
        </ListRowTrailing>
      </ListRowBody>
    </ListRowButton>
  );
}

function NoToolsPath({ tools, onSaved }: { tools: PlanToolView[]; onSaved: () => void }) {
  const t = useExtracted();
  const holderRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const chose = useRef(false);
  const { choose, failed, isPending } = useToolChoice();
  const withoutTools = tools.every((tool) => tool.choice === "none");

  useEffect(() => {
    if (!chose.current) {
      return;
    }

    if (withoutTools) {
      chose.current = false;
      onSaved();
    } else if (failed) {
      chose.current = false;
      buttonRef.current?.focus();
    }
  }, [failed, onSaved, withoutTools]);

  if (withoutTools) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2 outline-none" ref={holderRef} tabIndex={-1}>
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

      <ListGroup>
        {tools.map((tool) => (
          <ToolRow key={tool.name} onChoose={() => onChoose(tool)} tool={tool} />
        ))}
      </ListGroup>
    </details>
  );
}

export function PlanTools() {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const title = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState<PlanToolView | null>(null);

  const now = plan.tools.filter((tool) => !tool.later);
  const later = plan.tools.filter((tool) => tool.later);

  if (plan.tools.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="plan-tools-title" className="@container flex flex-col gap-1">
      <PageSectionTitle id="plan-tools-title" ref={title} tabIndex={-1}>
        {t("Apps and tools")}
      </PageSectionTitle>

      {now.length > 0 && (
        <ListGroup>
          {now.map((tool) => (
            <ToolRow key={tool.name} onChoose={() => setEditing(tool)} tool={tool} />
          ))}
        </ListGroup>
      )}

      <LaterTools onChoose={setEditing} tools={later} />
      <NoToolsPath onSaved={() => title.current?.focus()} tools={plan.tools} />
      <PlanToolSheet onClose={() => setEditing(null)} tool={editing} />
    </section>
  );
}
