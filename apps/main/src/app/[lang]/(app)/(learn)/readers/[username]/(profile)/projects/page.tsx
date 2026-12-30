import { ReaderTabPage } from "@/components/people/reader-tab-page";
import { OwnProjects } from "@zoonk/learner-web/people/own/own-projects";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]/projects">;

export default function ReaderProjectsPage({ params }: Props) {
  return <ReaderTabPage own={<OwnProjects />} params={params} tab="projects" />;
}
