import { TaughtPage, getTaughtTitle } from "@/components/required/taught-page";
import { type Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTaughtTitle() };
}

export default function Page({
  params,
  searchParams,
}: PageProps<"/[lang]/c/[company]/courses/[training]/taught">) {
  return <TaughtPage params={params} place="courses" searchParams={searchParams} />;
}
