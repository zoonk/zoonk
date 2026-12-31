import { TabPage, getTabMetadata } from "@/components/tab-page";

export function generateMetadata() {
  return getTabMetadata("projects");
}

export default function ProjectsPage() {
  return <TabPage name="projects" />;
}
