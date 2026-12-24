import { HomeRoom } from "@/components/home-room";
import { SiteFrame } from "@/components/site-frame";
import { Suspense } from "react";

/** The page a company's address opens on, whose shape is there before anything about it is known. */
export default function HomeLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  return (
    <Suspense fallback={<HomeRoom />}>
      <SiteFrame>{children}</SiteFrame>
    </Suspense>
  );
}
