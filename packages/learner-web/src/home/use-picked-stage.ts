"use client";

import { type PickedStage } from "@zoonk/core/view-models/learn/learn-contract";
import { useStepOpenFailedToast } from "@zoonk/learn/_components/step-open-failed";
import { safeAsync } from "@zoonk/utils/error";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { getFromBrowser } from "../lib/api/browser-api";
import { getStageHref, readStageParam } from "./stage-param";

async function readStage(goalId: string, stageId: number): Promise<PickedStage | null> {
  const contract = safeAsync(() => import("@zoonk/core/view-models/learn/learn-contract"));
  const query = new URLSearchParams({ timeZone: getLocalTimeZone() });
  const response = await getFromBrowser(`/v1/goals/${goalId}/stages/${stageId}?${query}`);

  if (!response?.ok) {
    return null;
  }

  const { data: body } = await safeAsync<unknown>(() => response.json());
  const { data: schemas } = await contract;
  return schemas?.pickedStageSchema.safeParse(body).data ?? null;
}

type Reads = { of: number; stages: ReadonlyMap<number, PickedStage> };

function addRead({
  before,
  of,
  stage,
  stageId,
}: {
  before: Reads;
  of: number;
  stage: PickedStage;
  stageId: number;
}): Reads {
  return { of, stages: new Map(before.of === of ? before.stages : []).set(stageId, stage) };
}

/** Each stage is read once for each read of the page; one that failed is read again when asked. */
function useStageReads({ goalId, readAt }: { goalId: string; readAt: number }) {
  const asked = useRef({ of: readAt, reads: new Map<number, Promise<PickedStage | null>>() });

  return (stageId: number): Promise<PickedStage | null> => {
    if (asked.current.of !== readAt) {
      asked.current = { of: readAt, reads: new Map() };
    }

    const { reads } = asked.current;

    const read =
      reads.get(stageId) ??
      readStage(goalId, stageId).then((stage) => {
        if (!stage) {
          reads.delete(stageId);
        }

        return stage;
      });

    reads.set(stageId, read);
    return read;
  };
}

/**
 * The stage in the page's address, which a tap on the road changes in place: the page's own copy of
 * Learn costs many times what one stage does, so only the stage is read, ahead of the tap. A hard
 * load brings it with the page (`served`), and what was read goes with the page's next read.
 */
export function usePickedStage({
  currentId,
  goalId,
  readAt,
  served,
}: {
  /** The learner's own stage, which is Learn itself. */
  currentId: number | null;
  goalId: string;
  readAt: number;
  served: PickedStage | null;
}) {
  const openFailed = useStepOpenFailedToast();
  const asked = readStageParam({ stage: useSearchParams().get("stage") ?? undefined });
  const id = asked === currentId ? null : asked;
  const [reads, setReads] = useState<Reads>({ of: readAt, stages: new Map() });
  const read = useStageReads({ goalId, readAt });

  const servedView = served?.stage.id === id ? served : null;
  const readView = id !== null && reads.of === readAt ? (reads.stages.get(id) ?? null) : null;
  const view = servedView ?? readView;
  const isMissing = id !== null && view === null;

  const readNow = useEffectEvent(read);

  const onRead = useEffectEvent((stageId: number, stage: PickedStage | null) => {
    if (stage) {
      setReads((before) => addRead({ before, of: readAt, stage, stageId }));
      return;
    }

    globalThis.history.replaceState(null, "", globalThis.location.pathname);
    openFailed();
  });

  useEffect(() => {
    if (!isMissing || id === null) {
      return;
    }

    let current = true;

    void readNow(id).then((stage) => {
      if (current) {
        onRead(id, stage);
      }
    });

    return () => {
      current = false;
    };
  }, [id, isMissing]);

  return {
    picked: id === null ? null : { id, view },
    readAhead: async (stageId: number) => {
      const stage = await read(stageId);

      if (stage) {
        setReads((before) => addRead({ before, of: readAt, stage, stageId }));
      }
    },
  };
}

/** Another stage is the same page at another address, so the tab's Back returns to this one. */
export function openStage(stageId: number | null) {
  const { pathname } = globalThis.location;
  const [, query = ""] = getStageHref(stageId).split("?");
  globalThis.history.pushState(null, "", query ? `${pathname}?${query}` : pathname);
}
