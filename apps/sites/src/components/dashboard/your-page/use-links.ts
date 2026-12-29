"use client";

import { readSocialLink } from "@zoonk/utils/social-link";
import { getSocialNetwork } from "@zoonk/utils/social-networks";
import { useState } from "react";
import { type LinkProblem } from "./links-field";

/** The address being typed under a company's social links, and what adds it to them. */
export function useLinks({
  links,
  onChange,
}: {
  links: readonly string[];
  onChange: (links: string[]) => void;
}) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<LinkProblem | null>(null);

  /** The links with this address on them, or null when it can't be. */
  function read(address: string): string[] | null {
    const page = readSocialLink(address);
    setTyped(address);

    if (page.status !== "ready") {
      setProblem({ label: page.status === "noPage" ? page.label : "", status: page.status });
      return null;
    }

    if (links.some((link) => getSocialNetwork(link)?.name === page.name)) {
      setProblem({ label: page.label, status: "taken" });
      return null;
    }

    const added = [...links, page.link];
    setTyped("");
    setProblem(null);
    onChange(added);
    return added;
  }

  return {
    field: {
      links,
      onChange: (changed: string[]) => {
        setProblem(null);
        onChange(changed);
      },
      onRead: (address: string) => {
        read(address);
      },
      onType: (address: string) => {
        setTyped(address);
        setProblem(null);
      },
      problem,
      typed,
    },
    /** An address someone typed and never added goes too. */
    finish: () => (typed.trim() ? read(typed) : [...links]),
    isTyping: typed.trim() !== "",
  };
}
