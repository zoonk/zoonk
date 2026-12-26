import {
  DownloadPage,
  getDownloadMetadata,
} from "@/components/marketing/app-download/download-page";

export const ensureStatic = "navigation";

export const generateMetadata = () => getDownloadMetadata();

export default function Download() {
  return <DownloadPage />;
}
