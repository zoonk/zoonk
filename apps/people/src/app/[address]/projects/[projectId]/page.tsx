import { MissingPage } from "@/components/missing-page";
import { PersonFrame } from "@/components/person-frame";
import { BackToProjects, MoreProjects, ProjectDetails } from "@/components/project";
import { openPerson } from "@/lib/open-page";
import { getMissingMetadata, getPersonMetadata } from "@/lib/page-metadata";
import { getProjectJsonLd } from "@/lib/person-json-ld";
import { UNLISTED_PROJECT } from "@/lib/unlisted";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { type Metadata } from "next";

type Props = PageProps<"/[address]/projects/[projectId]">;

export function generateStaticParams() {
  return [{ projectId: UNLISTED_PROJECT }];
}

async function openProject({ params }: Props) {
  const [person, { projectId }] = await Promise.all([openPerson(), params]);
  const project = person?.projects.find(({ id }) => id === projectId);
  return person && project ? { person, project } : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const page = await openProject(props);

  if (!page) {
    return getMissingMetadata();
  }

  const { person, project } = page;

  return getPersonMetadata({
    description: project.line ?? project.about,
    path: `/projects/${project.id}`,
    person,
    title: project.title,
  });
}

export default async function ProjectPage(props: Props) {
  const page = await openProject(props);

  if (!page) {
    return <MissingPage />;
  }

  const { person, project } = page;

  return (
    <PersonFrame current="projects" person={person}>
      <JsonLd items={[getProjectJsonLd(person, project)]} />
      <BackToProjects person={person} />
      <ProjectDetails person={person} project={project} />
      <MoreProjects person={person} project={project} />
    </PersonFrame>
  );
}
