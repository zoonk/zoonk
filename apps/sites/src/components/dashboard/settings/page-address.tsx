"use client";

import { AddressField } from "@/components/address-field";
import { useAddress } from "@/components/use-address";
import { requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useProtectedAction } from "../use-protected-action";

/** The address the page always has. Another one is approved on zoonk.com, and this one keeps working. */
export function PageAddress({ slug }: { slug: string }) {
  const t = useExtracted();
  const address = useAddress({ initial: slug, isKept: true });
  const { ask, pending } = useProtectedAction();
  const isFree = address.status === "available";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (isFree) {
          ask(() =>
            requestProtectedAction({ input: { slug: address.name }, kind: "changeAddress" }),
          );
        }
      }}
    >
      <AddressField
        action={
          <Button
            busy={pending}
            className="min-w-24"
            disabled={!isFree}
            type="submit"
            variant="outline"
          >
            {t("Save")}
          </Button>
        }
        address={address}
      />
    </form>
  );
}
