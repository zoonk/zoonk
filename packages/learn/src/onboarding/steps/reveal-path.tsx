"use client";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { MapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "../../_components/details-drawer";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "../../_components/list-group";
import { FoldedNames } from "../../journey/journey-chapters";
import { usePhaseName } from "../../plan/use-phase-name";
import { type RevealedPlan } from "../onboarding-actions";

type PathPart = { id: string; line: string; name: string; names: string[] };

type Path = { count: string; parts: PathPart[] };

/** An exam's subjects with their topics, or the path's phases with their chapters. */
export function useRevealPath({ plan, subjects }: RevealedPlan): Path | null {
  const t = useExtracted();
  const phaseName = usePhaseName();

  const chapterCount = (count: number) =>
    t("{count, plural, one {# chapter} other {# chapters}}", { count });

  if (subjects) {
    return {
      count: t("{count, plural, one {# subject} other {# subjects}}", { count: subjects.length }),
      parts: subjects.map(({ key, name, topics }) => ({
        id: key,
        line: t("{total, plural, one {# topic} other {# topics}}", { total: topics.length }),
        name,
        names: topics,
      })),
    };
  }

  const parts = plan.phases
    .map((phase) => ({
      id: String(phase.index),
      name: phase.milestone ?? phaseName(phase),
      names: phase.chapters.flatMap(({ title }) => title || []),
    }))
    .filter(({ names }) => names.length > 0);

  if (parts.length === 0) {
    return null;
  }

  return {
    count: chapterCount(parts.reduce((total, { names }) => total + names.length, 0)),
    parts: parts.map((part) => ({ ...part, line: chapterCount(part.names.length) })),
  };
}

function PathPartRow({ open, part }: { open: boolean; part: PathPart }) {
  return (
    <Collapsible defaultOpen={open}>
      <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="wrap-anywhere">{part.name}</ListRowTitle>
            <ListRowDescription>{part.line}</ListRowDescription>
          </ListRowContent>
        </ListRowBody>
        <FoldChevron />
      </CollapsibleTrigger>

      <CollapsibleContent className={ROW_FOLD_CLASS}>
        <FoldedNames names={part.names} />
      </CollapsibleContent>
    </Collapsible>
  );
}

export function RevealPathParts({ path }: { path: Path }) {
  return (
    <ListGroup as="ul" className="block" data-slot="reveal-path">
      {path.parts.map((part, index) => (
        <li key={part.id}>
          <PathPartRow open={index === 0} part={part} />
        </li>
      ))}
    </ListGroup>
  );
}

/** Opens what the plan holds without leaving the screen. */
export function RevealPathRow({ path }: { path: Path }) {
  const t = useExtracted();

  return (
    <DetailsDrawer
      label={
        <>
          <ListRowIcon>
            <MapIcon />
          </ListRowIcon>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle>{t("Your path")}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-mono text-xs tabular-nums">
              {path.count}
            </ListRowTrailing>
          </ListRowBody>
        </>
      }
      title={t("Your path")}
      trigger="row"
    >
      <RevealPathParts path={path} />
    </DetailsDrawer>
  );
}
