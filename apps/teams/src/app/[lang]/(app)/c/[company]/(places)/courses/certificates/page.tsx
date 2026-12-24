import { CompanyChildPage } from "@/components/app/company-child-page";
import { MyCertificates } from "@/components/required/my-certificates";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getMyCertificates } from "@/lib/required-reads";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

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

async function AddOne({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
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
  );
}

export default async function MyCertificatesPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      actions={<AddOne params={params} />}
      back={{ label: t("Courses"), path: "/courses" }}
      params={params}
      title={await getTitle()}
    >
      <Certificates params={params} />
    </CompanyChildPage>
  );
}
