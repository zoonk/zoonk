import { ReaderTabPage } from "@/components/people/reader-tab-page";
import { OwnInterests } from "@zoonk/learner-web/people/own/own-interests";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]/interests">;

export default function ReaderInterestsPage({ params }: Props) {
  return <ReaderTabPage own={<OwnInterests />} params={params} tab="interests" />;
}
