import "@repo/apps/main/src/app/base.css";
import "@repo/apps/main/src/app/utilities.css";
import "@repo/packages/player/src/_test-utils/fonts/fonts.css";
import mainEn from "@repo/apps/main/messages/en.po";
import mainPt from "@repo/apps/main/messages/pt.po";
import { learnMessages } from "@repo/packages/learn/src/messages.ts";
import { mergeMessages } from "@repo/packages/learner-web/src/i18n/merge-messages.ts";
import { playerMessages } from "@repo/packages/player/src/messages.ts";
import { NextIntlClientProvider } from "next-intl";
import { createRoot } from "react-dom/client";
import { TODAY } from "./story";

type View = (p: { lang: "en" | "pt"; state: string; q: URLSearchParams }) => React.ReactNode;

const modules = import.meta.glob<{ views: Record<string, View> }>([
  "./player.tsx",
  "./art.tsx",
  "./*/index.tsx",
]);
const q = new URLSearchParams(location.search);
const only = q.get("views");
const wanted = Object.entries(modules)
  .filter(([path]) => !only || path === `./${only}/index.tsx` || path === `./${only}.tsx`)
  .map(([, load]) => load());
const loaded = await Promise.all(wanted);
const views: Record<string, View> = Object.assign({}, ...loaded.map((module) => module.views));

const lang = q.get("lang") === "pt" ? "pt" : "en";
const messages = mergeMessages(
  await playerMessages(lang),
  await learnMessages(lang),
  lang === "pt" ? mainPt : mainEn,
);
const view = q.get("view");
const View = view ? views[view] : () => <pre>{Object.keys(views).sort().join("\n")}</pre>;

if (!View) throw new Error(`Unknown studio view: ${view}`);

createRoot(document.getElementById("root")!).render(
  <NextIntlClientProvider
    locale={lang === "pt" ? "pt-BR" : "en-US"}
    messages={messages}
    now={new Date(TODAY)}
    timeZone="America/Sao_Paulo"
  >
    <View lang={lang} state={q.get("state") ?? "answering"} q={q} />
  </NextIntlClientProvider>,
);
