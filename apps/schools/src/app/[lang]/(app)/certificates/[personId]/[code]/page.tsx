import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { StudentCertificate } from "@/components/student-app/student-certificate";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getStudentCertificatePath } from "@/lib/school-paths";
import { getCertificateUrl } from "@/lib/training/certificate-url";
import { getCertificates } from "@zoonk/core/schools/student/get-certificates";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/certificates/[personId]/[code]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your certificate") };
}

async function Certificate({ params }: Props) {
  const { code, personId } = await params;
  const answer = await getCertificates({ personId });

  if (answer.status === "signedOut") {
    return <SignInGate isStudents next={getStudentCertificatePath({ code, personId })} />;
  }

  const { certificates, name, school } = readyOrMissing(answer);
  const certificate = certificates.find((one) => one.code === code);

  return certificate ? (
    <StudentCertificate
      certificate={certificate}
      name={name}
      school={school}
      url={getCertificateUrl(code)}
    />
  ) : (
    notFound()
  );
}

export default async function CertificatePage(props: Props) {
  const t = await getExtracted();

  return (
    <ListPage back={{ href: "/subjects", label: t("Subjects") }}>
      <Certificate {...props} />
    </ListPage>
  );
}
