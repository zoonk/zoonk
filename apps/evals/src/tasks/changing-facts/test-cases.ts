import { type TestCase } from "@/lib/types";
import {
  type ChangingFactsParams,
  type ChangingFactsTopic,
} from "@zoonk/ai/tasks/research/changing-facts";
import { type ChangingFactsExpected } from "./task";

function topicCase(
  id: string,
  language: string,
  goal: string,
  topics: ChangingFactsTopic | ChangingFactsTopic[],
) {
  return {
    expected: { topics: Array.isArray(topics) ? topics : [topics] },
    id,
    language,
    userInput: { goal },
  } satisfies TestCase<ChangingFactsExpected, ChangingFactsParams>;
}

export const TEST_CASES: TestCase<ChangingFactsExpected, ChangingFactsParams>[] = [
  topicCase("enem", "pt", "quero passar no ENEM desse ano pra enfermagem", "exam"),
  topicCase("tcdf", "pt", "Concurso TCDF 2026 analista administrativo", "exam"),
  topicCase("sat", "en", "Get a 1450 on the SAT in March", "exam"),
  topicCase("abitur", "de", "Abitur 2027 in Bayern bestehen, Mathe und Deutsch", "exam"),
  topicCase("bac", "fr", "réussir le bac de philo en juin", "exam"),
  topicCase("ielts", "en", "IELTS 7.0 for my visa", "exam"),
  topicCase("math-for-enem", "pt", "matemática para o ENEM", "exam"),
  topicCase("income-tax", "pt", "declarar meu imposto de renda 2027 sozinho", "regulation"),
  topicCase("gdpr", "en", "GDPR compliance for my startup's app", "regulation"),
  topicCase("visa", "en", "how to get a Portuguese digital nomad visa", "regulation"),
  topicCase(
    "labor-law",
    "pt",
    "direitos trabalhistas na CLT atual para o meu primeiro emprego",
    "regulation",
  ),
  topicCase(
    "nextjs",
    "en",
    "what's new in the latest Next.js version and how to migrate",
    "product",
  ),
  topicCase("ios-sdk", "en", "build apps with this year's iOS SDK and SwiftUI features", "product"),
  topicCase("aws-services", "de", "Neue AWS-Dienste für Serverless 2026", "product"),
  topicCase("learn-nextjs", "en", "Learn Next.js", "product"),
  topicCase("iphone-camera", "en", "Use my iPhone 13 camera better", "product"),
  topicCase("jira-to-linear", "en", "Move my team from Jira to Linear", "product"),
  topicCase("excel-dashboards", "en", "Excel dashboards", "product"),
  topicCase("nubank-app", "pt", "aprender a usar o app do Nubank para investir", "product"),
  topicCase("marathon-shoes", "en", "Run a marathon in Nike shoes", "none"),
  topicCase("jira-vs-linear", "en", "Jira vs Linear for a startup", "none"),
  topicCase("javascript", "en", "Learn JavaScript", "none"),
  topicCase("photography", "en", "Photography basics", "none"),
  topicCase("rust-language", "en", "learn Rust to write fast command-line tools", "none"),
  topicCase("kubernetes", "en", "deploy my services on Kubernetes", "none"),
  topicCase("postgresql", "pt", "aprender PostgreSQL para o backend da minha loja", "none"),
  topicCase("html-css", "en", "master HTML and CSS for responsive pages", "none"),
  topicCase(
    "github-actions",
    "en",
    "automate my repo's tests and deploys with GitHub Actions",
    "product",
  ),
  topicCase("firefox-privacy", "en", "set up Firefox to protect my privacy", "product"),
  topicCase("figma-screens", "en", "Learn Figma to design app screens", "product"),
  topicCase("dji-drone", "en", "Fly my DJI Mini 4 Pro drone for real estate photos", "product"),
  topicCase("hubspot-crm", "en", "Set up HubSpot CRM for my sales team", "product"),
  topicCase("arcgis-maps", "en", "Make maps with ArcGIS Pro", "product"),
  topicCase("davinci-resolve", "pt", "editar vídeos no DaVinci Resolve", "product"),
  topicCase("kafka", "en", "Learn Apache Kafka", "none"),
  topicCase("elixir", "en", "learn Elixir", "none"),
  topicCase("calculus", "en", "calculus from scratch", "none"),
  topicCase("history", "pt", "história do Brasil colonial", "none"),
  topicCase("spanish", "pt", "aprender espanhol para viajar", "none"),
  topicCase("python", "en", "learn Python programming", "none"),
  topicCase("photosynthesis", "en", "how does photosynthesis work", "none"),
  topicCase("accounting", "en", "accounting basics", "none"),
];
