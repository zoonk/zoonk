import { ListDetailSplit } from "../components/list-detail-split";
import { AboutYouList } from "./about-you-list";

export function AboutYouLayout({ children }: { children: React.ReactNode }) {
  return <ListDetailSplit list={<AboutYouList />}>{children}</ListDetailSplit>;
}
