import { ReaderTabPage } from "@/components/people/reader-tab-page";
import { OwnExperience } from "@zoonk/learner-web/people/own/own-experience";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]">;

export default function ReaderPage({ params }: Props) {
  return <ReaderTabPage own={<OwnExperience />} params={params} tab={null} />;
}
