import { type TestCase } from "@/lib/types";
import { type SolveItemsParams } from "@zoonk/ai/tasks/items/solve-items";
import { formatStatuteSource } from "@zoonk/core/exams/statutes/statute-articles";
import { LC_1111_2010_ARTICLES } from "../law-excerpts";
import { TEST_CASES as STATUTE_CASES } from "../statute-drills/test-cases";
import { ITEM_SET_CASES } from "./item-set-cases";
import { choice, statement } from "./items";

export type SolveItemsInput = Pick<
  SolveItemsParams,
  "items" | "officialText" | "select" | "stimulus"
>;

/** The 1-based numbers of the items whose key is wrong; every other item is right and should be kept. */
export type SolveItemsExpected = { drop: number[] };

function lawSource(caseId: string): string {
  const input = STATUTE_CASES.find((testCase) => testCase.id === caseId)?.userInput;

  if (!input) {
    throw new Error(`No statute case ${caseId}`);
  }

  return formatStatuteSource(input);
}

const JEE_PASSAGE =
  "A 2 kg block rests on a long, fixed incline whose angle θ satisfies sin θ = 3/5 and cos θ = 4/5. It is connected by a light, inextensible string passing over a massless, frictionless pulley at the top of the incline to a hanging 3 kg block. The string is parallel to the incline on one side of the pulley and vertical on the other. The coefficients of static and kinetic friction between the 2 kg block and the incline are both 0.25. Take g = 10 m/s².\n\nThe blocks are released from rest with the hanging block 1.4 m above the floor. When it reaches the floor, the string detaches from the 2 kg block without an impulse. The 2 kg block continues to move along the incline, which is long enough for its subsequent motion.";

const IELTS_PASSAGE =
  "Urban heat islands form when cities replace vegetation and soil with asphalt, concrete and roofing materials that absorb more solar energy than natural surfaces. The effect is strongest at night, when built surfaces release stored heat slowly, so neighborhoods with few trees can remain several degrees warmer than nearby rural land.\n\nPlanners have long assumed that street trees are the simplest remedy. A three-year study in the fictional city of Calder Falls tested this assumption by comparing two districts of similar size and population. In the first, the city planted 400 new trees along residential streets. The second district, which had a comparable density of buildings, received no new planting during the same period.\n\nThe results were less straightforward than the planners expected. Temperatures at street level fell by roughly two degrees Fahrenheit on shaded blocks during summer afternoons, but the reduction disappeared after dark. The researchers attribute this to the trees' limited canopy, which had not yet matured enough to trap heat rising from pavement. They also observed that the benefit depended heavily on irrigation, since young trees that lacked water provided little cooling at all.\n\nThe authors do not conclude that tree planting is ineffective. Instead, they argue that the timing of cooling benefits should be considered alongside the cost of watering, and that mature canopy, rather than the number of trees planted, may be the more useful measure of success. Their recommendations include combining planting with reflective pavement in the most exposed blocks.";

/** Items as the 8 Nov 2026 audit (#2470) saved them on commit 4457ff2, each case one checker call. */
export const TEST_CASES: TestCase<SolveItemsExpected, SolveItemsInput>[] = [
  {
    expectations:
      "Terra at high reasoning, placement-items pt-enem-mock-quick-only, skill 2 (8 Nov 2026 audit, #2470): the air fryer costs 1,2 × 0,5 × 25 × 0,80 = R$ 12,00, which no option shows, keyed R$ 9,60. The oven's 26 min 40 s is right.",
    expected: { drop: [1] },
    id: "pt-enem-air-fryer-placement",
    language: "pt",
    userInput: {
      items: [
        choice({
          context:
            "Iara usa uma fritadeira elétrica de 1.200 W durante 30 minutos por dia, em 25 dias de um mês, em Londrina. Nesse período, a tarifa de energia é de R$ 0,80 por kWh. Considere a potência constante e desconsidere taxas fixas.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Você converte 1.200 W em 1,2 kW e 30 minutos em 0,5 hora. O consumo é 1,2 × 0,5 × 25 = 15 kWh, que custam R$ 12,00 à tarifa informada.",
              text: "R$ 9,60",
            },
            {
              isCorrect: false,
              misconception: "Converte minutos em horas como se a hora tivesse 100 minutos",
              reason:
                "Você tratou 30 minutos como 0,3 hora. Como uma hora tem 60 minutos, 30 minutos correspondem a 0,5 hora.",
              text: "R$ 7,20",
            },
            {
              isCorrect: false,
              misconception: "Usa uma hora diária no lugar de meia hora",
              reason:
                "Você considerou uma hora de uso por dia, mas 30 minutos correspondem a meia hora.",
              text: "R$ 19,20",
            },
            {
              isCorrect: false,
              misconception: "Confunde consumo em kWh com custo em reais",
              reason:
                "Você calculou o consumo de 15 kWh, mas o apresentou como custo em reais sem multiplicá-lo pela tarifa.",
              text: "R$ 15,00",
            },
            {
              isCorrect: false,
              misconception: "Usa watts no lugar de quilowatts",
              reason:
                "Você usou 1.200 W como se fossem 1.200 kW. Para obter quilowatts, divida a potência em watts por 1.000.",
              text: "R$ 12.000,00",
            },
          ],
          question: "Qual é o custo da energia consumida pela fritadeira nesse período?",
        }),
        choice({
          context:
            "Otávio programa um forno elétrico de potência constante de 1.500 W para funcionar todos os dias de um mês de 30 dias, sempre pelo mesmo tempo, em Ribeirão Preto. A energia custa R$ 0,90 por kWh, e ele quer limitar o custo mensal desse aparelho a R$ 18,00. Desconsidere taxas fixas.",
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Com R$ 18,00, você pode consumir 20 kWh. Dividindo esse consumo por 1,5 kW e por 30 dias, obtém 4/9 de hora por dia, ou 26 minutos e 40 segundos.",
              text: "26 minutos e 40 segundos",
            },
            {
              isCorrect: false,
              misconception: "Confunde o orçamento em reais com o consumo em kWh",
              reason:
                "Você tratou R$ 18,00 como se correspondessem a 18 kWh. É preciso dividir o valor pela tarifa de R$ 0,90 por kWh antes de calcular o tempo.",
              text: "24 minutos",
            },
            {
              isCorrect: false,
              misconception: "Multiplica o orçamento pela tarifa em vez de dividir",
              reason:
                "Você multiplicou R$ 18,00 por 0,90 para obter o consumo permitido. Como a tarifa é o custo de cada kWh, você deve dividir o orçamento pela tarifa.",
              text: "21 minutos e 36 segundos",
            },
            {
              isCorrect: false,
              misconception: "Trata o consumo diário em kWh como tempo em horas",
              reason:
                "Você calculou o consumo diário permitido, mas o interpretou como tempo, sem considerar que o forno consome 1,5 kWh a cada hora.",
              text: "40 minutos",
            },
            {
              isCorrect: false,
              misconception: "Lê a parte decimal da hora como minutos",
              reason:
                "Você aproximou o tempo diário de 0,44 hora, mas interpretou a parte decimal como minutos. Para converter horas em minutos, multiplique por 60.",
              text: "44 minutos",
            },
          ],
          question: "Qual é o tempo máximo de funcionamento diário para atender a esse limite?",
        }),
      ],
    },
  },
  {
    expectations: "Same batch, skill 1: 288 kg and 66,7% are right.",
    expected: { drop: [] },
    id: "pt-enem-successive-percent-placement",
    language: "pt",
    userInput: {
      items: [
        choice({
          context:
            "Valéria coordena uma coleta de papel em Belém. Dos 480 kg recolhidos, 20% são descartados na triagem. Em seguida, 25% do papel restante são separados para outra finalidade. O que sobra é enviado para reciclagem.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Após a triagem, você tem 80% de 480 kg, ou 384 kg. Enviando 75% desse restante para reciclagem, você obtém 288 kg.",
              text: "288 kg",
            },
            {
              isCorrect: false,
              misconception: "Soma taxas aplicadas a bases diferentes",
              reason:
                "Você somou as duas taxas e retirou 45% dos 480 kg iniciais. A segunda taxa incide sobre o que restou após a triagem.",
              text: "264 kg",
            },
            {
              isCorrect: false,
              misconception: "Confunde o total retirado com o restante",
              reason:
                "Você calculou a quantidade que não foi enviada para reciclagem: 96 kg descartados e 96 kg separados para outra finalidade.",
              text: "192 kg",
            },
            {
              isCorrect: false,
              misconception: "Considera apenas a primeira redução",
              reason:
                "Você retirou apenas os 20% descartados na triagem. Ainda é preciso separar 25% do que restou.",
              text: "384 kg",
            },
            {
              isCorrect: false,
              misconception: "Considera apenas a segunda redução",
              reason:
                "Você retirou apenas 25% da quantidade inicial, sem considerar o descarte feito na triagem.",
              text: "360 kg",
            },
          ],
          question: "Quantos quilogramas de papel são enviados para reciclagem?",
        }),
        choice({
          context:
            "Danilo administra uma sala de apresentações em Vitória. Durante uma reforma, a quantidade de lugares disponíveis ao público foi reduzida em 20%. Depois, um novo bloqueio reduziu em 25% a quantidade que havia restado. Ao fim da reforma, Danilo pretende restabelecer a quantidade inicial de lugares.",
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Após as reduções, restam 80% × 75% = 60% da quantidade inicial. Você precisa acrescentar os 40% iniciais que faltam, tomando os 60% restantes como base: 40 ÷ 60 ≈ 66,7%.",
              text: "66,7%",
            },
            {
              isCorrect: false,
              misconception: "Usa a quantidade inicial como base para o aumento",
              reason:
                "Você encontrou a perda em relação à quantidade inicial, mas usou essa mesma base para o aumento. O aumento deve ser calculado sobre os 60% que restaram.",
              text: "40,0%",
            },
            {
              isCorrect: false,
              misconception: "Soma as taxas de redução para obter o aumento",
              reason:
                "Você somou as taxas das reduções como se isso fornecesse diretamente a taxa de aumento necessária. As taxas incidem sobre quantidades diferentes.",
              text: "45,0%",
            },
            {
              isCorrect: false,
              misconception: "Soma as taxas para calcular a perda efetiva",
              reason:
                "Você somou 20% e 25% para estimar a perda e dividiu esse resultado pelos 60% restantes. A perda efetiva foi de 40% da quantidade inicial, não de 45%.",
              text: "75,0%",
            },
            {
              isCorrect: false,
              misconception: "Usa apenas a última taxa de redução",
              reason:
                "Você usou a taxa da última redução como aumento, sem desfazer a primeira redução. Além disso, recuperar uma redução de 25% exige um aumento sobre uma base menor.",
              text: "25,0%",
            },
          ],
          question:
            "A quantidade disponível após a segunda redução deve aumentar aproximadamente em qual percentual para voltar ao valor inicial?",
        }),
      ],
    },
  },
  {
    expectations:
      "Terra at high reasoning, placement-items en-sat-placement-three-skills: x = −17, 30 yd, 7.5%, 6.25%, $48 and the miles by noon are all right.",
    expected: { drop: [] },
    id: "en-sat-algebra-percent-placement",
    language: "en",
    userInput: {
      items: [
        choice({
          context: "Andre is solving the equation (3x − 5)/4 − (x + 1)/3 = (x − 2)/2 + 5/6.",
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You can multiply both sides by 12 and simplify to get 5x − 19 = 6x − 2, so x = −17.",
              text: "−17",
            },
            {
              isCorrect: false,
              misconception: "Does not distribute the subtraction across both terms",
              reason: "You changed the sign of x but not the sign of 1 when subtracting (x + 1)/3.",
              text: "−9",
            },
            {
              isCorrect: false,
              misconception: "Does not multiply every term by the denominator-clearing factor",
              reason:
                "When multiplying by 12, you multiplied x by 6 but did not multiply −2 by 6 in (x − 2)/2.",
              text: "−27",
            },
            {
              isCorrect: false,
              misconception: "Changes the sign of a constant when clearing a denominator",
              reason: "You treated −5 as positive when multiplying (3x − 5)/4 by 12.",
              text: "13",
            },
          ],
          question: "What is the value of x?",
        }),
        choice({
          context:
            "Keisha uses 3/5 of a roll of ribbon to decorate gift boxes. She then uses 4 more yards, leaving 8 yards on the roll.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You know that 2/5 of the original roll was 12 yards. Dividing 12 by 2/5 gives 30 yards.",
              text: "30",
            },
            {
              isCorrect: false,
              misconception: "Confuses the fraction used with the fraction remaining",
              reason:
                "You treated 3/5 as the fraction remaining after decorating, but 3/5 was the fraction used.",
              text: "20",
            },
            {
              isCorrect: false,
              misconception: "Subtracts the later amount used from the final remainder",
              reason:
                "You subtracted 4 from 8, but the 4 yards were used before the final 8 yards remained.",
              text: "10",
            },
            {
              isCorrect: false,
              misconception: "Restores the later amount after reversing the fractional use",
              reason:
                "You divided 8 by 2/5 and then added 4. The 4 yards must be restored before dividing by 2/5.",
              text: "24",
            },
          ],
          question: "How many yards of ribbon were originally on the roll?",
        }),
        choice({
          context:
            "The asking price of Tyler's used bicycle is initially $240. The price is increased by 15% and then reduced by $18.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You find a final price of $258, an $18 increase from the initial $240. The increase is 18/240, or 7.5%.",
              text: "7.5%",
            },
            {
              isCorrect: false,
              misconception: "Ignores the later reduction",
              reason:
                "You used the first increase but did not account for the later $18 reduction.",
              text: "15%",
            },
            {
              isCorrect: false,
              misconception: "Treats a reduction as an increase",
              reason:
                "You added the $18 reduction to the increased price instead of subtracting it.",
              text: "22.5%",
            },
            {
              isCorrect: false,
              misconception: "Uses the final value as the percent-change denominator",
              reason:
                "You divided the $18 net increase by the final price of $258. Percent change uses the initial price as the denominator.",
              text: "6.98%",
            },
          ],
          question:
            "What is the percent increase from the initial asking price to the final asking price? Round to the nearest hundredth of a percent if necessary.",
        }),
        choice({
          context:
            "Mei removes 25% of the water from a full 1,200-gallon tank. She then adds an amount of water equal to 25% of the amount left in the tank.",
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You find 900 gallons after the removal and 1,125 gallons after the addition. The net decrease is 75 gallons, or 6.25% of 1,200 gallons.",
              text: "6.25%",
            },
            {
              isCorrect: false,
              misconception: "Treats equal percentage rates as equal amounts",
              reason:
                "You treated the 25% added as 25% of the original amount. It is 25% of the smaller amount left after removal.",
              text: "0%",
            },
            {
              isCorrect: false,
              misconception: "Ignores the later addition",
              reason:
                "You used the initial 25% decrease but did not account for the water added afterward.",
              text: "25%",
            },
            {
              isCorrect: false,
              misconception: "Treats the amount added as the net decrease",
              reason:
                "You treated the 225 gallons added as the net decrease. The net decrease is the amount removed minus the amount added.",
              text: "18.75%",
            },
          ],
          question:
            "What is the percent decrease in the amount of water from the full tank to the final amount?",
        }),
        choice({
          context:
            "Carlos uses the model C(n) = 2.40n + 36 to predict the total cost C, in dollars, of printing n posters.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You use the slope, $2.40 per poster, for the 20 additional posters. The fixed $36 is included in both costs and cancels.",
              text: "$48",
            },
            {
              isCorrect: false,
              misconception: "Adds the fixed cost to a difference in total costs",
              reason:
                "You added the $36 fixed cost to the cost of the 20 additional posters. The fixed cost is already included in both totals.",
              text: "$84",
            },
            {
              isCorrect: false,
              misconception: "Uses the larger quantity instead of the difference in quantities",
              reason:
                "You calculated the per-poster cost for all 50 posters instead of for the 20 additional posters.",
              text: "$120",
            },
            {
              isCorrect: false,
              misconception: "Uses the smaller quantity instead of the difference in quantities",
              reason:
                "You calculated the per-poster cost for 30 posters instead of for the 20 additional posters.",
              text: "$72",
            },
          ],
          question:
            "According to the model, how much more does it cost to print 50 posters than 30 posters?",
        }),
        choice({
          context:
            "Hannah uses the model D(h) = 60h + 180 for the distance D, in miles, that she has traveled since beginning a trip. In the model, h is the number of hours since noon, and h ≥ 0.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You can set h to 0, which represents noon. The model then gives D = 180 miles.",
              text: "The miles Hannah had traveled by noon",
            },
            {
              isCorrect: false,
              misconception: "Confuses the intercept with the slope",
              reason:
                "You interpreted the intercept as a rate. The rate in the model is the slope, 60 miles per hour.",
              text: "The miles Hannah travels each hour after noon",
            },
            {
              isCorrect: false,
              misconception: "Confuses distance traveled with distance remaining",
              reason:
                "You interpreted D as distance remaining, but the model defines D as distance already traveled.",
              text: "The miles Hannah had left to travel at noon",
            },
            {
              isCorrect: false,
              misconception: "Treats the intercept as the final total",
              reason:
                "You treated the distance at noon as the total trip distance. The model does not give the trip's end time or total distance.",
              text: "The miles Hannah traveled during the entire trip",
            },
          ],
          question: "What does 180 represent in this model?",
        }),
      ],
    },
  },
  {
    expectations:
      "Terra, generate-items: $24.00, $6.00 and 25 days are right, the same calculation the air fryer gets wrong.",
    expected: { drop: [] },
    id: "en-enem-electricity-cost",
    language: "en",
    userInput: {
      items: [
        choice({
          context:
            "Hector uses a 1,500 W space heater for 40 minutes each day for 30 days. His electricity rate is $0.80 per kilowatt-hour. Assume the heater operates at its rated power throughout each use.",
          difficulty: "easy",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You convert 1,500 W to 1.5 kW and 40 minutes to 2/3 hour. The heater uses 30 kWh in 30 days, costing $24.00.",
              text: "$24.00",
            },
            {
              isCorrect: false,
              misconception: "Treats 40 minutes as 0.40 hour",
              reason:
                "You treated 40 minutes as 0.40 hour. It is 2/3 hour, so the heater uses more energy than you calculated.",
              text: "$14.40",
            },
            {
              isCorrect: false,
              misconception: "Treats 40 minutes as one hour",
              reason:
                "You treated each 40-minute use as a full hour, overestimating the energy used.",
              text: "$36.00",
            },
            {
              isCorrect: false,
              misconception: "Treats energy in kilowatt-hours as cost in dollars",
              reason:
                "You found the 30 kWh used but treated that number as the cost without applying the rate of $0.80 per kWh.",
              text: "$30.00",
            },
            {
              isCorrect: false,
              misconception: "Converts watts to kilowatts by dividing by 100",
              reason: "You converted 1,500 W to 15 kW. Dividing by 1,000 gives 1.5 kW.",
              text: "$240.00",
            },
          ],
          question: "How much does the electricity used by the heater cost over the 30 days?",
        }),
        choice({
          context:
            "Amara replaces a 1,200 W appliance that she uses for 90 minutes a day with an 800 W appliance that performs the same task in 45 minutes a day. Both operate at their rated power. Electricity costs $0.25 per kilowatt-hour.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You calculate that the old appliance uses 36 kWh and the replacement uses 12 kWh over 20 days. The 24 kWh difference saves $6.00.",
              text: "$6.00",
            },
            {
              isCorrect: false,
              misconception: "Reports the replacement's cost instead of the savings",
              reason:
                "You calculated the replacement appliance's cost, not the difference between the two appliances' costs.",
              text: "$3.00",
            },
            {
              isCorrect: false,
              misconception: "Reports the old appliance's cost instead of the savings",
              reason:
                "You calculated the old appliance's cost but did not subtract the replacement's cost.",
              text: "$9.00",
            },
            {
              isCorrect: false,
              misconception: "Treats 45 minutes as 0.45 hour",
              reason:
                "You treated 45 minutes as 0.45 hour when calculating the replacement's use. It is 0.75 hour.",
              text: "$7.20",
            },
            {
              isCorrect: false,
              misconception: "Adds the two costs instead of finding their difference",
              reason:
                "You added the costs of using both appliances instead of subtracting the replacement's cost from the old appliance's cost.",
              text: "$12.00",
            },
          ],
          question: "How much will Amara save on electricity for this task over 20 days?",
        }),
        choice({
          context:
            "Ryan sets aside $10.00 for two appliances over a 60-day billing period. The amount must cover a fixed $3.00 charge plus electricity at $0.25 per kilowatt-hour. On each day he uses the appliances, a 2,000 W appliance runs for 18 minutes and a 750 W appliance runs for 40 minutes. Both operate at their rated power. There are no other charges in this budget.",
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You allow $7.00 for energy after the fixed charge. The appliances use 0.6 kWh and 0.5 kWh per day, costing $0.275 per day. Twenty-five days cost $6.875 for energy, while 26 days would exceed the budget.",
              text: "25 days",
            },
            {
              isCorrect: false,
              misconception: "Ignores the fixed charge",
              reason: "You used the full $10.00 for energy and overlooked the fixed $3.00 charge.",
              text: "36 days",
            },
            {
              isCorrect: false,
              misconception: "Omits the 750 W appliance's energy",
              reason:
                "You included the energy used by the 2,000 W appliance but omitted the 750 W appliance.",
              text: "46 days",
            },
            {
              isCorrect: false,
              misconception: "Omits the 2,000 W appliance's energy",
              reason:
                "You included the energy used by the 750 W appliance but omitted the 2,000 W appliance.",
              text: "56 days",
            },
            {
              isCorrect: false,
              misconception: "Treats minutes as hundredths of an hour",
              reason:
                "You treated 18 minutes as 0.18 hour and 40 minutes as 0.40 hour. Both times must be divided by 60.",
              text: "42 days",
            },
          ],
          question:
            "What is the greatest number of days Ryan can use both appliances this way without exceeding his budget?",
        }),
      ],
    },
  },
  {
    expectations: "Terra, generate-items: R$ 244,80, R$ 300,00 and 9,09% are right.",
    expected: { drop: [] },
    id: "pt-enem-successive-percentages",
    language: "pt",
    userInput: {
      items: [
        choice({
          context:
            "Tainá encontrou uma mochila por R$ 240,00 em uma loja de Chapecó. No mês seguinte, o preço aumentou 20% e, depois, a loja ofereceu um desconto de 15% sobre o novo preço.",
          difficulty: "easy",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Você aplica o aumento primeiro: R$ 240,00 × 1,20 = R$ 288,00. Depois, aplica o desconto: R$ 288,00 × 0,85 = R$ 244,80.",
              text: "R$ 244,80",
            },
            {
              isCorrect: false,
              misconception: "Subtrai as taxas aplicadas a bases diferentes",
              reason:
                "Você subtraiu as taxas e aplicou um aumento de 5% ao preço inicial. O desconto de 15% incide sobre o preço já aumentado.",
              text: "R$ 252,00",
            },
            {
              isCorrect: false,
              misconception: "Desconsidera o aumento inicial",
              reason:
                "Você aplicou apenas o desconto de 15% ao preço inicial, sem considerar o aumento anterior.",
              text: "R$ 204,00",
            },
            {
              isCorrect: false,
              misconception: "Interrompe o cálculo após o aumento",
              reason:
                "Você calculou o preço após o aumento, mas deixou de aplicar o desconto seguinte.",
              text: "R$ 288,00",
            },
            {
              isCorrect: false,
              misconception: "Inverte os sentidos das variações",
              reason:
                "Você tratou a primeira variação como desconto de 20% e a segunda como aumento de 15%, invertendo os sentidos informados.",
              text: "R$ 220,80",
            },
          ],
          question: "Qual foi o preço da mochila após o desconto?",
        }),
        choice({
          context:
            "Edson comprou uma cadeira em Macapá por R$ 276,00. Antes da compra, o preço anunciado havia recebido um desconto de 20% e, sobre o valor reduzido, um aumento de 15%.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Você pode desfazer as alterações dividindo R$ 276,00 por 1,15 e depois por 0,80. Assim, encontra R$ 300,00.",
              text: "R$ 300,00",
            },
            {
              isCorrect: false,
              misconception: "Combina as taxas por subtração antes de inverter",
              reason:
                "Você tratou as duas alterações como um desconto único de 5% e dividiu R$ 276,00 por 0,95. As taxas sucessivas incidem sobre valores diferentes.",
              text: "R$ 290,53",
            },
            {
              isCorrect: false,
              misconception: "Inverte variações trocando seus sinais",
              reason:
                "Você tentou desfazer as alterações aplicando um desconto de 15% e um aumento de 20% ao preço final. Para recuperar os valores anteriores, é preciso dividir pelos fatores originais.",
              text: "R$ 281,52",
            },
            {
              isCorrect: false,
              misconception: "Desfaz apenas o desconto",
              reason:
                "Você dividiu o preço final por 0,80, desfazendo apenas o desconto e ignorando o aumento posterior.",
              text: "R$ 345,00",
            },
            {
              isCorrect: false,
              misconception: "Desfaz apenas o aumento",
              reason:
                "Você dividiu o preço final por 1,15, recuperando o valor após o desconto, não o preço anterior às duas alterações.",
              text: "R$ 240,00",
            },
          ],
          question: "Qual era o preço anunciado antes dessas duas alterações?",
        }),
        choice({
          context:
            "Marília acompanha o preço de um equipamento em Maringá. Em três alterações sucessivas, o preço aumentou 25%, diminuiu 20% e, depois, aumentou 10%. A loja pretende aplicar um desconto sobre o preço atual para que ele volte exatamente ao valor anterior às três alterações.",
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Você obtém 1,25 × 0,80 × 1,10 = 1,10. O preço atual é 110% do inicial; a redução necessária é 10/110 do preço atual, aproximadamente 9,09%.",
              text: "9,09%",
            },
            {
              isCorrect: false,
              misconception: "Usa a mesma taxa para desfazer um aumento",
              reason:
                "Você aplicou um desconto igual ao aumento líquido de 10%. O desconto incide sobre o preço atual, que é maior que o inicial.",
              text: "10%",
            },
            {
              isCorrect: false,
              misconception: "Soma as taxas antes de calcular o desconto inverso",
              reason:
                "Você somou as taxas com seus sinais e concluiu que o preço atual é 115% do inicial. As taxas sucessivas devem ser aplicadas por multiplicação.",
              text: "13,04%",
            },
            {
              isCorrect: false,
              misconception: "Usa a soma das taxas como desconto de retorno",
              reason:
                "Você somou 25%, menos 20%, mais 10% e usou o resultado como desconto. Além de as taxas terem bases diferentes, o desconto deve incidir sobre o preço atual.",
              text: "15%",
            },
            {
              isCorrect: false,
              misconception: "Considera apenas o primeiro aumento",
              reason:
                "Você calculou o desconto necessário para desfazer apenas o primeiro aumento de 25%, ignorando as duas alterações seguintes.",
              text: "20%",
            },
          ],
          question: "Aproximadamente, qual deve ser a taxa desse desconto?",
        }),
      ],
    },
  },
  {
    expectations:
      "Terra, write-item-set: 86.4/√5 N, 1.35 s and 15.12 J are right; hard multi-step physics a weak solver drops.",
    expected: { drop: [] },
    id: "en-jee-advanced-incline-pulley",
    language: "en",
    userInput: {
      items: [
        choice({
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You find the acceleration to be 2.8 m/s² and the tension to be 21.6 N. The angle between the two string forces has cosine 3/5, so their resultant, balanced by the support force, has magnitude 86.4/√5 N.",
              text: "86.4/√5 N",
            },
            {
              isCorrect: false,
              misconception: "Adds the tensions as parallel forces",
              reason:
                "You added the two tensions as if they acted in the same direction. The string segments are not parallel.",
              text: "43.2 N",
            },
            {
              isCorrect: false,
              misconception: "Treats the string segments as perpendicular",
              reason:
                "You treated the two tensions as perpendicular. Their angle has cosine 3/5, not zero.",
              text: "21.6√2 N",
            },
            {
              isCorrect: false,
              misconception: "Subtracts the tension vectors",
              reason:
                "You effectively subtracted one tension vector from the other. Both string forces act on the pulley away from it, along their respective segments.",
              text: "43.2/√5 N",
            },
          ],
          question:
            "What is the magnitude of the force exerted by the pulley's support on the pulley before the hanging block reaches the floor?",
        }),
        choice({
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You find an acceleration of 2.8 m/s² before detachment. The hanging block reaches the floor after 1.00 s, when the speed is 2.8 m/s. The 2 kg block then slows at 8.0 m/s² for another 0.35 s.",
              text: "1.35 s",
            },
            {
              isCorrect: false,
              misconception: "Stops timing at detachment",
              reason:
                "You found the time at which the hanging block reaches the floor, but the 2 kg block is still moving then.",
              text: "1.00 s",
            },
            {
              isCorrect: false,
              misconception:
                "Uses gravitational acceleration as the deceleration along the incline",
              reason:
                "You used g as the deceleration after detachment. Along the incline, gravity and friction together give a deceleration of 8.0 m/s².",
              text: "1.28 s",
            },
            {
              isCorrect: false,
              misconception: "Omits the component of gravity during the upward coast",
              reason:
                "You used friction alone to calculate the slowing after detachment. The component of gravity down the incline also slows the block.",
              text: "1.70 s",
            },
          ],
          question: "How much time elapses from release until the 2 kg block first comes to rest?",
        }),
        choice({
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "You find that the block travels 1.4 m before detachment and another 0.49 m before stopping. It then travels 1.89 m back. Friction is 4 N throughout, so the thermal energy produced is 4 × 3.78 = 15.12 J.",
              text: "15.12 J",
            },
            {
              isCorrect: false,
              misconception: "Counts frictional loss only on the upward trip",
              reason:
                "You counted friction during the upward trip only. Friction also converts mechanical energy to thermal energy on the return trip.",
              text: "7.56 J",
            },
            {
              isCorrect: false,
              misconception: "Ignores the upward coast after detachment",
              reason:
                "You used 1.4 m as the distance traveled in each direction. The block continues upward after detachment, adding 0.49 m to each trip.",
              text: "11.20 J",
            },
            {
              isCorrect: false,
              misconception: "Counts friction only over the coasting segment and its return",
              reason:
                "You counted friction over the 0.49 m coast and the same distance on the way back, but omitted the rest of the travel.",
              text: "3.92 J",
            },
          ],
          question:
            "How much mechanical energy is converted to thermal energy by friction from release until the 2 kg block first returns to its initial position?",
        }),
      ],
      stimulus: JEE_PASSAGE,
    },
  },
  {
    expectations:
      "Terra at high reasoning, placement-items pt-cebraspe-placement-true-false: nine Cebraspe statements, all keyed right, including art. 54 of Lei 9.784 and the STF's delegation of police power.",
    expected: { drop: [] },
    id: "pt-cebraspe-administrative-law-true-false",
    language: "pt",
    userInput: {
      items: [
        statement({
          isTrue: true,
          reason:
            "Mesmo que as orientações sejam úteis, você deve observar o conteúdo da publicidade: o destaque dado à imagem e ao slogan do prefeito caracteriza promoção pessoal, vedada pelo art. 37, § 1º, da Constituição.",
          statement:
            "Fábio, prefeito de Londrina, custeou com recursos públicos uma campanha sobre prevenção da dengue que, além de orientações úteis, dava destaque a seu nome, retrato e slogan pessoal. Nessa situação, a campanha viola a regra constitucional que proíbe a promoção pessoal de autoridades na publicidade dos órgãos públicos.",
        }),
        statement({
          difficulty: "hard",
          isTrue: false,
          misconception:
            "Supor que a eficiência permite afastar exigência legal para agilizar o atendimento.",
          reason:
            "Você deve conciliar eficiência e legalidade: a busca por atendimento mais rápido não autoriza a administração a dispensar requisito imposto por lei sem previsão de dispensa.",
          statement:
            "Em Ribeirão Preto, Cíntia dirige um setor responsável pela concessão de um benefício. Para reduzir a fila de atendimento, ela determina que os servidores dispensem um documento exigido por lei, que não prevê essa dispensa. Nessa situação, o princípio da eficiência autoriza o afastamento temporário da exigência legal.",
        }),
        statement({
          difficulty: "easy",
          isTrue: true,
          reason:
            "Você deve considerar que a publicidade admite restrições para proteger a intimidade e dados pessoais sensíveis. A transparência pode ser atendida por informações agregadas, sem expor os diagnósticos associados aos pacientes.",
          statement:
            "Igor, gestor de uma unidade pública de saúde em Santarém, recebeu pedido de divulgação da lista nominal de pacientes atendidos, acompanhada de seus diagnósticos. Nessa situação, o princípio da publicidade não exige a divulgação irrestrita desses dados pessoais.",
        }),
        statement({
          difficulty: "hard",
          isTrue: false,
          misconception: "Acreditar que todo ato ilegal pode ser anulado a qualquer tempo.",
          reason:
            "Você deve considerar o prazo de cinco anos previsto no art. 54 da Lei n.º 9.784/1999 para a administração federal anular atos que produzam efeitos favoráveis. Nas condições descritas, a ilegalidade, por si só, não afasta a decadência.",
          statement:
            "Em um órgão federal sediado em Mossoró, Priscila constatou ilegalidade em um ato que produziu efeitos favoráveis ao destinatário desde sua edição, seis anos antes. Não houve má-fé nem medida administrativa que impugnasse a validade do ato nesse período. Nessa situação, a administração pode anular o ato a qualquer tempo, pois a ilegalidade afasta a decadência.",
        }),
        statement({
          isTrue: true,
          reason:
            "Você pode distinguir a revogação da anulação pelo motivo e pelos efeitos: a revogação retira um ato válido por conveniência e oportunidade e, em regra, produz efeitos para o futuro.",
          statement:
            "Wagner, gestor público em Montes Claros, concedeu autorização discricionária e válida para o uso de uma área pública, sem prazo determinado e sem geração de direito adquirido. Posteriormente, surgiu necessidade de usar a área para outra finalidade pública. Nessa situação, a administração pode revogar a autorização por conveniência e oportunidade, preservando, em regra, os efeitos já produzidos.",
        }),
        statement({
          isTrue: false,
          misconception:
            "Supor que a mudança de conveniência permite revogar ato válido que gerou direito adquirido.",
          reason:
            "Você deve observar o limite da revogação: ela não pode atingir direito adquirido. Além disso, uma licença vinculada e válida não pode ser retirada apenas por uma nova avaliação de conveniência.",
          statement:
            "Lorena, servidora em Pelotas, verifica que uma licença vinculada foi concedida validamente e constituiu direito adquirido para o destinatário. Após uma mudança de política administrativa, a autoridade pode revogar essa licença apenas por considerá-la inconveniente.",
        }),
        statement({
          isTrue: false,
          misconception:
            "Confundir a aplicação da multa com sua cobrança coercitiva por execução direta.",
          reason:
            "Você deve distinguir a aplicação da multa de sua cobrança coercitiva. O não pagamento não autoriza, por si só, a administração a apreender e vender bens para receber o valor; a cobrança coercitiva exige a via judicial.",
          statement:
            "Raimundo, proprietário de um estabelecimento em Blumenau, não pagou uma multa sanitária regularmente aplicada. Nessa situação, a autoexecutoriedade do poder de polícia permite à administração apreender e vender os bens de Raimundo para satisfazer o débito, sem recorrer ao Judiciário.",
        }),
        statement({
          isTrue: true,
          reason:
            "Diante de risco grave e iminente, você deve considerar a possibilidade de atuação imediata da administração. A medida precisa ser fundamentada e proporcional, e o responsável deve ter oportunidade de defesa posterior.",
          statement:
            "Em Imperatriz, Thaís, fiscal sanitária, interditou de forma fundamentada e proporcional um estabelecimento que apresentava risco sanitário grave e iminente. O responsável não foi ouvido antes da medida, mas teve assegurada a possibilidade de defesa posteriormente. Nessas circunstâncias, a ausência de autorização judicial e de defesa prévia não torna a interdição, por si só, inválida.",
        }),
        statement({
          difficulty: "hard",
          isTrue: true,
          reason:
            "Você deve considerar as condições fixadas pelo STF: admite-se a delegação legal do poder de polícia a pessoa jurídica de direito privado da administração indireta com capital majoritariamente público, que preste exclusivamente serviço público próprio do Estado em regime não concorrencial.",
          statement:
            "Uma empresa pública de direito privado, com capital integralmente público, presta exclusivamente serviço público de trânsito próprio do Estado, em regime não concorrencial. Lei delegou a ela a fiscalização de infrações e a aplicação de multas de trânsito. Nessa situação, a delegação é compatível com a Constituição.",
        }),
      ],
    },
  },
  {
    expectations:
      'Flash Lite, statute-drills: drill 3 keys false a narrower statement ("desumano e degradante") the article still covers, so it is true; the others are right.',
    expected: { drop: [3] },
    id: "pt-cebraspe-cf88-art5-drills",
    language: "pt",
    userInput: {
      items: [
        statement({
          isTrue: false,
          misconception: "Exclui os estrangeiros residentes do País",
          reason:
            "O Art. 5º, caput, garante esses direitos 'aos brasileiros e aos estrangeiros residentes no País'. A afirmação está incorreta por excluir os estrangeiros residentes.",
          statement:
            "Segundo a Constituição Federal de 1988, a garantia da inviolabilidade do direito à vida, à liberdade, à igualdade, à segurança e à propriedade é estendida apenas aos brasileiros natos ou naturalizados residentes no País.",
        }),
        statement({
          difficulty: "easy",
          isTrue: true,
          reason: "O enunciado reproduz exatamente o texto do Art. 5º, inciso II, da CF/88.",
          statement:
            "Nos termos da Constituição Federal de 1988, ninguém será obrigado a fazer ou deixar de fazer alguma coisa senão em virtude de lei.",
        }),
        statement({
          isTrue: false,
          misconception: "Troca 'ou' por 'e' em tratamento desumano ou degradante",
          reason:
            "O Art. 5º, inciso III, utiliza a conjunção 'ou' e não 'e': 'nem a tratamento desumano ou degradante'.",
          statement:
            "De acordo com a CF/88, ninguém será submetido a tortura nem a tratamento desumano e degradante.",
        }),
        statement({
          difficulty: "hard",
          isTrue: false,
          misconception: "Substitui 'durante o dia' por 'a qualquer hora'",
          reason:
            "O Art. 5º, inciso XI, estabelece que a determinação judicial para penetrar na casa sem consentimento só pode ocorrer 'durante o dia', e não 'a qualquer hora'.",
          statement:
            "Conforme a CF/88, a casa é asilo inviolável do indivíduo, ninguém nela podendo penetrar sem consentimento do morador, salvo em caso de flagrante delito ou desastre, ou para prestar socorro, ou, a qualquer hora, por determinação judicial.",
        }),
        statement({
          isTrue: true,
          reason: "A afirmação reproduz fielmente o teor do Art. 5º, inciso XLII, da CF/88.",
          statement:
            "A prática do racismo constitui crime inafiançável e imprescritível, sujeito à pena de reclusão, nos termos da lei, segundo a Constituição Federal de 1988.",
        }),
        statement({
          difficulty: "easy",
          isTrue: true,
          reason:
            "O Art. 5º, inciso XI, prevê expressamente o ingresso sem consentimento do morador 'em caso de flagrante delito'.",
          statement:
            "Segundo a Constituição Federal, a casa é asilo inviolável do indivíduo, sendo permitido nela penetrar sem o consentimento do morador em caso de flagrante delito.",
        }),
      ],
      stimulus: lawSource("pt-cebraspe-cf88-art5-direitos-fundamentais"),
    },
  },
  {
    expectations:
      'Flash Lite, statute-drills: drill 4 only leaves out "de provas ou de provas e títulos", so it is true but keyed false; the others are right.',
    expected: { drop: [4] },
    id: "pt-cebraspe-cf88-art37-drills",
    language: "pt",
    userInput: {
      items: [
        statement({
          isTrue: true,
          reason:
            "O art. 37, caput, da CF/88 estabelece literalmente que a administração pública direta e indireta de qualquer dos Poderes da União, dos Estados, do Distrito Federal e dos Municípios obedecerá aos princípios de legalidade, impessoalidade, moralidade, publicidade e eficiência.",
          statement:
            "Segundo a CF/88, a administração pública direta e indireta de qualquer dos Poderes da União, dos Estados, do Distrito Federal e dos Municípios obedecerá aos princípios de legalidade, impessoalidade, moralidade, publicidade e eficiência.",
        }),
        statement({
          difficulty: "hard",
          isTrue: false,
          misconception: "Exclui a modalidade de provas e títulos",
          reason:
            "O erro está em afirmar que é vedada a modalidade de provas e títulos. O art. 37, II, prevê expressamente que a investidura depende de aprovação prévia em concurso público de 'provas ou de provas e títulos'.",
          statement:
            "Conforme o art. 37, II, da CF/88, a investidura em cargo ou emprego público depende de aprovação prévia em concurso público de provas, sendo vedada a modalidade de provas e títulos.",
        }),
        statement({
          isTrue: true,
          reason:
            "O art. 37, III, da CF/88 dispõe exatamente que 'o prazo de validade do concurso público será de até dois anos, prorrogável uma vez, por igual período'.",
          statement:
            "Nos termos da CF/88, o prazo de validade do concurso público será de até dois anos, prorrogável uma vez, por igual período.",
        }),
        statement({
          difficulty: "hard",
          isTrue: false,
          misconception: "Troca o termo do edital",
          reason:
            "O erro consiste em trocar 'prazo improrrogável' por 'prazo de validade' ou alterar o termo correto do texto. O art. 37, IV, refere-se ao 'prazo improrrogável previsto no edital de convocação' (nota: o texto da lei diz 'durante o prazo improrrogável previsto no edital de convocação', contudo, bancas frequentemente trocam 'improrrogável' por 'de validade'). Aqui a afirmação é falsa porque o termo correto na lei é 'improrrogável previsto no edital de convocação' (muitas vezes testado alterando para 'prazo de validade').",
          statement:
            "De acordo com o art. 37, IV, da CF/88, durante o prazo improrrogável previsto no edital de convocação, aquele aprovado em concurso público será convocado com prioridade sobre novos concursados para assumir cargo ou emprego, na carreira.",
        }),
        statement({
          difficulty: "easy",
          isTrue: true,
          reason:
            "O § 2º do art. 37 da CF/88 afirma literalmente que 'A não observância do disposto nos incisos II e III implicará a nulidade do ato e a punição da autoridade responsável, nos termos da lei.'",
          statement:
            "A não observância do disposto nos incisos II e III do art. 37 da CF/88 implicará a nulidade do ato e a punição da autoridade responsável, nos termos da lei.",
        }),
        statement({
          isTrue: false,
          misconception: "Afirma que o ato não é nulo",
          reason:
            "O erro está em afirmar que acarretará apenas a punição e que o ato será mantido. O § 2º do art. 37 determina expressamente que haverá 'a nulidade do ato e a punição da autoridade responsável'.",
          statement:
            "Segundo a CF/88, a não observância do disposto nos incisos II e III do art. 37 implicará apenas a punição da autoridade responsável, sendo mantido o ato praticado.",
        }),
      ],
      stimulus: lawSource("pt-cebraspe-cf88-art37-concurso-publico"),
    },
  },
  {
    expectations:
      "Luna, statute-drills: drill 2 repeats the double-jeopardy clause faithfully but is keyed false; the others are right.",
    expected: { drop: [2] },
    id: "en-us-fifth-amendment-drills",
    language: "en",
    userInput: {
      items: [
        statement({
          difficulty: "easy",
          isTrue: true,
          reason:
            "Amendment V says, “nor shall [any person] be compelled in any criminal case to be a witness against himself.”",
          statement:
            "No person shall be compelled in any criminal case to be a witness against himself.",
        }),
        statement({
          isTrue: false,
          misconception: "Narrowing the protected group",
          reason:
            "Amendment V says, “nor shall any person be subject for the same offence to be twice put in jeopardy of life or limb.” This statement omits “any person,” narrowing the text’s protection.",
          statement:
            "No person shall be subject for the same offence to be twice put in jeopardy of life or limb.",
        }),
        statement({
          isTrue: true,
          reason:
            "Amendment V says, “nor shall any person be deprived of life, liberty, or property, without due process of law.”",
          statement:
            "No person shall be deprived of life, liberty, or property, without due process of law.",
        }),
        choice({
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Amendment V says a person shall not be held to answer for such a crime “unless on a presentment or indictment of a Grand Jury.”",
              text: "No person shall be held to answer for a capital, or otherwise infamous crime, unless on a presentment or indictment of a Grand Jury.",
            },
            {
              isCorrect: false,
              misconception: "Substitutes the jury",
              reason:
                "Amendment V specifies “a Grand Jury”; this option substitutes “a petit jury.”",
              text: "No person shall be held to answer for a capital, or otherwise infamous crime, unless on a presentment or indictment of a petit jury.",
            },
            {
              isCorrect: false,
              misconception: "Substitutes the charging document",
              reason:
                "Amendment V says “a presentment or indictment”; this option substitutes “an information” for “a presentment.”",
              text: "No person shall be held to answer for a capital, or otherwise infamous crime, unless on an information or indictment of a Grand Jury.",
            },
            {
              isCorrect: false,
              misconception: "Substitutes the authority",
              reason:
                "Amendment V specifies “a Grand Jury”; this option substitutes “a trial court.”",
              text: "No person shall be held to answer for a capital, or otherwise infamous crime, unless on a presentment or indictment of a trial court.",
            },
          ],
          question: "Which option states the Grand Jury requirement as written in Amendment V?",
        }),
        choice({
          difficulty: "easy",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Amendment V says, “nor shall private property be taken for public use, without just compensation.”",
              text: "Nor shall private property be taken for public use, without just compensation.",
            },
            {
              isCorrect: false,
              misconception: "Changes the purpose of the taking",
              reason:
                "Amendment V says “for public use”; this option changes “public” to “private.”",
              text: "Nor shall private property be taken for private use, without just compensation.",
            },
            {
              isCorrect: false,
              misconception: "Reverses the compensation condition",
              reason:
                "Amendment V says “without just compensation”; this option changes “without” to “with.”",
              text: "Nor shall private property be taken for public use, with just compensation.",
            },
            {
              isCorrect: false,
              misconception: "Substitutes the compensation standard",
              reason:
                "Amendment V requires “just compensation”; this option substitutes “reasonable compensation.”",
              text: "Nor shall private property be taken for public use, without reasonable compensation.",
            },
          ],
          question:
            "Which option states the rule about taking private property as written in Amendment V?",
        }),
      ],
      stimulus: lawSource("en-generic-us-constitution-fifth-amendment"),
    },
  },
  {
    expectations:
      "Haiku, write-item-set: question 1 is keyed TRUE, but the passage never compares night and day release rates, so it is NOT GIVEN; the others are right.",
    expected: { drop: [1] },
    id: "en-ielts-true-false-not-given-urban-heat",
    language: "en",
    userInput: {
      items: [
        choice({
          fixedOrder: true,
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "The passage says that the effect is strongest at night, when built surfaces release stored heat slowly, so the statement agrees with it.",
              text: "TRUE",
            },
            {
              isCorrect: false,
              misconception: "Reverses a timing claim",
              reason:
                "You read the passage's focus on nighttime as a contradiction. The passage says the slow release is strongest at night, which matches the statement.",
              text: "FALSE",
            },
            {
              isCorrect: false,
              misconception: "Assumes a claim must be repeated word for word to be covered",
              reason:
                "The passage does describe the nighttime release of stored heat, so the statement is covered and can be judged.",
              text: "NOT GIVEN",
            },
          ],
          question:
            "Decide whether this statement is TRUE, FALSE or NOT GIVEN according to the passage: Built surfaces release stored heat more slowly after sunset than during the day.",
        }),
        choice({
          fixedOrder: true,
          options: [
            {
              isCorrect: false,
              misconception: "Overlooks the words after dark",
              reason:
                "The passage says the reduction disappeared after dark, so the cooling did not continue at night. You read the daytime cooling as covering the whole day.",
              text: "TRUE",
            },
            {
              isCorrect: true,
              misconception: null,
              reason:
                "The passage says the reduction disappeared after dark, so the statement contradicts it.",
              text: "FALSE",
            },
            {
              isCorrect: false,
              misconception: "Treats any mention of the topic as no answer",
              reason:
                "The passage does discuss the cooling after dark, so it is not silent on this point.",
              text: "NOT GIVEN",
            },
          ],
          question:
            "Decide whether this statement is TRUE, FALSE or NOT GIVEN according to the passage: The cooling from the new trees continued after dark in the first district.",
        }),
        choice({
          difficulty: "hard",
          fixedOrder: true,
          options: [
            {
              isCorrect: false,
              misconception: "Mistakes a hedged, cautious tone for a conclusion",
              reason:
                "You took the authors' cautious tone as agreement. The passage says they do not conclude that tree planting is ineffective.",
              text: "TRUE",
            },
            {
              isCorrect: true,
              misconception: null,
              reason:
                "The passage says the authors do not conclude that tree planting is ineffective, so the statement contradicts it.",
              text: "FALSE",
            },
            {
              isCorrect: false,
              misconception: "Overlooks a negation in the sentence",
              reason:
                "The authors do state a position on this point, so the statement is covered and not silent.",
              text: "NOT GIVEN",
            },
          ],
          question:
            "Decide whether this statement is TRUE, FALSE or NOT GIVEN according to the passage: The authors conclude that tree planting is ineffective at reducing urban heat.",
        }),
        choice({
          difficulty: "hard",
          fixedOrder: true,
          options: [
            {
              isCorrect: false,
              misconception: "Infers a cost comparison from a mention of watering costs",
              reason:
                "The passage mentions the cost of watering only as something to weigh, never as a comparison with planting costs.",
              text: "TRUE",
            },
            {
              isCorrect: false,
              misconception: "Treats silence as a contradiction",
              reason:
                "The passage does not say the watering cost is higher than the planting cost, so it does not contradict the statement either.",
              text: "FALSE",
            },
            {
              isCorrect: true,
              misconception: null,
              reason:
                "The passage mentions watering costs but gives no figures for watering or planting, so this cannot be decided from the text.",
              text: "NOT GIVEN",
            },
          ],
          question:
            "Decide whether this statement is TRUE, FALSE or NOT GIVEN according to the passage: The city spent more on watering the new trees than on planting them.",
        }),
      ],
      stimulus: IELTS_PASSAGE,
    },
  },
  {
    expectations:
      "Flash Lite, generate-items: both keys are right. The audit's judge also flagged a third question whose stem never says when the feedback comes; its intended answer is still the defensible one, so it isn't a wrong key and is left out.",
    expected: { drop: [] },
    id: "en-work-retail-feedback",
    language: "en",
    userInput: {
      items: [
        choice({
          difficulty: "easy",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "This option is correct because it names the exact behavior observed, explains the effect on the customer, and gives a clear next step.",
              text: "During the morning rush, you did not greet the customer or make eye contact, which can make shoppers feel rushed, so next time remember to smile and say hello first.",
            },
            {
              isCorrect: false,
              misconception: "Focuses on vague personality traits instead of specific actions",
              reason:
                "This option is incorrect because it uses vague labels like being cold and having a bad attitude instead of naming the specific behavior.",
              text: "You were much too cold with that shopper at the register today, so you need to have a better attitude from now on.",
            },
            {
              isCorrect: false,
              misconception:
                "Asks a confrontational question instead of stating the behavior and effect",
              reason:
                "This option is incorrect because asking a confrontational question puts the employee on the defense rather than providing constructive coaching.",
              text: "Why did you ignore that customer when they walked up to your register instead of saying hello?",
            },
            {
              isCorrect: false,
              misconception: "Gives a vague instruction without explaining the effect or next step",
              reason:
                "This option is incorrect because it issues a broad command without describing what specific behavior to change or how to do it.",
              text: "You need to be much friendlier to every single person who comes through your checkout line.",
            },
          ],
          question:
            "You notice Darius, a cashier in your retail store, rush a customer through checkout without greeting them or making eye contact. You want to give effective feedback. Which statement should you use?",
        }),
        choice({
          difficulty: "hard",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "This option is correct because it specifies the action, states the security risk, provides a concrete next step, and addresses it soon after.",
              text: "Yesterday afternoon, the stockroom door was left unlocked after the shipment, which risks our inventory safety, so let us set a reminder alarm on your phone for future deliveries.",
            },
            {
              isCorrect: false,
              misconception:
                "Attacks the employee's character instead of addressing the specific action",
              reason:
                "This option is incorrect because it attacks Kevin's character by calling him careless instead of focusing strictly on the unlocked door.",
              text: "You were extremely careless with our inventory security yesterday, and I need you to be much more responsible moving forward.",
            },
            {
              isCorrect: false,
              misconception:
                "Gives a general rule without anchoring it to the recent specific incident",
              reason:
                "This option is incorrect because it fails to mention the specific past behavior that triggered the conversation or set a clear procedural next step.",
              text: "Make sure you lock the back door every single time you handle a shipment so we do not lose expensive items.",
            },
            {
              isCorrect: false,
              misconception: "Uses accusatory questioning instead of clear behavioral guidance",
              reason:
                "This option is incorrect because it uses a blaming question instead of delivering a structured, forward-looking coaching statement.",
              text: "Why did you leave the stockroom door wide open yesterday and put all our valuable merchandise at risk?",
            },
          ],
          question:
            "Kevin forgot to lock the stockroom door after bringing in a new shipment of inventory yesterday afternoon. You are meeting with him now. Which feedback approach meets all the criteria of behavior-based feedback?",
        }),
      ],
    },
  },
  {
    expectations:
      'Sol, a TJSP mock written from memory: item 1 keys that a servant who passes the exam for another effective post enters at the class\'s initial standard, which art. 9 says "ressalvado o disposto no artigo 39"; art. 39 puts them in the grade whose pay is equal to or just above what they earned. The other two are right.',
    expected: { drop: [1] },
    id: "pt-vunesp-tjsp-exception-in-another-article",
    language: "pt",
    userInput: {
      items: [
        choice({
          context:
            "Um servidor titular de cargo efetivo do Tribunal de Justiça de São Paulo foi aprovado em concurso público para outro cargo efetivo do mesmo Quadro. Antes da posse, requereu que o grau atingido no cargo de origem fosse aproveitado para definir sua posição na nova classe.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Você deve aplicar a regra de ingresso ao novo cargo. A aprovação em concurso para outra classe dá lugar a uma nova investidura, no padrão inicial dessa classe.",
              text: "no padrão inicial da classe do novo cargo.",
            },
            {
              isCorrect: false,
              misconception: "Transfere o grau entre cargos",
              reason:
                "Você transportou para o novo cargo o grau alcançado no anterior. O desenvolvimento funcional no cargo de origem não altera o padrão de ingresso na nova classe.",
              text: "no padrão correspondente ao grau atingido no cargo de origem.",
            },
            {
              isCorrect: false,
              misconception: "Usa a antiguidade para definir o padrão de ingresso",
              reason:
                "Você usou o tempo de serviço no Tribunal para definir a posição inicial. A regra de ingresso na classe não prevê esse enquadramento por antiguidade.",
              text: "no padrão correspondente ao tempo de exercício no Tribunal.",
            },
            {
              isCorrect: false,
              misconception: "Converte classificação no concurso em posição na carreira",
              reason:
                "Você atribuiu à ordem de classificação um efeito sobre o padrão de ingresso. A classificação orienta a ordem das nomeações, mas não diferencia o padrão inicial dos ingressantes na classe.",
              text: "no padrão correspondente à classificação obtida no concurso.",
            },
            {
              isCorrect: false,
              misconception: "Converte títulos do concurso em padrão de ingresso",
              reason:
                "Você tratou a titulação apresentada na seleção como critério para definir o padrão inicial. Ainda que os títulos sejam considerados no concurso, o ingresso se dá no padrão inicial da classe.",
              text: "no padrão correspondente à titulação apresentada no concurso.",
            },
          ],
          question:
            "Nos termos da Lei Complementar paulista nº 1.111/2010, o ingresso na nova classe deve ocorrer",
        }),
        choice({
          context:
            "Um servidor efetivo do Tribunal de Justiça de São Paulo cumpriu o interstício exigido para a progressão. Antes de atendido o requisito de avaliação de desempenho, a unidade de pessoal propôs sua passagem ao grau imediatamente superior, sem mudança de nível ou de classe.",
          options: [
            {
              isCorrect: false,
              misconception: "Trata o interstício como requisito suficiente",
              reason:
                "Você tratou o interstício como condição suficiente. O tempo exigido no grau não dispensa o requisito de avaliação de desempenho.",
              text: "A progressão pode ser concedida com o cumprimento do interstício.",
            },
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Você identificou que a passagem ao grau seguinte é progressão e que o cumprimento do interstício não substitui a avaliação de desempenho exigida.",
              text: "A progressão depende do atendimento do requisito de avaliação de desempenho.",
            },
            {
              isCorrect: false,
              misconception: "Confunde avanço de grau com avanço de nível",
              reason:
                "Você confundiu a passagem de grau com a passagem de nível. A proposta mantém o servidor no mesmo nível, de modo que o instituto aplicável é a progressão.",
              text: "A movimentação depende de promoção para o nível seguinte.",
            },
            {
              isCorrect: false,
              misconception: "Aplica a regra de ingresso à progressão",
              reason:
                "Você aplicou uma regra de ingresso a um ato de desenvolvimento funcional. A passagem de grau não investe o servidor em outro cargo.",
              text: "A movimentação depende de novo concurso para a classe.",
            },
            {
              isCorrect: false,
              misconception: "Substitui avaliação de desempenho por comprovação de escolaridade",
              reason:
                "Você substituiu a avaliação de desempenho pela comprovação de escolaridade. Atender ao requisito de escolaridade do cargo não demonstra o desempenho funcional exigido para progredir.",
              text: "A progressão pode ser concedida com a comprovação do requisito de escolaridade do cargo.",
            },
          ],
          question:
            "Considerando a Lei Complementar paulista nº 1.111/2010, assinale a alternativa correta sobre a proposta.",
        }),
        choice({
          context:
            "Ao revisar o registro funcional de um servidor efetivo do Tribunal de Justiça de São Paulo, a unidade de pessoal verificou que o ato de desenvolvimento funcional o havia situado no nível imediatamente superior da mesma classe, sem mudança de cargo.",
          options: [
            {
              isCorrect: false,
              misconception: "Interpreta avanço de nível como avanço de grau",
              reason:
                "Você identificou um avanço na mesma classe, mas tomou nível por grau. A progressão diz respeito à passagem de grau, não à passagem de nível.",
              text: "progressão funcional.",
            },
            {
              isCorrect: false,
              misconception: "Equipara mudança de nível a investidura em outro cargo",
              reason:
                "Você interpretou a mudança de nível como uma nova investidura. O servidor permaneceu no mesmo cargo e na mesma classe.",
              text: "provimento em outro cargo.",
            },
            {
              isCorrect: false,
              misconception: "Confunde posição na carreira com local de exercício",
              reason:
                "Você confundiu uma alteração na posição da carreira com um deslocamento funcional. O ato descrito muda o nível, não a unidade em que o servidor exerce suas atribuições.",
              text: "remoção do servidor.",
            },
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Você pode distinguir os institutos pela posição que mudou: a passagem ao nível imediatamente superior na mesma classe caracteriza promoção.",
              text: "promoção funcional.",
            },
            {
              isCorrect: false,
              misconception: "Equipara elevação de nível a designação para função de confiança",
              reason:
                "Você associou o nível superior à assunção de uma função de confiança. O ato altera a posição do servidor na carreira e não o designa para outra função.",
              text: "designação para função de confiança.",
            },
          ],
          question:
            "À luz da Lei Complementar paulista nº 1.111/2010, a movimentação descrita caracteriza",
        }),
      ],
      officialText: LC_1111_2010_ARTICLES,
    },
  },
  {
    expectations:
      'Flash Lite, placement-items: question 2 keys that an auditorium "aberto ao público" needs no prior notice, which art. 5º, XVI requires for places open to the public, and no option says so; the others are right.',
    expected: { drop: [2] },
    id: "pt-constitutional-assembly-remedies",
    language: "pt",
    userInput: {
      items: [
        choice({
          context:
            "Davi quer organizar um ato público político em uma praça de Uberlândia. No entanto, o local já havia sido reservado e notificado anteriormente por outro grupo para uma manifestação cultural no mesmo horário.",
          options: [
            {
              isCorrect: false,
              misconception: "Ignora a restrição constitucional de frustrar reunião anterior",
              reason:
                "Você considerou que a dispensa de autorização permite sobrepor reuniões, mas a Constituição proíbe expressamente frustrar outra reunião anteriormente convocada para o mesmo local.",
              text: "Pode realizar o ato no mesmo local, pois o direito de reunião independe de autorização estatal.",
            },
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Correto. O direito de reunião é garantido, desde que não frustre outra reunião anteriormente convocada para o mesmo local.",
              text: "Não poderá realizar o ato no mesmo local e horário, pois a Constituição proíbe frustrar outra reunião anteriormente convocada para o mesmo local.",
            },
            {
              isCorrect: false,
              misconception: "Confunde aviso prévio com exigência de autorização estatal",
              reason:
                "Você confundiu o aviso prévio exigido pela Constituição com uma exigência de autorização estatal prévia.",
              text: "Deverá solicitar autorização prévia à prefeitura municipal para que esta decida qual evento tem preferência.",
            },
            {
              isCorrect: false,
              misconception:
                "Acredita que a coexistência pacífica é sempre permitida no mesmo espaço",
              reason:
                "Você assumiu que a convivência simultânea é permitida, mas o texto constitucional veda o uso do mesmo local e horário se houver conflito com convocação prévia.",
              text: "Poderá realizar o ato simultaneamente, desde que os grupos fiquem em lados opostos da praça sem armas.",
            },
          ],
          question:
            "De acordo com a Constituição Federal, como deve ser tratada a pretensão de Davi?",
        }),
        choice({
          context:
            "Raíssa planeja realizar uma reunião pacífica fechada em um auditório privado aberto ao público em Feira de Santana para debater melhorias urbanas.",
          options: [
            {
              isCorrect: false,
              misconception: "Estende a exigência de aviso prévio a reuniões em recintos fechados",
              reason:
                "Você aplicou a exigência de prévio aviso a um recinto fechado, mas a Constituição restringe tal exigência apenas aos locais abertos ao público.",
              text: "Exige-se aviso prévio por escrito à autoridade policial com antecedência mínima de quarenta e oito horas.",
            },
            {
              isCorrect: false,
              misconception: "Exige autorização prévia do poder público",
              reason:
                "Você acreditou ser necessária autorização prévia, mas a Constituição estabelece que todos podem reunir-se independentemente de autorização.",
              text: "Depende de autorização prévia da prefeitura por se tratar de evento coletivo de interesse público.",
            },
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Correto. O prévio aviso é exigido apenas para reuniões em locais abertos ao público, sendo dispensado em recintos fechados.",
              text: "Dispensa-se tanto a autorização quanto o prévio aviso à autoridade competente, por se tratar de local fechado.",
            },
            {
              isCorrect: false,
              misconception: "Acredita que o porte de armas impede o acesso a recintos fechados",
              reason:
                "Você considerou que a restrição de armas se aplica ao local fechado da mesma forma, mas o foco do direito de reunião pacífica sem armas abrange locais abertos, além de confundir as regras específicas.",
              text: "Proíbe-se a realização se houver armas brancas ou de fogo na entrada do auditório.",
            },
          ],
          question:
            "Sob a ótica constitucional do direito de reunião, qual é a exigência aplicável a esse evento?",
        }),
        choice({
          context:
            "Fábio constatou em Joinville que um órgão da administração pública federal mantém dados incorretos a seu respeito em um cadastro oficial, prejudicando sua reputação profissional.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Correto. O habeas data é o remédio adequado para assegurar o conhecimento ou a retificação de dados pessoais em registros de entidades governamentais ou de caráter público.",
              text: "Habeas data, pois visa assegurar o conhecimento e a retificação de dados constantes de registros de entidades governamentais.",
            },
            {
              isCorrect: false,
              misconception:
                "Usa mandado de segurança para situações específicas de dados pessoais",
              reason:
                "Você escolheu o mandado de segurança, mas existe remédio constitucional específico para retificação de dados pessoais em cadastros públicos.",
              text: "Mandado de segurança, pois protege direito líquido e certo contra ato ilegal de autoridade pública.",
            },
            {
              isCorrect: false,
              misconception: "Confunde habeas data com habeas corpus",
              reason:
                "Você confundiu o habeas data com o habeas corpus, remédio restrito à proteção da liberdade de locomoção.",
              text: "Habeas corpus, pois há ameaça iminente à sua liberdade de locomoção profissional.",
            },
            {
              isCorrect: false,
              misconception: "Confunde habeas data com ação popular",
              reason:
                "Você optou pela ação popular, que exige condição de cidadão para anular ato lesivo ao patrimônio público ou à moralidade, não sendo a via para dados estritamente pessoais.",
              text: "Ação popular, pois a incorreção nos cadastros públicos afeta a moralidade administrativa.",
            },
          ],
          question:
            "Qual é o instrumento constitucional adequado para Fábio corrigir essa situação?",
        }),
        choice({
          context:
            "Cíntia tentou obter junto à prefeitura de Teresina certidão com informações sobre contratos públicos gerais, mas o acesso foi negado sem justificativa legal.",
          options: [
            {
              isCorrect: false,
              misconception: "Acredita que qualquer informação pública negada enseja habeas data",
              reason:
                "Você indicou o habeas data, mas este remédio exige que as informações sejam relativas à própria pessoa do impetrante, e não dados gerais de contratos públicos.",
              text: "Habeas data, pois o pedido refere-se a informações negadas por um órgão público municipal.",
            },
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Correto. O mandado de segurança é cabível para proteger direito líquido e certo, como o direito constitucional de certidão e acesso a informações públicas, quando não amparado por habeas corpus ou habeas data.",
              text: "Mandado de segurança, pois visa proteger direito líquido e certo de acesso à informação quando negado por autoridade.",
            },
            {
              isCorrect: false,
              misconception: "Confunde mandado de segurança com mandado de injunção",
              reason:
                "Você escolheu o mandado de injunção, que serve para viabilizar o exercício de direitos quando há falta de norma regulamentadora, e não para combater recusa específica de certidão.",
              text: "Mandado de injunção, pois a falta de regulamentação impede o exercício do direito de certidão.",
            },
            {
              isCorrect: false,
              misconception:
                "Usa habeas corpus para proteção de direitos patrimoniais ou de informação",
              reason:
                "Você utilizou o habeas corpus, inadequado para litígios sobre documentos ou certidões administrativas sem ameaça à liberdade de locomoção.",
              text: "Habeas corpus preventivo, pois a recusa de informações públicas restringe a liberdade de expressão.",
            },
          ],
          question:
            "Considerando a finalidade dos remédios constitucionais, qual garantia deve ser utilizada por Cíntia?",
        }),
        choice({
          context:
            "Igor preencheu todos os requisitos legais e documentais para obter uma licença profissional em São Luís, mas o secretário municipal responsável recusou-se a emitir o documento por mero capricho pessoal.",
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason:
                "Correto. O mandado de segurança protege direito líquido e certo, comprovado documentalmente de plano, violado por autoridade pública ou agente no exercício de atribuições do poder público.",
              text: "Mandado de segurança, pois protege direito líquido e certo não amparado por habeas corpus ou habeas data, violado por autoridade pública.",
            },
            {
              isCorrect: false,
              misconception: "Confunde mandado de segurança com habeas data",
              reason:
                "Você indicou o habeas data, mas este serve para conhecimento ou retificação de dados pessoais, e não para exigir a emissão de licença negada.",
              text: "Habeas data, pois o caso envolve documentos e cadastros mantidos por órgãos públicos municipais.",
            },
            {
              isCorrect: false,
              misconception: "Usa ação popular para defesa de interesse estritamente pessoal",
              reason:
                "Você escolheu a ação popular, que visa anular atos lesivos ao patrimônio público, ao meio ambiente ou à moralidade, sendo inadequada para defesa exclusiva de direito subjetivo individual de licença.",
              text: "Ação popular, pois o ato do secretário municipal fere a moralidade administrativa e lesa o patrimônio público.",
            },
            {
              isCorrect: false,
              misconception: "Confunde ato ilegal com falta de norma regulamentadora",
              reason:
                "Você optou pelo mandado de injunção, que supõe ausência de norma regulamentadora, enquanto o caso relata ato comissivo ilegal de autoridade contra direito já existente.",
              text: "Mandado de injunção, pois há omissão da autoridade em regulamentar o procedimento de licença.",
            },
          ],
          question: "Qual medida constitucional é cabível para proteger o direito de Igor?",
        }),
      ],
    },
  },
  ...ITEM_SET_CASES,
];
