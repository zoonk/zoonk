"use client";

import { AccountActions } from "@/components/account/account-frame";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { InputError } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { makeMediaAction } from "./make-media-action";

type Making = {
  count: number;
  onlyPictures: boolean;
  target: { batchId: string; organizationId: string };
};

/**
 * Says yes to making what a tool's proposal needs. It spends, but publishes nothing: the passkey
 * comes after, on what was made.
 */
function useMakeMedia({ count, onlyPictures, target }: Making) {
  const t = useExtracted("approve");
  const [isPending, startTransition] = useTransition();
  const [isFailed, setIsFailed] = useState(false);

  const make = () => {
    setIsFailed(false);

    startTransition(async () => {
      const { data } = await safeAsync(() => makeMediaAction(target));
      setIsFailed(data?.status !== "started");
    });
  };

  return {
    failure: isFailed && <InputError role="alert">{t("That didn’t work. Try again.")}</InputError>,
    isPending,
    label: onlyPictures
      ? t("{count, plural, one {Make the picture} other {Make the pictures}}", { count })
      : t("Make them"),
    make,
  };
}

/** Among what's proposed, while the page's bar approves the rest. */
export function MakeMedia(props: Making) {
  const { failure, isPending, label, make } = useMakeMedia(props);

  return (
    <div className="flex flex-col gap-2">
      {failure}
      <Button busy={isPending} onClick={make} size="lg" type="button" variant="outline">
        {label}
      </Button>
    </div>
  );
}

/** The page's bar while nothing on it can be approved yet. `children` is the way out beside it. */
export function MakeMediaActions({ children, ...props }: Making & { children: React.ReactNode }) {
  const { failure, isPending, label, make } = useMakeMedia(props);

  return (
    <AccountActions note={failure}>
      {children}
      <EnterButton busy={isPending} enter="off" onClick={make} type="button">
        {label}
      </EnterButton>
    </AccountActions>
  );
}
