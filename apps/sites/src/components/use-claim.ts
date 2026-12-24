"use client";

import { type ClaimMethod } from "@/lib/claim-methods";
import { beginClaimAction, finishClaimAction, finishProvenClaimAction } from "@/lib/page-actions";
import { forgetCorrections, readCorrections } from "@/lib/use-corrections";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { leaveAccount } from "@zoonk/learner-web/lib/logout";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { type Account } from "./claim-owner";
import { type Proof } from "./claim-proof";
import { type Refusal } from "./claim-words";

type Step =
  | { href: string; kind: "yours" }
  | { id: string; kind: "code" }
  | { kind: "disputed" }
  | { kind: "form" }
  | { kind: "proof"; proof: Proof };

/** The way they had picked, when this page still takes it. */
export function getFirstMethod({
  chosen,
  emailAllowed,
}: {
  chosen: ClaimMethod | null;
  emailAllowed: boolean;
}): ClaimMethod {
  if (chosen && (emailAllowed || chosen !== "email")) {
    return chosen;
  }

  return emailAllowed ? "email" : "dns";
}

/** The claim as it goes: what's being proved, what stopped it, and the two requests it makes. */
export function useClaim({
  account,
  initial,
  initialMethod,
  provenEmail,
  website,
}: {
  account: Account | null;
  initial: { name: string };
  initialMethod: ClaimMethod;
  provenEmail: string | null;
  website: string;
}) {
  const [name, setName] = useState(initial.name);
  const [method, setMethod] = useState(initialMethod);
  const [step, setStep] = useState<Step>({ kind: "form" });
  const [proven, setProven] = useState(provenEmail);
  const [owner, setOwner] = useState(account);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [asking, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();
  const login = useSignUpHref({ pathname: "/claim", query: { method, name } });

  const email = proven ?? `${name.trim().toLowerCase()}@${website}`;
  const claim = { email: method === "email" ? email : undefined, method };

  const showForm = () => {
    setRefusal(null);
    setStep({ kind: "form" });
  };

  const stop = (reason: Refusal) => {
    // A moment later may still work. Anything else needs proving again.
    if (reason !== "changed" && reason !== "failed") {
      setProven(null);
    }

    if (reason === "hasOwner" || reason === "mailLimited") {
      setMethod("dns");
    }

    setRefusal(reason);
  };

  const ask = async (hasAccount: boolean) => {
    if (!hasAccount && method !== "email") {
      leave(login);
      return;
    }

    const { data } = await safeAsync(() => beginClaimAction(claim));

    if (data?.status === "signIn") {
      // The code we just mailed logs them in too, on the screen that takes it.
      leave(`${login}&code=${data.id}`);
    } else if (data?.status === "sent") {
      setStep({ id: data.id, kind: "code" });
    } else if (data?.status === "proof") {
      setStep({ kind: "proof", proof: data });
    } else if (data?.status === "yours") {
      leave(data.url);
    } else if (data?.status === "refused" || (data?.status === "mailLimited" && !hasAccount)) {
      // Their account logged out meanwhile, or strangers used up the codes for people without one.
      leave(login);
    } else {
      stop(data?.status ?? "failed");
    }
  };

  const begin = () => {
    setRefusal(null);
    startTransition(() => ask(owner !== null));
  };

  /** Logs this account out and starts over: the address they work at gets a code that logs it in. */
  const useAnotherAccount = () => {
    setRefusal(null);

    startTransition(async () => {
      const { data: left } = await safeAsync(leaveAccount);

      if (!left) {
        setRefusal("failed");
        return;
      }

      setOwner(null);
      setProven(null);
      setStep({ kind: "form" });
      await ask(false);
    });
  };

  /** Without a `proof`, the address they signed in with is the one that counts. */
  const take = (proof?: { id: string; token: string }) =>
    startTransition(async () => {
      const corrections = readCorrections();

      const { data } = await safeAsync(() =>
        proof
          ? finishClaimAction({ ...claim, ...proof, corrections })
          : finishProvenClaimAction({ corrections }),
      );

      if (data?.status === "claimed") {
        forgetCorrections();
        setStep({ href: data.url, kind: "yours" });
        leave(data.url);
        return;
      }

      if (data?.status === "disputed") {
        setStep({ kind: "disputed" });
        return;
      }

      // A website is only ever found or not, so a refusal is the account's: it logged out meanwhile.
      if (data?.status === "refused" && method !== "email") {
        leave(login);
        return;
      }

      // Only the website can be looked at again as it is; a code or a line is spent, or never works.
      if (data && data.status !== "pending" && data.status !== "changed") {
        setStep({ kind: "form" });
      }

      stop(data?.status ?? "failed");
    });

  const finish = (proof?: Parameters<typeof take>[0]) => {
    setRefusal(null);
    take(proof);
  };

  /** Who the page goes to, when that isn't who the address already says. */
  const other = owner && (method !== "email" || owner.email !== email) ? owner : null;

  // The code they just entered to log in was the last thing to do, unless the page would go to an
  // account they may not expect.
  const finishIfProven = useEffectEvent(() => {
    if (proven && !other) {
      take();
    }
  });

  useEffect(() => finishIfProven(), []);

  return {
    begin,
    busy: asking || leaving,
    email,
    finish,
    leaving,
    method,
    name,
    owner: other,
    proven,
    refusal,
    setMethod: (next: ClaimMethod) => {
      setRefusal(null);
      setMethod(next);
    },
    setName,
    showForm,
    step,
    useAnotherAccount,
  };
}
