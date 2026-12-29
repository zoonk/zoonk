import { PersonNotFound } from "@/components/people/person-not-found";
import { getPersonProjectStaticParams } from "@/data/catalog/catalog-static-params";
import { getPersonMetadata } from "@/lib/people/person-metadata";
import { readPerson } from "@/lib/people/read-person";
import { getPublicProject } from "@zoonk/core/people/public/get-public-person";
import { PersonMenu } from "@zoonk/learner-web/people/person-menu";
import { PersonProjectPage } from "@zoonk/learner-web/people/project-page";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/people/[username]/projects/[projectId]">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getPersonProjectStaticParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ projectId, username }, { person }] = await Promise.all([params, readPerson(params)]);
  const project = await getPublicProject({ projectId, username });

  return getPersonMetadata({
    description: project?.line,
    path: `/projects/${projectId}`,
    person: project && person,
    title: project?.title,
  });
}

export default async function VisitedProjectPage({ params }: Props) {
  const project = await getPublicProject(await params);

  if (!project) {
    return <PersonNotFound />;
  }

  const { person, title } = project;

  return (
    <PersonProjectPage
      menu={
        <PersonMenu
          isVisitor
          name={person.name}
          project={{ id: project.id, title }}
          username={person.username}
        />
      }
      project={project}
    />
  );
}
