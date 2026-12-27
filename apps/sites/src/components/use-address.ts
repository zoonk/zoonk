"use client";

import { checkAddressAction } from "@/lib/page-actions";
import { safeAsync } from "@zoonk/utils/error";
import { normalizeString } from "@zoonk/utils/string";
import { useEffect, useRef, useState } from "react";

type Answer = Awaited<ReturnType<typeof checkAddressAction>>;

export type AddressProblem = Exclude<Answer, "available"> | "failed";

type AddressStatus = Answer | "checking" | "empty" | "failed" | "kept";

/** Long enough that a name is asked about once, when someone stops typing. */
const PAUSE_MS = 400;

/** What someone typed or pasted, `https://Café Acme.zoonk.app/` included, as an address holds it. */
function toName(typed: string): string {
  return normalizeString(typed)
    .replace(/^https?:\/\//u, "")
    .replace(/\.zoonk\.app.*$/u, "")
    .replaceAll(/[\s._]+/gu, "-")
    .replaceAll(/[^a-z0-9-]/gu, "")
    .replace(/^-+/u, "");
}

/**
 * The address someone picks, and whether their page can have it. `initial` is one it can: the free
 * one we suggest, or the one it has (`isKept`), which there's nothing to say about.
 */
export function useAddress({ initial, isKept = false }: { initial: string; isKept?: boolean }) {
  const settled = isKept ? "kept" : "available";
  const [typed, setTyped] = useState(initial);
  const [status, setStatus] = useState<AddressStatus>(settled);
  const asked = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const check = async (name: string) => {
    const { data } = await safeAsync(() => checkAddressAction(name));

    if (asked.current === name) {
      setStatus(data ?? "failed");
    }
  };

  const change = (value: string) => {
    const next = toName(value);
    const name = next.replace(/-+$/u, "");
    setTyped(next);

    if (name === asked.current) {
      return;
    }

    clearTimeout(timer.current);
    asked.current = name;

    if (name === initial) {
      setStatus(settled);
      return;
    }

    if (!name) {
      setStatus("empty");
      return;
    }

    setStatus("checking");
    timer.current = setTimeout(() => void check(name), PAUSE_MS);
  };

  const isProblem =
    status !== "available" && status !== "checking" && status !== "empty" && status !== "kept";

  return {
    change,
    name: typed.replace(/-+$/u, ""),
    problem: isProblem ? status : null,
    status,
    typed,
  };
}

export type Address = ReturnType<typeof useAddress>;
