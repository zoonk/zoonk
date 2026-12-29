"use client";

import { BlockScreen } from "@zoonk/player/lesson/block-screen";
import { type ComponentProps } from "react";
import { requestCodeRun } from "../lib/code-runs/code-run-request";
import { getBlockScreenRequests } from "../lib/session/block-screen-request";

type Props = Omit<ComponentProps<typeof BlockScreen>, "actions" | "runCode"> & {
  blockId: string;
  refresh: () => void;
  sessionId: string;
};

export function SessionBlockScreen({ blockId, refresh, sessionId, ...props }: Props) {
  return (
    <BlockScreen
      {...props}
      actions={getBlockScreenRequests({ blockId, refresh, sessionId })}
      runCode={requestCodeRun}
    />
  );
}
