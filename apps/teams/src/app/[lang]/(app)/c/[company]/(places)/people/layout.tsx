import { PickingProvider } from "@/components/people/picking";

/** Around every page of the list, so whoever is picked stays while it's searched and turned. */
export default function PeopleLayout({ children }: LayoutProps<"/[lang]/c/[company]/people">) {
  return <PickingProvider>{children}</PickingProvider>;
}
