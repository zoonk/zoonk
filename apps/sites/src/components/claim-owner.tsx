"use client";

import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";

export type Account = { email: string; name: string };

/** The account that will run the page, when it isn't the one the person just proved an address of. */
export function PageOwner({
  account,
  busy,
  onChange,
}: {
  account: Account;
  busy: boolean;
  onChange: () => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">
        {t({
          description:
            "Over the name and email of the account a company's page will belong to, before someone takes it over.",
          message: "The page’s owner",
        })}
      </p>
      <div className="bg-muted flex items-center gap-3 rounded-lg p-3">
        <PersonAvatar person={account} size="default" />
        <p className="min-w-0 text-sm wrap-anywhere">
          <span className="block font-medium">{account.name}</span>
          <span className="text-muted-foreground block">{account.email}</span>
        </p>
      </div>
      <button
        className="soft-link text-muted-foreground self-start text-sm"
        disabled={busy}
        onClick={onChange}
        type="button"
      >
        {t("Use another account")}
      </button>
    </div>
  );
}
