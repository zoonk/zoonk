"use client";

import { type ElementCounts } from "@zoonk/core/library/activities/templates/_utils/chemistry";
import { findMoleculeStructure } from "@zoonk/core/library/activities/templates/_utils/molecule-structure";
import { useExtracted } from "next-intl";
import { ActivityCanvas, ActivityCanvasLabel } from "../_components/activity-canvas";
import { MoleculeCanvas } from "./molecule-canvas";
import { layoutBuild } from "./molecule-layout";
import { type Build, bondTotal } from "./molecule-model";
import { useAtomName } from "./use-atom-name";
import { useBuildDescription } from "./use-build-description";

function MoleculeStructure({
  showsBondStatus,
  structure,
}: {
  showsBondStatus: boolean;
  structure: Build;
}) {
  const t = useExtracted();
  const nameOf = useAtomName();
  const describe = useBuildDescription();

  return (
    <>
      <MoleculeCanvas
        atomLabel={nameOf}
        build={structure}
        className="max-w-[260px]"
        description={describe(structure)}
        fit
        layout={layoutBuild({ atoms: structure.atoms, bonds: structure.bonds })}
        selectedId={null}
        showsBondStatus={showsBondStatus}
      />

      <p className="text-muted-foreground text-sm">
        {t("{count, plural, one {# bond} other {# bonds}} in all, counting a double bond as two.", {
          count: bondTotal(structure),
        })}
      </p>
    </>
  );
}

export function MoleculeExample({ target }: { target: ElementCounts }) {
  const t = useExtracted();
  const structure = findMoleculeStructure(target);

  if (!structure) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2" data-slot="activity-explain">
      <p className="text-muted-foreground text-sm font-medium">{t("One correct build")}</p>
      <MoleculeStructure showsBondStatus structure={structure} />
    </div>
  );
}

export function ExploredMolecule({
  formula,
  labelId,
  target,
}: {
  formula: string;
  labelId: string;
  target: ElementCounts;
}) {
  const structure = findMoleculeStructure(target);

  return (
    <ActivityCanvas labelId={labelId}>
      <ActivityCanvasLabel className="text-sm">{formula}</ActivityCanvasLabel>
      {structure && <MoleculeStructure showsBondStatus={false} structure={structure} />}
    </ActivityCanvas>
  );
}
