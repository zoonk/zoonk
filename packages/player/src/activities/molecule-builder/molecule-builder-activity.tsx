"use client";

import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import {
  parseMolecularFormula,
  valenceOf,
} from "@zoonk/core/library/activities/templates/_utils/chemistry";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  ActivityCanvas,
  ActivityCanvasLabel,
  ActivityTextAlternative,
} from "../_components/activity-canvas";
import { useReducedMotion } from "../_utils/use-reduced-motion";
import { type ActivityRendererProps } from "../activity-renderer";
import { MoleculeCanvas } from "./molecule-canvas";
import { ExploredMolecule } from "./molecule-example";
import {
  type Build,
  MAX_ATOMS,
  bondTotal,
  bondsUsed,
  builtCounts,
  formulaText,
  moleculeAnswer,
} from "./molecule-model";
import { MoleculeElements, MoleculeTools } from "./molecule-palette";
import { MoleculeStatus } from "./molecule-status";
import { useAtomName } from "./use-atom-name";
import { useBuildDescription } from "./use-build-description";
import { type BuilderChange, useMoleculeBuilder } from "./use-molecule-builder";
import { useTweenedLayout } from "./use-tweened-layout";

type MoleculeProps = ActivityRendererProps<"moleculeBuilder">;

function answerFor(content: MoleculeProps["content"], build: Build): ActivityAnswer | null {
  if (content.check.kind === "numeric") {
    return build.bonds.length === 0 ? null : { kind: "numeric", value: bondTotal(build) };
  }

  return moleculeAnswer(build);
}

function useBondHint() {
  const t = useExtracted();

  return (atom: string) =>
    t(
      "{atom} is selected. Pick another atom to bond them, or an element to add one bonded to it.",
      { atom },
    );
}

function useChangeAnnouncement() {
  const t = useExtracted();
  const nameOf = useAtomName();
  const bondHint = useBondHint();

  return ({ next, previous, what }: { next: Build; previous: Build; what: BuilderChange }) => {
    const atoms = [...previous.atoms, ...next.atoms];

    const named = (id: string | null) => {
      const atom = atoms.find((item) => item.id === id);
      return atom ? nameOf(atom) : "";
    };

    if (what.kind === "added") {
      return what.bondTo
        ? t("Added {atom}, bonded to {other}.", {
            atom: named(what.atom),
            other: named(what.bondTo),
          })
        : t("Added {atom}.", { atom: named(what.atom) });
    }

    if (what.kind === "bonded") {
      return t(
        "{first} and {second}: {order, select, 0 {no bond} 1 {single bond} 2 {double bond} other {triple bond}}.",
        { first: named(what.first), order: String(what.order), second: named(what.second) },
      );
    }

    if (what.kind === "removed") {
      return t("Removed {atom}.", { atom: named(what.atom) });
    }

    if (what.kind === "undone") {
      return t("Undone.");
    }

    return what.atom ? bondHint(named(what.atom)) : t("Nothing selected.");
  };
}

function MoleculeQuestion({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
  preview = false,
}: MoleculeProps) {
  const t = useExtracted();
  const reducedMotion = useReducedMotion();
  const nameOf = useAtomName();
  const describe = useBuildDescription();
  const space = useSentenceSpace();
  const [announcement, setAnnouncement] = useState("");
  const { elements, formula } = content.fields;
  const target = parseMolecularFormula(formula) ?? {};
  const order = Object.keys(target);
  const announce = useChangeAnnouncement();
  const bondHint = useBondHint();
  const bondHintId = useId();

  const builder = useMoleculeBuilder({
    answer,
    onBuildChange: (change) => {
      setAnnouncement(announce(change));

      if (content.check.kind !== "choice") {
        onAnswerChange(answerFor(content, change.next));
      }
    },
  });

  const { build, layout, selectedId } = builder.state;
  const shown = useTweenedLayout(layout, reducedMotion);
  const isChecked = phase === "checked";
  const selected = build.atoms.find((atom) => atom.id === selectedId);
  const hintedAtom = isChecked ? undefined : selected;
  const built = formulaText(builtCounts(build), order);

  return (
    <ActivityCanvas labelId={labelId}>
      <div className="bg-background/60 rounded-xl bg-[radial-gradient(var(--viz-grid)_1px,transparent_1.2px)] bg-size-[18px_18px]">
        <MoleculeCanvas
          atomLabel={(atom) =>
            t("{atom}: {used} of {valence, plural, =0 {# bonds} one {# bond} other {# bonds}}", {
              atom: nameOf(atom),
              used: String(bondsUsed(build, atom.id)),
              valence: valenceOf(atom.element),
            })
          }
          bondHintId={hintedAtom ? bondHintId : undefined}
          build={build}
          layout={shown}
          onAtomPress={isChecked ? undefined : builder.press}
          selectedId={isChecked ? null : selectedId}
        />
      </div>

      <div className="flex flex-col gap-3" hidden={preview}>
        <MoleculeStatus build={build} />

        <div className="flex items-center gap-3">
          {/* "Built: CO₂" beside a wrong verdict reads as "I built it", so the word is spoken only. */}
          <ActivityCanvasLabel className="min-w-0 flex-1 text-sm tabular-nums">
            {build.atoms.length > 0 && (
              <>
                <span className="sr-only">{t("Built: {formula}", { formula: built })}</span>
                <span aria-hidden="true">{built}</span>
              </>
            )}
          </ActivityCanvasLabel>

          <MoleculeTools
            canUndo={builder.canUndo}
            isLocked={isChecked}
            onRemove={builder.remove}
            onUndo={builder.undo}
            selectedName={selected ? nameOf(selected) : null}
          />
        </div>
      </div>

      {!preview && (
        <MoleculeElements
          canAdd={build.atoms.length < MAX_ATOMS}
          elements={elements}
          isLocked={isChecked}
          onAdd={builder.add}
          selectedName={selected ? nameOf(selected) : null}
        />
      )}

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <p hidden id={bondHintId}>
        {hintedAtom && bondHint(nameOf(hintedAtom))}
      </p>

      <ActivityTextAlternative>
        {t("Build {formula}.", { formula: formulaText(target, order) })}
        {space}
        {describe(build)}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}

export function MoleculeBuilderActivity(props: MoleculeProps) {
  const target = parseMolecularFormula(props.content.fields.formula) ?? {};

  return props.phase === "explore" ? (
    <ExploredMolecule
      formula={formulaText(target, Object.keys(target))}
      labelId={props.labelId}
      target={target}
    />
  ) : (
    <MoleculeQuestion {...props} />
  );
}
