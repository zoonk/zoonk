import { usePlainDate } from "@/components/given/day";
import { CertificateRow } from "@/components/results/certificate-row";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { type SeenPerson } from "./their-work";

function useCertificateWords(today: Date) {
  const t = useExtracted();
  const toDate = usePlainDate(today);

  return ({ isFromBefore, validUntil }: SeenPerson["certificates"][number]) => ({
    day:
      validUntil &&
      t({
        description: "[date] At the end of a certificate's row. {day} is a date.",
        message: "until {day}",
        values: { day: toDate(validUntil, "row") },
      }),
    note: isFromBefore
      ? t({
          description: "What a record of training shows: it's from before the company used Zoonk.",
          message: "From before Zoonk",
        })
      : null,
  });
}

/** What they were taught in a room, brought from elsewhere or had before Zoonk. */
export function TheirCertificates({
  company,
  person: { certificates, today },
}: {
  company: string;
  person: Pick<SeenPerson, "certificates" | "today">;
}) {
  const t = useExtracted();
  const toShown = useCertificateWords(today);

  return (
    certificates.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Certificates")}</PageSectionTitle>
        <ListGroup>
          {certificates.map((certificate) => (
            <CertificateRow
              certificate={{ ...certificate, ...toShown(certificate) }}
              company={company}
              hasLinks={certificates.some(({ code, hasFile }) => code || hasFile)}
              key={certificate.id}
            />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
