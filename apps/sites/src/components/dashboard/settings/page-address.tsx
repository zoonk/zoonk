"use client";

import { AddressField } from "@/components/address-field";
import { useAddress } from "@/components/use-address";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useBrandAction } from "../use-brand-action";

/** The address the page always has. Saving another one opens it there, and this one keeps working. */
export function PageAddress({ slug }: { slug: string }) {
  const t = useExtracted();
  const address = useAddress({ initial: slug, isKept: true });
  const { pending, run } = useBrandAction();
  const isFree = address.status === "available";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        if (isFree) {
          run({ input: { slug: address.name }, kind: "changeAddress" });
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
