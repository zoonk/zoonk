import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { isSourceReadStatus } from "@zoonk/core/library/sources/source-read-status";
import {
  type StartMaterial,
  type StartMaterialInput,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { isJsonObject } from "@zoonk/utils/json";
import { tabStorage } from "../../_utils/device-storage";
import { type StartAttachment } from "./material-goal";

export type MaterialStorage = StartMaterial & {
  owner: string;
  save: (input: StartMaterialInput) => Promise<string | null>;
};

function registered(items: readonly StartAttachment[]) {
  return items
    .filter((item) => !item.held && !item.adding && !item.overBound)
    .map((item) => item.id);
}

function isSavedItem(value: unknown): value is StartAttachment {
  return (
    isJsonObject(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    isSourceReadStatus(value.readStatus) &&
    (!value.held || typeof value.text === "string" || typeof value.url === "string")
  );
}

/** Words and unsubmitted pastes stay in this tab. Only registered uploads follow the account. */
export function keepStartMaterial(storage: MaterialStorage, restoreEntry = true) {
  const key = `zoonk:unsent-material:${storage.owner}`;
  let revision = storage.revision;
  let saved = registered(storage.sources).join(",");
  let latest = saved;
  let writing = Promise.resolve(true);
  // Back from a reloaded card starts with that draft's material, even in a tab with another paste.
  let opened = !restoreEntry;
  let snapshot: { items: StartAttachment[]; words: string } | null = null;

  function open() {
    if (opened) {
      return null;
    }

    opened = true;
    const local = tabStorage.getJson(key);

    if (
      !isJsonObject(local) ||
      typeof local.words !== "string" ||
      !Array.isArray(local.items) ||
      local.items.length > MAX_GOAL_SOURCES ||
      !local.items.every(isSavedItem)
    ) {
      return null;
    }

    // A save can reach the server just as this tab closes, before its response arrives.
    const same = registered(local.items).join(",") === saved;

    if (local.revision !== revision && !same) {
      return null;
    }

    const items = local.items.flatMap((item) => {
      const source = storage.sources.find((current) => current.id === item.id);

      if (source) {
        return [{ ...item, ...source }];
      }

      return item.held || local.pending ? [item] : [];
    });

    if (!local.pending) {
      const missing = storage.sources.filter(
        (source) => !items.some((item) => item.id === source.id),
      );

      items.push(...missing);
    }

    return { items, words: local.words };
  }

  function remember() {
    if (!snapshot && latest === saved) {
      return tabStorage.remove(key);
    }

    return tabStorage.set(
      key,
      JSON.stringify({
        items: snapshot?.items ?? [],
        pending: latest !== saved,
        revision,
        words: snapshot?.words ?? "",
      }),
    );
  }

  function save(items: StartAttachment[], words: string) {
    const kept = items
      .filter((item) => !item.adding && !item.overBound)
      .map(({ held, id, kind, readStatus, text, title, url }) => ({
        held,
        id,
        kind,
        readStatus,
        text,
        title,
        url,
      }));

    snapshot = kept.length > 0 ? { items: kept, words } : null;
    const sourceIds = registered(kept);
    const next = sourceIds.join(",");

    if (latest !== next) {
      latest = next;

      writing = writing.then(async () => {
        if (next === saved) {
          return true;
        }

        const result = await storage.save({ revision, sourceIds }).catch(() => null);

        if (!result) {
          return false;
        }

        revision = result;
        saved = next;
        remember();
        return true;
      });
    }

    const local = remember();

    return writing.then(
      (success) => success && (local || !snapshot || (!words && !kept.some((item) => item.held))),
    );
  }

  return { open, save };
}
