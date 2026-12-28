import { ReaderTabPage } from "@/components/people/reader-tab-page";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]">;

export default function ReaderPage({ params }: Props) {
  return <ReaderTabPage params={params} tab={null} />;
}
