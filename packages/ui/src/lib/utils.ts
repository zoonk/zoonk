import { createCn } from "cn/config";

export const cn = createCn({
  extend: {
    classGroups: {
      duration: [{ duration: ["quick", "base", "pop", "settle", "fill", "burst", "frame"] }],
      readout: [{ text: ["readout"] }],
      "text-role": [{ text: ["display", "headline", "title", "section", "lead", "label"] }],
    },
    /** A type role sets size, weight, leading and tracking, so it replaces what came before. */
    conflictingClassGroups: {
      "font-size": ["text-role"],
      "text-role": ["font-size", "font-weight", "leading", "tracking"],
    },
    theme: {
      animate: ["settle", "pop", "fill", "spark"],
      container: ["column", "form", "wide"],
      ease: ["spring", "accelerate", "swing", "follow"],
      radius: ["meter"],
      /**
       * The frame's gutter and a control's height (`--spacing-frame`, `--spacing-control`), so a
       * later `px-0` replaces a `px-frame` and a `min-h-control` replaces a `min-h-11`.
       */
      spacing: ["frame", "control"],
      text: ["2xs", "block", "compact", "control", "field", "reading", "readout-public"],
    },
  },
});

function setRef<Target>(ref: NonNullable<React.Ref<Target>>, node: Target | null): () => void {
  if (typeof ref === "function") {
    return ref(node) ?? (() => ref(null));
  }

  ref.current = node;

  return () => {
    ref.current = null;
  };
}

/** One ref callback that sets every ref it's given, and runs the cleanup each one returns. */
export function mergeRefs<Target>(...refs: (React.Ref<Target> | undefined)[]) {
  return (node: Target | null) => {
    const cleanups = refs.flatMap((ref) => (ref ? [setRef(ref, node)] : []));

    return () => {
      for (const cleanup of cleanups) {
        cleanup();
      }
    };
  };
}
