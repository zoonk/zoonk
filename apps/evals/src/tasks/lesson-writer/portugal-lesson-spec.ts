import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

/** The plan the lesson-spec eval wrote for a course set in Portugal (5 Dec 2026). */
export const PORTUGAL_PAYSLIP_SPEC: LessonSpec = {
  canDo: "Ler um recibo de vencimento e explicar o valor recebido",
  description:
    "Como identificar o salário bruto, os descontos e os subsídios para perceber quanto recebes.",
  estimatedMinutes: 5,
  screens: [
    {
      activityTemplate: null,
      brief:
        "O contrato indica 1500 € por mês, mas chegam à conta apenas 1170 €. Para onde foram os outros 330 €?",
      kind: "hook",
      skills: [],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "O salário bruto é o valor antes de retirar os descontos: neste caso, os 1500 € são o ponto de partida, não o dinheiro que chega à conta.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Num emprego por conta de outrem com os descontos habituais, o bruto sobe de 1500 € para 1600 €, sem outras alterações: quanto aumenta o valor recebido? Opções: «100 €», «Menos de 100 €» e «Mais de 100 €»; certa: menos de 100 €; tentadora: 100 €.",
      kind: "guess",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "A contribuição do trabalhador para a Segurança Social é, em regra, 11% do salário sujeito a esse desconto: mais 100 € brutos retiram logo mais 11 €, mesmo antes do imposto.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "A retenção de IRS é dinheiro retirado do salário como adiantamento do imposto anual: no exemplo inicial, a empresa entrega 165 € ao Estado por tua conta.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "O salário líquido é o que resta depois de todos os descontos: no exemplo, 1500 € − 165 € de Segurança Social − 165 € de IRS = 1170 €.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Mostrar um recibo simplificado, com valores ilustrativos: bruto 1400 €, Segurança Social 154 € e retenção de IRS 96 €. Revelar os passos: localizar o bruto; somar descontos, 154 € + 96 € = 250 €; obter o líquido, 1400 € − 250 € = 1150 €.",
      kind: "workedExample",
      skills: [0],
      visual: null,
      visualKind: "table",
    },
    {
      activityTemplate: null,
      brief:
        "Num novo recibo ilustrativo, mostrar bruto 1600 €, Segurança Social 176 € e retenção de IRS 124 €; pedir o líquido. Resposta: 1300 €; incluir 1424 € como erro tentador de descontar apenas a Segurança Social.",
      kind: "check",
      skills: [0],
      visual: null,
      visualKind: "table",
    },
    {
      activityTemplate: null,
      brief:
        "O salário base é a parcela fixa pelo trabalho contratado, sem os extras: um recibo com base de 1200 € e um prémio de 100 € tem 1300 € brutos.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Os subsídios de férias e de Natal são pagamentos adicionais ao salário habitual: num ano completo, com base constante de 1200 € e sem outras parcelas, correspondem normalmente a mais dois pagamentos brutos de 1200 €.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Receber os subsídios em duodécimos é recebê-los em parcelas mensais, não ganhar mais por ano: com base de 1200 €, cada subsídio pode aparecer como 100 € por mês.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Mostrar base 1200 €, duodécimo de férias 100 € e duodécimo de Natal 100 €; julgar «Os 1400 € brutos não significam que a base tenha aumentado». Veredicto: certo; a resposta tentadora é rejeitar a frase por confundir o total mensal com a base.",
      kind: "check",
      skills: [0],
      visual: null,
      visualKind: "table",
    },
    {
      activityTemplate: null,
      brief:
        "O subsídio de alimentação é uma parcela para as refeições, normalmente ligada aos dias trabalhados, não parte do salário base: 20 dias a 5 € acrescentam 100 € ao recibo.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Uma retenção de IRS de 0 € não elimina os restantes descontos: com 1000 € brutos e 110 € de Segurança Social, sem outras parcelas, o líquido é 890 €.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Apresentar um recibo ilustrativo, tudo pago na conta: base 1500 €, duodécimos de férias 125 € e de Natal 125 €, alimentação 100 €, Segurança Social 192,50 € e IRS 120 €. Pedir o valor a receber e as parcelas que não são base: 1537,50 €; os dois duodécimos e a alimentação.",
      kind: "application",
      skills: [0],
      visual: null,
      visualKind: "table",
    },
  ],
  skills: [
    {
      description:
        "Identificar as parcelas do recibo e subtrair os descontos para perceber o valor líquido recebido.",
      example:
        "Um bruto de 1400 €, com 154 € de Segurança Social e 96 € de IRS, deixa 1150 € líquidos.",
      hard: true,
      name: "Ler um recibo de vencimento",
      topic: "Recibo de vencimento",
      useCase:
        "Conferir o pagamento mensal e distinguir o salário base dos subsídios e dos descontos.",
    },
  ],
  title: "O recibo de vencimento",
};
