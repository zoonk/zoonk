"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { LinkedinBrandIcon } from "@zoonk/ui/components/brand-icons";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { type CertificateLinks } from "@zoonk/utils/certificate-links";
import { DownloadIcon, PrinterIcon, ShareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CertificateLinkedInDialog } from "./certificate-linkedin";
import { CertificateShareDialog, useShareCertificate } from "./certificate-share";

/** Both take the print picture, which stays light whatever the theme. */
export function PrintAndDownload({ links }: { links: CertificateLinks }) {
  const t = useExtracted();

  return (
    <>
      <Button onClick={() => globalThis.print()} size="lg" variant="outline">
        <PrinterIcon aria-hidden="true" data-icon="inline-start" />
        {t("Print")}
      </Button>
      <a
        className={buttonVariants({ size: "lg", variant: "outline" })}
        download
        href={`${links.imageUrls.print}&download=1`}
      >
        <DownloadIcon aria-hidden="true" data-icon="inline-start" />
        {t("Download")}
      </a>
    </>
  );
}

/** Share leads. */
export function CertificateSharing({
  facts,
  links,
}: {
  facts: CertificateFacts;
  links: CertificateLinks;
}) {
  const t = useExtracted();
  const [dialog, setDialog] = useState<"linkedin" | "share" | null>(null);

  const { prepare, share } = useShareCertificate({
    facts,
    links,
    openDialog: () => setDialog("share"),
  });

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" data-slot="certificate-sharing">
        {/* oxlint-disable-next-line zoonk/main-action-in-bar -- The first of four things to do with the picture they sit under. */}
        <Button
          className="col-span-2"
          onClick={() => void share()}
          onPointerDown={prepare}
          size="lg"
        >
          <ShareIcon aria-hidden="true" data-icon="inline-start" />
          {t("Share")}
        </Button>
        <PrintAndDownload links={links} />
        <Button
          aria-haspopup="dialog"
          className="col-span-2"
          onClick={() => setDialog("linkedin")}
          size="lg"
          variant="outline"
        >
          <LinkedinBrandIcon aria-hidden="true" data-icon="inline-start" />
          {t("Add to LinkedIn")}
        </Button>
      </div>

      <CertificateShareDialog
        facts={facts}
        links={links}
        onOpenChange={(open) => setDialog(open ? "share" : null)}
        open={dialog === "share"}
      />
      <CertificateLinkedInDialog
        facts={facts}
        links={links}
        onOpenChange={(open) => setDialog(open ? "linkedin" : null)}
        open={dialog === "linkedin"}
      />
    </>
  );
}
