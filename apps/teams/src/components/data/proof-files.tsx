"use client";

import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { DownloadIcon, ShieldIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Everybody's proof in one row, as pages to read or print or as a table. */
export function ProofFiles({ pagesHref, tableHref }: { pagesHref: string; tableHref: string }) {
  const t = useExtracted();

  const pages = t({
    description:
      "Under a company's proof of training, which downloads as a file that opens in any browser.",
    message: "A page for each person",
  });

  const table = t("A spreadsheet");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <ListRowButton chevron={false}>
            <ListRowIcon>
              <ShieldIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Proof of training")}</ListRowTitle>
              <ListRowDescription>
                {t({
                  description:
                    "Under a company's proof of training: the two kinds of file it downloads as.",
                  message: "A page for each person, or a spreadsheet",
                })}
              </ListRowDescription>
            </ListRowContent>
            <DownloadIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0 self-center"
            />
          </ListRowButton>
        }
      />
      <DropdownMenuContent align="end">
        {/* Links of the browser's own, so each downloads with nothing else running. */}
        <DropdownMenuItem render={<a download href={pagesHref} />}>{pages}</DropdownMenuItem>
        <DropdownMenuItem render={<a download href={tableHref} />}>{table}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
