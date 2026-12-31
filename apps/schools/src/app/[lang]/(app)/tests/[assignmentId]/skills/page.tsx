import { BySkill } from "@/components/tests/by-skill";
import { ResultPage } from "@/components/tests/result-page";
import { getTestSkillsPath } from "@/lib/check-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Opens how a class did on each skill a test asks for.",
    message: "Each skill",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

export default async function TestSkillsPage({
  params,
}: PageProps<"/[lang]/tests/[assignmentId]/skills">) {
  return (
    <ResultPage getPath={getTestSkillsPath} params={params} title={await getTitle()}>
      {({ exam, lists, mayChange, skills }) => (
        <BySkill exam={exam} lists={lists} mayOpen={mayChange} skills={skills} />
      )}
    </ResultPage>
  );
}
