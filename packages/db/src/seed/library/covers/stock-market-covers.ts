import { t } from "../../_utils/localize";
import { cover } from "../content";
import { type SeedCovers } from "../types";

export const stockMarketCovers: SeedCovers = {
  "brokers-exchanges": cover(
    "smartphone",
    t(
      "You tap buy on the bus, and seconds later a stranger has sold to you.",
      "Você toca em comprar no ônibus, e segundos depois um estranho vendeu para você.",
    ),
    t("Behind the buy button", "Por trás do botão"),
  ),
  "bubbles-crashes": cover(
    "grill",
    t(
      "Everyone at the barbecue bought the same stock. Nobody can say what the company does.",
      "No churrasco, todo mundo comprou a mesma ação. Ninguém sabe o que a empresa faz.",
    ),
    t("Too high, too fast", "Alto demais, rápido demais"),
  ),
  "clear-email": cover(
    "laptop",
    t(
      "Everyone read your message and nobody did a thing. What you needed was in the last line.",
      "Todos leram sua mensagem e ninguém fez nada. O que você precisava estava na última linha.",
    ),
    t("Writing so people act", "Escrever para que façam"),
  ),
  "compound-growth": cover(
    "tree",
    t(
      "For years the tree barely reaches the window. Then it’s over the roof.",
      "Por anos, a árvore mal chega à janela. Depois, passa do telhado.",
    ),
    t("Money over the years", "O dinheiro com os anos"),
  ),
  diversification: cover(
    "umbrella",
    t(
      "Rain empties the ice cream stand and sells out the umbrellas. Owning both changes the day.",
      "A chuva esvazia a sorveteria e esgota os guarda-chuvas. Ser dono dos dois muda o dia.",
    ),
    t("Spreading the risk", "Espalhar o risco"),
  ),
  dividends: cover(
    "banknote",
    t(
      "You sold nothing, and money still arrived. See where it came from.",
      "Você não vendeu nada, e mesmo assim chegou dinheiro. Veja de onde veio.",
    ),
    t("What reaches you", "O que chega até você"),
  ),
  indexes: cover(
    "television",
    t(
      "The news says stocks fell 2%, and yours went up. Both can be true.",
      "O jornal diz que as ações caíram 2%, e a sua subiu. Os dois podem estar certos.",
    ),
    t("The whole market", "O mercado inteiro"),
  ),
  "june-budget": cover(
    "piggy bank",
    t(
      "Thirty set aside looks like nothing the first month. Look again in the sixth.",
      "Trinta guardados parecem nada no primeiro mês. Olhe de novo no sexto.",
    ),
    t("A budget and a message", "Orçamento e recados"),
  ),
  "market-up-two-percent": cover(
    "stock chart",
    t(
      "You read it over breakfast. See what went up, and by how much for you.",
      "Você leu isso no café da manhã. Veja o que subiu, e quanto foi para você.",
    ),
    t("The market today", "A Bolsa hoje"),
  ),
  "news-expectations": cover(
    "newspaper",
    t(
      "The company announces a record profit, and its price drops the same morning.",
      "A empresa anuncia lucro recorde, e o preço dela cai na mesma manhã.",
    ),
    t("Good day, bad day", "Dia bom, dia ruim"),
  ),
  "own-a-share": cover(
    "bread loaf",
    t(
      "Part of the bakery is yours. You share its profit, and you still pay for your bread.",
      "Parte da padaria é sua. Você participa do lucro, e ainda paga pelo seu pão.",
    ),
    t("Owning a piece", "Ser dono de um pedaço"),
  ),
  "risk-and-time": cover(
    "refrigerator",
    t(
      "The fridge breaks the week the market falls. Some money can’t wait for it to come back.",
      "A geladeira quebra na semana em que a Bolsa cai. Tem dinheiro que não pode esperar.",
    ),
    t("Plans for your money", "Planos para o dinheiro"),
  ),
  "team-notice": cover(
    "notice board",
    t(
      "It’s been up since Monday, and everyone still asks what time to come.",
      "Está à vista desde segunda, e todo mundo ainda pergunta a que horas chegar.",
    ),
    t("Notes that work", "Recados que funcionam"),
  ),
  "where-price-comes-from": cover(
    "market stall",
    t(
      "At the market, one asks 10 and the other offers 8. They settle somewhere in between.",
      "Na feira, um pede 10 e o outro oferece 8. Eles fecham em algum ponto no meio.",
    ),
    t("Buyers and sellers", "Quem compra e quem vende"),
  ),
  "why-companies-sell": cover(
    "oven",
    t(
      "The bakery needs a new oven and can’t borrow. It can sell a part of itself.",
      "A padaria precisa de um forno novo e não tem crédito. Ela pode vender uma parte de si.",
    ),
    t("Money for the company", "Dinheiro para a empresa"),
  ),
};
