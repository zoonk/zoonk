import { MyCertificates } from "@/components/required/my-certificates";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getMyCertificates } from "@/lib/required-reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/certificates">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Row that opens the certificates of whoever is reading, from work and elsewhere.",
    message: "Your certificates",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Certificates({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "courses" });
  const { certificates } = await getMyCertificates(address);
  return <MyCertificates certificates={certificates} />;
}

async function MyCertificatesFrame({ params }: Props) {
  const [t, title, { company }] = await Promise.all([getExtracted(), getTitle(), params]);

  return (
    <PlaceChildPage
      actions={
        <LearnLink
          className={buttonVariants({ size: "bar", variant: "outline" })}
          href={getCompanyPath(company, "/add-certificate")}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t({
            description: "A button. Sends a certificate somebody has from another school.",
            message: "Add one",
          })}
        </LearnLink>
      }
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Certificates params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function MyCertificatesPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <MyCertificatesFrame {...props} />
    </Suspense>
  );
}
