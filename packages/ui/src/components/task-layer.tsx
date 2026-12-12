"use client";

import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";

/** React keeps hidden routes in the document but detaches their refs. */
function markVisibleTask(node: HTMLDivElement | null) {
  if (!node) {
    return;
  }

  node.dataset.taskLayer = "";

  return () => {
    delete node.dataset.taskLayer;
  };
}

export function TaskLayer({ children }: { children: React.ReactNode }) {
  const mounted = useIsMounted();

  return (
    <div
      className="absolute inset-x-0 top-0 [--page-bottom:0px] [--page-dock:0px] [--page-gutter:0px] [--page-safe-bottom:env(safe-area-inset-bottom)]"
      data-task-layer={mounted ? undefined : ""}
      ref={mounted ? markVisibleTask : undefined}
    >
      {children}
    </div>
  );
}
