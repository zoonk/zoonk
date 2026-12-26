import { NoticeSettings } from "@/components/settings/notice-settings";
import { SettingsPage } from "@/components/settings/settings-page";
import { WhatTheySee } from "@/components/settings/what-they-see";
import { CompanyName } from "@/components/steps/company-name";
import { getNotice } from "@/lib/reads";
import { Surface } from "@zoonk/learn/_components/surface";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/c/[company]/settings/notice">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description:
        "[privacy-settings] The page inside Settings that tells people what their company sees of them.",
      id: "settingsPrivacy",
      message: "Privacy",
    }),
  };
}

export default async function NoticePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      params={params}
      render={async (company) => {
        const { line, people, read, unread } = await getNotice(company.address);

        return (
          <NoticeSettings
            company={company.address}
            line={line}
            people={people}
            read={read}
            unread={unread}
          >
            <Surface className="flex flex-col gap-8 p-5 sm:p-8">
              <CompanyName {...company} />
              <WhatTheySee companyName={company.name} line={line} />
            </Surface>
          </NoticeSettings>
        );
      }}
      title={t({
        description:
          "[privacy-settings] The page inside Settings that tells people what their company sees of them.",
        id: "settingsPrivacy",
        message: "Privacy",
      })}
    />
  );
}
