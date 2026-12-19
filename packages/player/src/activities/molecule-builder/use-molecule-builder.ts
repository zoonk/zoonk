"use client";

import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { z } from "zod";
import { usePracticeState } from "../_utils/use-practice-state";
import {
  LAYOUT_SIZE,
  type Layout,
  layoutBuild,
  placeNewAtom,
  settleLayout,
} from "./molecule-layout";
import {
  type Build,
  EMPTY_BUILD,
  addAtom,
  bondOrder,
  removeAtom,
  stepBond,
} from "./molecule-model";

const stateSchema = z.object({
  build: z.object({
    atoms: z.array(z.object({ element: z.string(), id: z.string() })),
    bonds: z.array(z.object({ from: z.string(), order: z.number(), to: z.string() })),
  }),
  layout: z.record(z.string(), z.object({ x: z.number(), y: z.number() })),
  selectedId: z.string().nullable(),
});

const historySchema = z.array(stateSchema);

type BuilderState = { build: Build; layout: Layout; selectedId: string | null };

export type BuilderChange =
  | { atom: string; bondTo: string | null; kind: "added" }
  | { first: string; kind: "bonded"; order: number; second: string }
  | { atom: string; kind: "removed" }
  | { kind: "selected" | "undone"; atom: string | null };

function settle(build: Build, layout: Layout): Layout {
  return settleLayout({ atoms: build.atoms, bonds: build.bonds, layout });
}

function initialState(answer: ActivityAnswer | null): BuilderState {
  if (answer?.kind !== "molecule") {
    return { build: EMPTY_BUILD, layout: {}, selectedId: null };
  }

  const build = { atoms: answer.atoms, bonds: answer.bonds };
  return { build, layout: layoutBuild(build), selectedId: null };
}

export function useMoleculeBuilder({
  answer,
  onBuildChange,
}: {
  answer: ActivityAnswer | null;
  onBuildChange: (change: { next: Build; previous: Build; what: BuilderChange }) => void;
}) {
  const [state, setState] = usePracticeState("state", stateSchema, () => initialState(answer));
  const [history, setHistory] = usePracticeState<BuilderState[]>("history", historySchema, []);

  function commit(next: BuilderState, change: BuilderChange) {
    setHistory([...history, state]);
    setState(next);
    onBuildChange({ next: next.build, previous: state.build, what: change });
  }

  function add(element: string) {
    const { build, id } = addAtom({ bondTo: state.selectedId, build: state.build, element });

    const position = placeNewAtom({
      anchor: state.selectedId,
      layout: state.layout,
      size: LAYOUT_SIZE,
    });

    commit(
      {
        build,
        layout: settle(build, { ...state.layout, [id]: position }),
        selectedId: state.selectedId ?? id,
      },
      { atom: id, bondTo: state.selectedId, kind: "added" },
    );
  }

  function press(id: string) {
    const { selectedId } = state;

    if (selectedId === null || selectedId === id) {
      const next = selectedId === id ? null : id;
      setState({ ...state, selectedId: next });

      onBuildChange({
        next: state.build,
        previous: state.build,
        what: { atom: next, kind: "selected" },
      });

      return;
    }

    const build = stepBond(state.build, selectedId, id);
    const order = bondOrder(build, selectedId, id);

    commit(
      { build, layout: settle(build, state.layout), selectedId },
      { first: selectedId, kind: "bonded", order, second: id },
    );
  }

  function remove() {
    const { selectedId } = state;

    if (selectedId === null) {
      return;
    }

    const build = removeAtom(state.build, selectedId);

    commit(
      { build, layout: settle(build, state.layout), selectedId: null },
      { atom: selectedId, kind: "removed" },
    );
  }

  function undo() {
    const previous = history.at(-1);

    if (!previous) {
      return;
    }

    setHistory(history.slice(0, -1));
    setState(previous);

    onBuildChange({
      next: previous.build,
      previous: state.build,
      what: { atom: null, kind: "undone" },
    });
  }

  return { add, canUndo: history.length > 0, press, remove, state, undo };
}
