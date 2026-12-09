import { t } from "../../../_utils/localize";
import { guess, option } from "../../content";
import { type SeedLesson } from "../../types";

export const percentDiscountLesson: SeedLesson = {
  canDo: t(
    "You'll work out “buy 3, pay for 2” in your head.",
    "Você vai calcular “leve 3, pague 2” de cabeça.",
  ),
  description: t(
    "What you really pay in a sale, and the real discount behind “buy 3, pay for 2”.",
    "Quanto você paga de verdade numa promoção, e o desconto real por trás do “leve 3, pague 2”.",
  ),
  key: "percent-discount",
  minutes: 5,
  skills: ["percent-discount", "buy-x-pay-y"],
  steps: [
    {
      content: {
        text: t(
          "Ana spots an R$ 80 T-shirt with a sign: 25% off. At the register she's charged R$ 60. She frowns: shouldn't she pay R$ 20? Who got it right, Ana or the register?",
          "Ana vê uma camiseta de R$ 80 com uma placa: 25% de desconto. No caixa, cobram R$ 60. Ela estranha: não devia pagar R$ 20? Quem acertou, Ana ou o caixa?",
        ),
        variant: "text",
      },
      kind: "hook",
    },
    {
      content: {
        exampleLineSlot: {
          line: t(
            "Cut a pizza into four equal slices and eat one: 25% is gone, and the other 75% is still on the table.",
            "Corte uma pizza em quatro pedaços iguais e coma um: 25% se foram, e os outros 75% continuam na mesa.",
          ),
        },
        text: t(
          "25% off doesn't mean you pay 25%. It means you **don't** pay 25%. You pay the rest: 100% − 25% = **75%**.\n\nSo multiply the price by 0.75: R$ 80 × 0.75 = **R$ 60**.",
          "25% de desconto não quer dizer que você paga 25%. Quer dizer que você **não** paga 25%. Você paga o resto: 100% − 25% = **75%**.\n\nEntão multiplique o preço por 0,75: R$ 80 × 0,75 = **R$ 60**.",
        ),
        title: t("A discount is part of the price", "O desconto é uma parte do preço"),
      },
      kind: "explanation",
      skill: "percent-discount",
    },
    {
      content: {
        options: [
          guess("nine", t("R$ 9", "R$ 9"), true),
          guess("fifteen", t("R$ 15", "R$ 15")),
          guess("six", t("R$ 6", "R$ 6")),
          guess("fifty-one", t("R$ 51", "R$ 51")),
        ],
        question: t(
          "No calculator at hand: R$ 60 shorts are 15% off. How much is the discount?",
          "Sem calculadora: um short de R$ 60 tem 15% de desconto. De quanto é o desconto?",
        ),
        reveal: t(
          "R$ 9. The next screen shows a shortcut to get there in your head.",
          "R$ 9. A próxima tela mostra um atalho para chegar lá de cabeça.",
        ),
        variant: "guess",
      },
      kind: "hook",
    },
    {
      content: {
        text: t(
          "No calculator? Start from 10%, which is just moving the decimal point one place: 10% of 80 is 8.\n\n- 20% is two 10%s: 16\n- 5% is half of 10%: 4\n- 25% = 20% + 5% = 16 + 4 = 20\n\nThen subtract: 80 − 20 = R$ 60.",
          "Sem calculadora? Comece pelos 10%, que é só andar com a vírgula uma casa: 10% de 80 é 8.\n\n- 20% são dois 10%: 16\n- 5% é metade de 10%: 4\n- 25% = 20% + 5% = 16 + 4 = 20\n\nDepois é só subtrair: 80 − 20 = R$ 60.",
        ),
        title: t("The 10% shortcut", "O atalho dos 10%"),
      },
      kind: "explanation",
      skill: "percent-discount",
    },
    {
      content: {
        basis: null,
        options: [
          option(
            "discount",
            t("R$ 30", "R$ 30"),
            t(
              "That's the discount, 20% of 150. You pay what's left.",
              "Esse é o desconto, 20% de 150. Você paga o que sobra.",
            ),
          ),
          option(
            "paid",
            t("R$ 120", "R$ 120"),
            t("You pay 80% of 150: 0.8 × 150 = 120.", "Você paga 80% de 150: 0,8 × 150 = 120."),
            true,
          ),
          option(
            "reais",
            t("R$ 130", "R$ 130"),
            t(
              "That takes off 20 reais, not 20 percent. 20% of 150 is 30.",
              "Isso tira 20 reais, não 20 por cento. 20% de 150 é 30.",
            ),
          ),
          option(
            "quarter",
            t("R$ 125", "R$ 125"),
            t(
              "Close, but 20% of 150 is 30, not 25: two 10%s of 15 each.",
              "Quase, mas 20% de 150 é 30, não 25: dois 10% de 15 cada.",
            ),
          ),
        ],
        question: t(
          "Sneakers cost R$ 150 with 20% off. How much do you pay?",
          "Um tênis de R$ 150 está com 20% de desconto. Quanto você paga?",
        ),
      },
      kind: "check",
      skill: "percent-discount",
    },
    {
      content: {
        check: {
          answer: 52,
          explanation: t(
            "With 35% off you pay 65%: 0.65 × 80 = R$ 52. Every 5% more off takes R$ 4 off the price.",
            "Com 35% de desconto você paga 65%: 0,65 × 80 = R$ 52. Cada 5% a mais de desconto tira R$ 4 do preço.",
          ),
          inputs: [{ name: "off", value: 35 }],
          kind: "numeric",
          question: t(
            "With 35% off, how much do you pay for the T-shirt?",
            "Com 35% de desconto, quanto você paga pela camiseta?",
          ),
          tolerance: { kind: "absolute", value: 0.01 },
          unit: "R$",
        },
        data: { isExample: true },
        fields: {
          compareAt: 25,
          outputs: [
            {
              formula: "80 * (1 - off / 100)",
              id: "output",
              label: t("You pay", "Você paga"),
              unit: "R$",
            },
          ],
          variables: [
            {
              initial: 25,
              label: t("Discount", "Desconto"),
              max: 90,
              min: 0,
              name: "off",
              step: 5,
              unit: "%",
            },
          ],
        },
        prompt: t(
          "Slide the discount on the R$ 80 T-shirt and watch what you pay. The line drops R$ 8 for every 10%.",
          "Deslize o desconto da camiseta de R$ 80 e veja quanto você paga. A linha cai R$ 8 a cada 10%.",
        ),
        template: "formulaModel",
      },
      kind: "activity",
      skill: "percent-discount",
    },
    {
      content: {
        problem: t(
          "A store advertises **“Buy 4, pay for 3”**. Each piece costs R$ 30. What's the real discount on each piece?",
          "Uma loja anuncia **“Leve 4, pague 3”**. Cada peça custa R$ 30. Qual é o desconto real em cada peça?",
        ),
        result: t(
          "25% off each piece. The price didn't matter: 1 free out of 4 is always 1/4.",
          "25% de desconto em cada peça. O preço nem importou: 1 grátis em 4 é sempre 1/4.",
        ),
        steps: [
          {
            math: String.raw`4 \times 30 = 120`,
            text: t("Without the deal, 4 pieces would cost:", "Sem a promoção, 4 peças custariam:"),
          },
          { math: String.raw`3 \times 30 = 90`, text: t("You only pay for 3:", "Você só paga 3:") },
          {
            math: String.raw`120 - 90 = 30`,
            text: t("You save the difference:", "Você economiza a diferença:"),
          },
          {
            math: String.raw`\dfrac{30}{120} = \dfrac{1}{4} = 25\%`,
            text: t(
              "The discount is what you save out of what it would cost:",
              "O desconto é o que você economiza sobre o que custaria:",
            ),
          },
        ],
        title: t("Buy 4, pay for 3", "Leve 4, pague 3"),
      },
      kind: "workedExample",
      skill: "buy-x-pay-y",
    },
    {
      content: {
        basis: null,
        context: t(
          "A store advertises: **“Buy 3, pay for 2.”**",
          "Uma loja anuncia: **“Leve 3, pague 2.”**",
        ),
        options: [
          option(
            "a",
            t("20%", "20%"),
            t("That would be 1 free out of 5.", "Isso seria 1 grátis em 5."),
          ),
          option(
            "b",
            t("25%", "25%"),
            t(
              "That's 1 free out of 4: you divided the free piece by 4 instead of 3.",
              "Isso é 1 grátis em 4: você dividiu a peça grátis por 4, e não por 3.",
            ),
          ),
          option(
            "c",
            t("33.3%", "33,3%"),
            t(
              "You take 3 and get 1 free: 1 ÷ 3 ≈ 33.3% off each piece.",
              "Você leva 3 e ganha 1: 1 ÷ 3 ≈ 33,3% de desconto em cada peça.",
            ),
            true,
          ),
          option(
            "d",
            t("50%", "50%"),
            t(
              "That compares the free piece with the 2 you pay for. The discount is out of the full price of all 3.",
              "Isso compara a peça grátis com as 2 que você paga. O desconto é sobre o preço cheio das 3.",
            ),
          ),
          option(
            "e",
            t("66.7%", "66,7%"),
            t(
              "That's the share you pay, 2 out of 3, not the discount.",
              "Essa é a parte que você paga, 2 de 3, não o desconto.",
            ),
          ),
        ],
        question: t(
          "What's the real discount on the price of each item?",
          "Qual é o desconto real no preço de cada peça?",
        ),
      },
      kind: "check",
      screen: "application",
      skill: "buy-x-pay-y",
    },
    {
      content: {
        basis: null,
        context: t(
          "A store sells T-shirts for R$ 60 each and advertises “buy 3, pay for 2”. A friend says that's a 50% discount.",
          "Uma loja vende camisetas a R$ 60 cada e anuncia “leve 3, pague 2”. Um amigo diz que isso é 50% de desconto.",
        ),
        options: [
          option(
            "third",
            t("About 33%: R$ 60 off R$ 180", "Cerca de 33%: R$ 60 a menos sobre R$ 180"),
            t(
              "You pay R$ 120 for R$ 180 worth of T-shirts, so you save R$ 60. Measured against the full R$ 180, that's 1/3, about 33.3%.",
              "Você paga R$ 120 por R$ 180 em camisetas e economiza R$ 60. Sobre o preço cheio de R$ 180, isso é 1/3, cerca de 33,3%.",
            ),
            true,
          ),
          option(
            "half",
            t(
              "50%: one T-shirt free for every two paid",
              "50%: uma camiseta grátis a cada duas pagas",
            ),
            t(
              "That compares the free T-shirt with the 2 you pay for. A discount is measured against the full price of all 3, R$ 180, so R$ 60 off is 1/3.",
              "Isso compara a camiseta grátis com as 2 que você paga. O desconto é medido sobre o preço cheio das 3, R$ 180, então R$ 60 a menos é 1/3.",
            ),
          ),
          option(
            "two-thirds",
            t("About 67%: you pay for 2 of the 3", "Cerca de 67%: você paga 2 das 3"),
            t(
              "2 of 3 is the share you pay, not the share you save: you pay about 67% of the full price, so the discount is about 33%.",
              "2 de 3 é a parte que você paga, não a que você economiza: você paga cerca de 67% do preço cheio, então o desconto é de cerca de 33%.",
            ),
          ),
        ],
        question: t(
          "What's the real discount on the 3 T-shirts?",
          "Qual é o desconto de verdade nas 3 camisetas?",
        ),
      },
      kind: "check",
      screen: "application",
      skill: "buy-x-pay-y",
    },
    {
      content: {
        ideas: [
          {
            text: t(
              "With p% off, you pay (100 − p)% of the price.",
              "Com p% de desconto, você paga (100 − p)% do preço.",
            ),
          },
          {
            text: t(
              "10% is just moving the decimal point; build other percents from it.",
              "10% é só andar com a vírgula; monte as outras porcentagens a partir dele.",
            ),
          },
          {
            text: t(
              "“Buy X, pay for Y”: the discount is the free items out of X.",
              "“Leve X, pague Y”: o desconto é o número de itens grátis sobre X.",
            ),
          },
          {
            text: t(
              "Buy 3, pay for 2 is 1/3 ≈ 33.3% off, never 50%.",
              "Leve 3, pague 2 é 1/3 ≈ 33,3% de desconto, nunca 50%.",
            ),
          },
        ],
      },
      kind: "summary",
    },
  ],
  title: t("Percentages and discounts", "Porcentagem e descontos"),
};
