import { TabPage, getTabMetadata } from "@/components/tab-page";

export function generateMetadata() {
  return getTabMetadata("skills");
}

export default function SkillsPage() {
  return <TabPage name="skills" />;
}
