import { FamilyDoor } from "@/components/family/family-door";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("I’m a parent or guardian") };
}

export default function FamilyPage() {
  return <FamilyDoor />;
}
