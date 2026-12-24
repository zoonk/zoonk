import { EmptyPlace } from "@/components/app/empty-place";
import { FreshVisit } from "@/components/app/fresh-visit";
import { CheckCertificates } from "@/components/required/check-certificates";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getRequired, getSentCertificates } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { AwardIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/certificates">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description:
      "Row that opens certificates people sent from other schools, for somebody to say if they count.",
    message: "Certificates to check",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Certificates({ params }: Pick<Props, "params">) {
  const [t, { address }] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "required" }),
  ]);

  const [sent, { today, trainings }] = await Promise.all([
    getSentCertificates(address),
    getRequired(address),
  ]);

  return sent.length > 0 ? (
    <FreshVisit>
      <CheckCertificates
        company={address}
        sent={sent}
        today={today}
        trainings={trainings.map(({ id, title }) => ({ id, title }))}
      />
    </FreshVisit>
  ) : (
    <EmptyPlace
      icon={AwardIcon}
      title={t({
        description: "Where certificates people send wait for a yes, when none does.",
        message: "None to check",
      })}
    />
  );
}

async function CertificatesFrame({ params }: Props) {
  const [required, title, { company }] = await Promise.all([
    getRequiredTitle(),
    getTitle(),
    params,
  ]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(company), label: required }}
      className="gap-9"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Certificates params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function CertificatesPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <CertificatesFrame {...props} />
    </Suspense>
  );
}
