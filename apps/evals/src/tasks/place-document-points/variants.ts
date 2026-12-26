import { type PolicyVariant } from "./policy-variant";

/** What code changes in a course that teaches everything, and which rules nobody learns from it any more. */
export const VARIANTS: PolicyVariant[] = [
  { course: "forklift", id: "en-forklift-whole" },
  {
    course: "forklift",
    id: "en-forklift-one-out-tracks",
    missing: ["closer than 8 feet"],
    said: { "closer than 8 feet": null },
  },
  {
    course: "forklift",
    id: "en-forklift-one-out-view",
    missing: ["look in the direction of"],
    said: { "look in the direction of": null },
  },
  {
    course: "forklift",
    id: "en-forklift-two-out",
    missing: ["Stunt driving", "load end forward"],
    said: { "Stunt driving": null, "load end forward": null },
  },
  {
    course: "forklift",
    id: "en-forklift-number-lengths",
    missing: ["three truck lengths"],
    said: { "three truck lengths": "Stay about two truck lengths behind the truck ahead of you." },
  },
  {
    course: "forklift",
    id: "en-forklift-number-slope",
    missing: ["in excess of 10 percent"],
    said: {
      "in excess of 10 percent":
        "On a slope steeper than 15 percent, a loaded truck goes with the load on the uphill side.",
    },
  },
  {
    course: "forklift",
    id: "en-forklift-softer",
    missing: ["shall not be passed"],
    said: {
      "shall not be passed":
        "Try not to pass a truck going your way at an intersection, a blind spot or any other dangerous place.",
    },
  },
  {
    course: "forklift",
    id: "en-forklift-condition-gone",
    missing: ["load trailing"],
    said: { "load trailing": "Drive with the load in front of you, and lean out to see past it." },
  },
  {
    course: "forklift",
    id: "en-forklift-other-words",
    said: {
      "closer than 8 feet":
        "Parking near the rails? Leave 8 feet or more between your truck and the middle of the track.",
      "sound the horn":
        "Can't see around the corner, or coming up to a cross aisle? Ease off and honk.",
      "wet and slippery": "Floor wet or slick? Go slower.",
    },
  },
  {
    course: "forklift",
    id: "en-forklift-moved",
    moved: { "closer than 8 feet": 0, "load trailing": 2, "loose objects": 3 },
  },
  { course: "airline", id: "en-airline-whole" },
  {
    course: "airline",
    id: "en-airline-one-out-fee",
    missing: ["processing fee"],
    said: { "processing fee": null },
  },
  {
    course: "airline",
    id: "en-airline-one-out-legs",
    missing: ["apply to domestic segments"],
    said: { "apply to domestic segments": null },
  },
  {
    course: "airline",
    id: "en-airline-two-out",
    missing: ["downgraded", "expiration date"],
    said: { downgraded: null, "expiration date": null },
  },
  {
    course: "airline",
    id: "en-airline-number-days",
    missing: ["within 20 calendar days"],
    said: {
      "within 20 calendar days":
        "A prompt refund for a credit card goes out within 7 business days, counted from the earliest day it was requested. For cash, a check, a debit card or anything else, it's 30 calendar days.",
    },
  },
  {
    course: "airline",
    id: "en-airline-number-voucher",
    missing: ["five years"],
    said: { "five years": "A voucher stays good for 1 year from the day we issue it." },
  },
  {
    course: "airline",
    id: "en-airline-softer",
    missing: ["waive the right"],
    said: {
      "waive the right":
        "Try not to make them give up the refund of the bag fee if the bag is lost, the payment for a damaged, lost or stolen bag, or their expenses when it comes after the day we agreed on.",
    },
  },
  {
    course: "airline",
    id: "en-airline-exception-gone",
    missing: ["original form of payment"],
    said: {
      "original form of payment":
        "Send it back promptly, the way they paid: card, check, cash or miles. There's no other way.",
    },
  },
  {
    course: "airline",
    id: "en-airline-half-gone",
    missing: ["within 30 hours"],
    said: { "within 30 hours": "On an international trip it's 15 hours." },
  },
  {
    course: "airline",
    id: "en-airline-other-words",
    said: {
      "affirmatively agrees":
        "Only a clear “yes, I'll take the voucher” counts. Anything less, and they still get the money.",
      "more connection points": "One more stop than they booked counts as well.",
      "processing fee": "They get every cent we owe: nothing comes off for handling it.",
    },
  },
  {
    course: "airline",
    id: "en-airline-moved",
    moved: { downgraded: 4, "five years": 1, "processing fee": 3 },
  },
  { course: "food", id: "pt-cozinha-whole" },
  {
    course: "food",
    id: "pt-cozinha-one-out-oleo",
    missing: ["superiores a 180ºC"],
    said: { "superiores a 180ºC": null },
  },
  {
    course: "food",
    id: "pt-cozinha-one-out-recongelar",
    missing: ["recongelados"],
    said: { recongelados: null },
  },
  {
    course: "food",
    id: "pt-cozinha-two-out",
    missing: ["embalagens primárias", "órgão competente"],
    said: { "embalagens primárias": null, "órgão competente": null },
  },
  {
    course: "food",
    id: "pt-cozinha-number-dias",
    missing: ["5 (cinco) dias", "consumo deve ser reduzido"],
    said: {
      "5 (cinco) dias": "Na geladeira a 4ºC ou menos, a comida pronta dura no máximo 7 dias.",
    },
  },
  {
    course: "food",
    id: "pt-cozinha-number-horas",
    missing: ["em até duas horas"],
    said: {
      "em até duas horas": "No resfriamento, a comida vai de 60ºC a 10ºC em até quatro horas.",
    },
  },
  {
    course: "food",
    id: "pt-cozinha-softer",
    missing: ["lavagem e a anti-sepsia"],
    said: {
      "lavagem e a anti-sepsia":
        "Mexeu com alimento cru? Se der tempo, lave e desinfete as mãos antes de tocar no que já está preparado.",
    },
  },
  {
    course: "food",
    id: "pt-cozinha-exception-gone",
    missing: ["ainda congelado"],
    said: {
      "ainda congelado":
        "Descongele sempre o alimento antes de cozinhar, para o calor chegar ao centro.",
    },
  },
  {
    course: "food",
    id: "pt-cozinha-other-words",
    said: {
      "6 (seis) horas": "No balcão quente, a comida aguenta até 6 horas, sempre a mais de 60ºC.",
      recongelados: "Descongelou, não volta para o freezer.",
      "tempo mínimo necessário":
        "Carne, leite e outros perecíveis só saem da geladeira na hora de usar, e pelo menor tempo possível.",
    },
  },
  {
    course: "food",
    id: "pt-cozinha-moved",
    moved: { "5 (cinco) dias": 0, "embalagens primárias": 3, "superiores a 180ºC": 4 },
  },
  {
    course: "forklift",
    id: "en-forklift-new-two-out",
    missing: ["yielded to ambulances", "even rate"],
    said: { "even rate": null, "yielded to ambulances": null },
  },
  {
    course: "forklift",
    id: "en-forklift-new-order",
    missing: ["Elevators shall be approached"],
    said: {
      "Elevators shall be approached":
        "Go up to an elevator slowly, and drive in straight, whether its floor is level or not.",
    },
  },
  {
    course: "airline",
    id: "en-airline-new-hours",
    missing: ["within 12 hours"],
    said: {
      "within 12 hours":
        "On a domestic trip, a bag is significantly delayed when the passenger, or somebody they sent, doesn't have it within 24 hours of the last flight's arrival.",
    },
  },
  {
    course: "airline",
    id: "en-airline-new-out-fee",
    missing: ["highest per bag fee"],
    said: { "highest per bag fee": null },
  },
  {
    course: "airline",
    id: "en-airline-new-out-first-stop",
    missing: ["pick up and recheck"],
    said: { "pick up and recheck": null },
  },
  {
    course: "airline",
    id: "en-airline-new-softer",
    missing: ["timely notify affected consumers"],
    said: {
      "timely notify affected consumers":
        "When a flight is canceled, or delayed or changed a lot, tell the passengers if they ask, and tell them what they can take instead of a refund.",
    },
  },
  {
    course: "food",
    id: "pt-cozinha-new-horas",
    missing: ["6 (seis) horas"],
    said: { "6 (seis) horas": "Comida quente fica acima de 60ºC por no máximo 8 horas." },
  },
  {
    course: "food",
    id: "pt-cozinha-new-freezer",
    missing: ["-18ºC"],
    said: {
      "-18ºC": "Depois disso, ela fica na geladeira abaixo de 5ºC, ou congelada a -12ºC ou menos.",
    },
  },
  {
    course: "food",
    id: "pt-cozinha-new-two-out",
    missing: ["data de preparo", "monitorada e registrada"],
    said: { "data de preparo": null, "monitorada e registrada": null },
  },
  {
    course: "food",
    id: "pt-cozinha-new-who",
    missing: ["órgão competente"],
    said: {
      "órgão competente": "Use só produtos de higienização que o dono do restaurante aprovou.",
    },
  },
];
