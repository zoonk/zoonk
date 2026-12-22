"use client";

import { SayItStep } from "@zoonk/player/lesson/say-it-step";
import { type ComponentProps } from "react";
import { requestCodeRun } from "../lib/code-runs/code-run-request";
import { getSayItRequests } from "../lib/session/say-it-request";

type Props = Omit<ComponentProps<typeof SayItStep>, "actions" | "runCode"> & {
  blockId: string;
  refresh: () => void;
  sessionId: string;
};

export function SessionSayIt({ blockId, refresh, sessionId, ...props }: Props) {
  return (
    <SayItStep
      {...props}
      actions={getSayItRequests({ blockId, refresh, sessionId })}
      runCode={requestCodeRun}
    />
  );
}
