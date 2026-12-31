import { MissingPage } from "@/components/missing-page";
import { PersonFrame } from "@/components/person-frame";
import { BackToProjects, MoreProjects, ProjectDetails } from "@/components/project";
import { openPage } from "@/lib/open-page";
import { getMissingMetadata, getPersonMetadata } from "@/lib/page-metadata";
import { getProjectJsonLd } from "@/lib/person-json-ld";
import { UNLISTED_PROJECT } from "@/lib/unlisted";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { type Metadata } from "next";

type Props = PageProps<"/[address]/[lang]/projects/[projectId]">;

export function generateStaticParams() {
  return [{ projectId: UNLISTED_PROJECT }];
}

async function openProject({ params }: Props) {
  const [page, { projectId }] = await Promise.all([openPage(), params]);
  const project = page?.projects.find(({ id }) => id === projectId);
  return page && project ? { person: page.person, project } : null;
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
      <ProjectDetails language={person.language} project={project} />
      <MoreProjects person={person} project={project} />
    </PersonFrame>
  );
}
