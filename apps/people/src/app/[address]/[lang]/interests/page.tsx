import { TabPage, getTabMetadata } from "@/components/tab-page";

export function generateMetadata() {
  return getTabMetadata("interests");
}

export default function InterestsPage() {
  return <TabPage name="interests" />;
}
