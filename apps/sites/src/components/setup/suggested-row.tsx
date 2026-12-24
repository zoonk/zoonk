"use client";

import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { GlobeIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useAddDocument } from "../dashboard/sources/use-add-document";
import { AddRow } from "./material-rows";

/** The company's own help center or shop, whose address its website already gave us. */
export function SuggestedRow({ address }: { address: string }) {
  const t = useExtracted();
  const router = useRouter();
  const addDocument = useAddDocument();
  const [pending, startTransition] = useTransition();
  const { host, pathname } = new URL(address);
  const name = `${host}${pathname === "/" ? "" : pathname}`;

  const add = () =>
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        addDocument({ kind: "address", url: address }, "product"),
      );

      if (data) {
        router.refresh();
      }
    });

  return (
    <AddRow
      icon={GlobeIcon}
      line={t({
        description:
          "Under the address of a company's help center or shop, which its website links to.",
        message: "Linked from your website",
      })}
      title={name}
    >
      <Button
        aria-label={t("Add {title}", { title: name })}
        busy={pending}
        onClick={add}
        size="icon-bar"
        variant="outline"
      >
        <PlusIcon aria-hidden="true" />
      </Button>
    </AddRow>
  );
}
