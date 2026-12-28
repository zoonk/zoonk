import { ReaderTabPage } from "@/components/people/reader-tab-page";
import { OwnExperience } from "@zoonk/learner-web/people/own/own-experience";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]/experience">;

export default function ReaderExperiencePage({ params }: Props) {
  return <ReaderTabPage own={<OwnExperience />} params={params} tab="experience" />;
}
