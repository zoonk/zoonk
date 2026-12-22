import { AboutYouList } from "./about-you-list";
import { AboutYouSplit } from "./about-you-split";

export function AboutYouLayout({ children }: { children: React.ReactNode }) {
  return <AboutYouSplit list={<AboutYouList />}>{children}</AboutYouSplit>;
}
