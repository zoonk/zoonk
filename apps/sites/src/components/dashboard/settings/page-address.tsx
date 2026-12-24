"use client";

import { AddressField } from "@/components/address-field";
import { useAddress } from "@/components/use-address";
import { changeAddressAction } from "@/lib/dashboard/settings-actions";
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
          ask(() => changeAddressAction(address.name));
        }
      }}
    >
      <AddressField
        action={
          <Button busy={pending} disabled={!isFree} type="submit" variant="outline">
            {t({ description: "Moves a company's page to the address typed.", message: "Change" })}
          </Button>
        }
        address={address}
      />
    </form>
  );
}
