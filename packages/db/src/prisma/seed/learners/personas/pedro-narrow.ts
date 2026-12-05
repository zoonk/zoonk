import { type SeedLanguage, localizeText, t } from "../../_utils/localize";
import { libraryIds } from "../../library/library-ids";

/**
 * Pedro's goal asked as one narrow question (`pnpm dev:persona pedro --state narrow-goal`): the
 * same stock market lessons, each with what it settles in the question, as a narrow goal's plan
 * keeps them.
 */
const pedroNarrowGoal = {
  connections: {
    bubbles: t(
      "A payout from a hyped stock can vanish with its price, so this tells a bubble from steady income.",
      "Um pagamento de uma ação da moda pode sumir junto com o preço, então isso separa bolha de renda estável.",
    ),
    "compound-growth": t(
      "Reinvesting payouts instead of spending them decides how fast the income grows.",
      "Reinvestir os pagamentos em vez de gastá-los decide a velocidade com que a renda cresce.",
    ),
    diversification: t(
      "Income from one company stops when it cuts its payout; spreading it out keeps the rest coming.",
      "A renda de uma só empresa para quando ela corta o pagamento; espalhar mantém o resto chegando.",
    ),
    dividends: t(
      "Dividends are the income itself, and a company can cut them whenever it decides.",
      "Os dividendos são a própria renda, e a empresa pode cortá-los quando decidir.",
    ),
    expectations: t(
      "A dividend cut moves the price because markets trade on what they expect next.",
      "Um corte de dividendos mexe no preço porque o mercado negocia o que espera do futuro.",
    ),
    indexes: t(
      "An index fund pays the dividends of many companies at once, which steadies the income.",
      "Um fundo de índice paga os dividendos de muitas empresas de uma vez, o que deixa a renda mais estável.",
    ),
    ipo: t(
      "A company that sells shares to grow often keeps its profit, so it may pay little for years.",
      "Uma empresa que vende ações para crescer costuma guardar o lucro, então pode pagar pouco por anos.",
    ),
    "risk-horizon": t(
      "Living on payouts means holding through bad years, so how long the money can wait decides the plan.",
      "Viver de pagamentos exige segurar nos anos ruins, então quanto tempo o dinheiro pode esperar decide o plano.",
    ),
    "shareholder-rights": t(
      "Nobody promises shareholders a payout, which is the first limit on living from dividends.",
      "Ninguém promete pagamento ao acionista, e esse é o primeiro limite de viver de dividendos.",
    ),
  },
  details: { breadth: "bounded", purpose: "deep" },
  prompt: t("Can I live on stock dividends?", "Dá para viver de dividendos de ações?"),
  title: t("Living on dividends", "Viver de dividendos"),
} as const;

/** The narrow goal in the copy's language, with each sentence on its seeded Library skill. */
export function buildPedroNarrowGoal(language: SeedLanguage) {
  return {
    connections: Object.fromEntries(
      Object.entries(pedroNarrowGoal.connections).map(([skill, text]) => [
        libraryIds.skill("stock-market", skill, language),
        localizeText(text, language),
      ]),
    ),
    details: pedroNarrowGoal.details,
    prompt: localizeText(pedroNarrowGoal.prompt, language),
    title: localizeText(pedroNarrowGoal.title, language),
  };
}
