import { EmptyPlace } from "@/components/app/empty-place";
import { getCertificatePath } from "@/lib/required-paths";
import { type seeMyCertificates } from "@zoonk/core/teams/proof/sent-certificates";
import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useRecordDay } from "./record-words";

type Certificate = z.output<typeof seeMyCertificates.output>["certificates"][number];

function CertificateRow({
  certificate,
  hasLinks,
}: {
  certificate: Certificate;
  /** Others in the list open. */
  hasLinks: boolean;
}) {
  const t = useExtracted();
  const day = useRecordDay();
  const { code, doneOn, isWaiting, title, validUntil } = certificate;

  const row = (
    <>
      <ListRowIcon>
        <AwardIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {(isWaiting || validUntil) && (
          <ListRowDescription>
            {isWaiting
              ? t({
                  description:
                    "Under a certificate somebody sent: whoever runs training hasn't looked at it yet.",
                  message: "Your company is checking it",
                })
              : t({
                  description: "Under a certificate: the last day it's good.",
                  message: "Good until {day}",
                  values: { day: day(validUntil) },
                })}
          </ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing>{day(doneOn)}</ListRowTrailing>
    </>
  );

  return code ? (
    <ListRowLink href={getCertificatePath(code)}>{row}</ListRowLink>
  ) : (
    <ListRow>
      {row}
      {hasLinks && <ListRowChevronSpace />}
    </ListRow>
  );
}

/** Everything they have a record of, from here and elsewhere, the ones still being checked first. */
export function MyCertificates({ certificates }: { certificates: readonly Certificate[] }) {
  const t = useExtracted();

  return certificates.length === 0 ? (
    <EmptyPlace
      description={t({
        description: "Where somebody's certificates will be, before there's any.",
        message:
          "Each course you finish leaves one here. Add the ones you have from other schools.",
      })}
      icon={AwardIcon}
      title={t({ description: "Somebody has no certificates.", message: "None yet" })}
    />
  ) : (
    <ListGroup>
      {certificates.map((certificate) => (
        <CertificateRow
          certificate={certificate}
          hasLinks={certificates.some(({ code }) => code !== null)}
          key={certificate.id}
        />
      ))}
    </ListGroup>
  );
}
