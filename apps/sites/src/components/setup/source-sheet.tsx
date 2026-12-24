"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type AcademySource } from "@zoonk/core/brands/pages/get-academy-material";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted, useFormatter } from "next-intl";
import { DocumentProblem } from "../dashboard/sources/document-problem";
import { usePageCount } from "../dashboard/sources/document-words";
import { ProveWebsite } from "../dashboard/sources/prove-website";
import { usePublish } from "../dashboard/use-publish";

/** One thing the company gave us: what it brought, what's wrong with it, and taking it out. */
export function SourceSheet({ onClose, source }: { onClose: () => void; source: AcademySource }) {
  const t = useExtracted();
  const format = useFormatter();
  const pages = usePageCount(source);
  const { publish, publishing } = usePublish();
  const { domain, finds, id, problem, products, title, website } = source;
  const canProve = website && !website.isOwn && domain;

  function remove() {
    publish({
      message: t("Removed"),
      onPublished: onClose,
      save: () =>
        publishEditAction({
          archive: true,
          id,
          model: "BrandDocument",
          was: { productIds: products.map((product) => product.id) },
        }),
    });
  }

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle className="wrap-anywhere">{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-6 pt-2">
          {problem ? (
            <DocumentProblem canEdit document={source} problem={problem} />
          ) : (
            <p className="text-muted-foreground text-base text-pretty">
              {finds.length > 0 ? format.list(finds) : pages}
            </p>
          )}
          {canProve && (
            <section className="flex flex-col gap-4">
              <h3 className="text-base font-semibold text-pretty">
                {t({
                  description:
                    "Over the ways to show that a website a company just added is its own. Until then we read its pages for the courses but don't add the products sold there.",
                  message: "Is it yours? Show it, and we’ll add what you sell there.",
                })}
              </h3>
              <ProveWebsite documentId={id} domain={canProve} />
            </section>
          )}
        </DrawerContent>
        <DrawerFooter>
          <Button busy={publishing} onClick={remove} size="lg" variant="outline">
            {t({
              description:
                "[company-content] Takes a website or a file out of a company's sources.",
              id: "removeCompanyContent",
              message: "Remove",
            })}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
