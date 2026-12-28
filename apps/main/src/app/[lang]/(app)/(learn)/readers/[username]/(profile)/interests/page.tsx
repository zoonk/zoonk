import { ReaderTabPage } from "@/components/people/reader-tab-page";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]/interests">;

export default function ReaderInterestsPage({ params }: Props) {
  return <ReaderTabPage params={params} tab="interests" />;
}
