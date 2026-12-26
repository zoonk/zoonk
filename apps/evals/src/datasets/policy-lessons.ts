/** One line of a lesson, with words that only the rules it teaches have on their pages. */
type CourseLine = { says: string; teaches: string[] };
type PolicyLesson = { lines: CourseLine[]; title: string };

/** Courses that teach every rule of the policies in `company-policies`, for code to take rules out of. */
export const FORKLIFT_LESSONS: PolicyLesson[] = [
  {
    lines: [
      {
        says: "Follow every traffic rule, and the plant's speed limit too.",
        teaches: ["All traffic regulations"],
      },
      {
        says: "Stay about three truck lengths behind the truck ahead of you.",
        teaches: ["three truck lengths"],
      },
      {
        says: "Keep your truck under control at all times.",
        teaches: ["under control at all times"],
      },
      {
        says: "Drive at a speed that always lets you stop safely.",
        teaches: ["brought to a stop"],
      },
      { says: "Slow down when the floor is wet or slippery.", teaches: ["wet and slippery"] },
      { says: "No stunts and no horseplay.", teaches: ["Stunt driving"] },
      { says: "Don't drive over loose objects on the floor.", teaches: ["loose objects"] },
    ],
    title: "Drive so you can always stop",
  },
  {
    lines: [
      {
        says: "Let ambulances, fire trucks and any other vehicle in an emergency go first.",
        teaches: ["yielded to ambulances"],
      },
      {
        says: "Never pass a truck going your way at an intersection, a blind spot or any other dangerous place.",
        teaches: ["shall not be passed"],
      },
      {
        says: "Slow down and sound the horn at cross aisles, and anywhere else you can't see well.",
        teaches: ["sound the horn"],
      },
      {
        says: "If the load blocks your view ahead, drive with the load behind you.",
        teaches: ["load trailing"],
      },
      {
        says: "Look where you're going, and keep a clear view of the way.",
        teaches: ["look in the direction of"],
      },
    ],
    title: "Who goes first",
  },
  {
    lines: [
      { says: "Go up and down slopes slowly.", teaches: ["ascended or descended slowly"] },
      {
        says: "On a slope steeper than 10 percent, a loaded truck goes with the load on the uphill side.",
        teaches: ["in excess of 10 percent"],
      },
      {
        says: "On any slope, tilt the load and the forks back if you can, and raise them only enough to clear the floor.",
        teaches: ["tilted back if applicable"],
      },
      {
        says: "Cross railroad tracks at an angle whenever you can.",
        teaches: ["crossed diagonally"],
      },
      {
        says: "Never park less than 8 feet from the center of the tracks.",
        teaches: ["closer than 8 feet"],
      },
    ],
    title: "Slopes and tracks",
  },
  {
    lines: [
      {
        says: "Make sure a dockboard or a bridgeplate is fixed in place before you drive over it.",
        teaches: ["properly secured"],
      },
      {
        says: "Cross it slowly and with care, and never put more on it than it's rated for.",
        teaches: ["driven over carefully", "rated capacity"],
      },
      {
        says: "Go up to an elevator slowly, and drive in straight only once its floor is level.",
        teaches: ["Elevators shall be approached"],
      },
      {
        says: "Once inside, put the controls in neutral, turn the power off and set the brakes.",
        teaches: ["controls shall be neutralized"],
      },
      {
        says: "A motorized hand truck goes into an elevator, or any other tight place, with the load end first.",
        teaches: ["load end forward"],
      },
      {
        says: "In a turn, slow down to a safe speed and move the wheel in one smooth, sweeping motion.",
        teaches: ["smooth, sweeping"],
      },
      {
        says: "Unless you're going very slowly, turn the wheel at a moderate, even rate.",
        teaches: ["even rate"],
      },
    ],
    title: "Docks, elevators and turns",
  },
];

export const AIRLINE_LESSONS: PolicyLesson[] = [
  {
    lines: [
      {
        says: "When we delay or change a flight, it's a significant change if the new one leaves 3 hours or more earlier on a domestic trip, or 6 hours or more on an international one.",
        teaches: ["three hours or more for domestic"],
      },
      {
        says: "The change we made is significant too when the flight arrives 3 hours or more later on a domestic trip, or 6 or more on an international one.",
        teaches: ["three or more hours for domestic"],
      },
      {
        says: "So is leaving from another airport, or arriving at another one.",
        teaches: ["different origination airport"],
      },
      {
        says: "So is a trip with more connections than the original.",
        teaches: ["more connection points"],
      },
      { says: "So is a seat in a lower class.", teaches: ["downgraded"] },
      {
        says: "For a passenger with a disability, a connection at an airport that wasn't in the original trip counts too.",
        teaches: ["connecting airports different"],
      },
      {
        says: "So does another aircraft without an accessibility feature that passenger needs.",
        teaches: ["substitute aircraft"],
      },
    ],
    title: "When a change is big enough",
  },
  {
    lines: [
      {
        says: "A prompt refund for a credit card goes out within 7 business days, counted from the earliest day it was requested. For cash, a check, a debit card or anything else, it's 20 calendar days.",
        teaches: ["within 7 business days", "within 20 calendar days"],
      },
      {
        says: "Send it back promptly, the way they paid: card, check, cash or miles. Another way is fine only when the passenger agrees and it's as good as cash.",
        teaches: ["original form of payment"],
      },
      { says: "Never keep a processing fee from a refund we owe.", teaches: ["processing fee"] },
      {
        says: "When a flight is canceled, or delayed or changed a lot, tell the passengers in good time, and tell them what they can take instead of a refund.",
        teaches: ["timely notify affected consumers"],
      },
      {
        says: "Our messages have to tell passengers who are owed a refund that they have a right to it.",
        teaches: ["right to receive a refund"],
      },
      {
        says: "If they signed up for alerts, send it the way they chose among the ones we offer: email, text or the app.",
        teaches: ["media that the carriers offer"],
      },
    ],
    title: "How fast the money goes back",
  },
  {
    lines: [
      {
        says: "On a domestic trip, a bag is significantly delayed when the passenger, or somebody they sent, doesn't have it within 12 hours of the last flight's arrival.",
        teaches: ["within 12 hours"],
      },
      {
        says: "On an international trip it's 15 hours when the non-stop flight between the United States and the other country takes 12 hours or less, and 30 hours when it takes more than 12.",
        teaches: ["within 15 hours", "within 30 hours"],
      },
      {
        says: "Those 15 and 30 hours count for the domestic legs of an international trip too.",
        teaches: ["apply to domestic segments"],
      },
      {
        says: "For a late bag or a lost one, we owe the fee back only after the passenger files a Mishandled Baggage Report with the airline that flew the flight, or the last leg when there was more than one airline.",
        teaches: ["Mishandled Baggage Report"],
      },
      { says: "Refund at least what they paid for the bag.", teaches: ["equal to or greater"] },
      {
        says: "For a late or lost bag, when a second or third one costs more, the number on the bag's own tag says which fee to refund.",
        teaches: ["unique identifier assigned to"],
      },
      {
        says: "With no such number, refund the highest fee they paid for a bag.",
        teaches: ["highest per bag fee"],
      },
      {
        says: "A passenger who pays a subscription for bags gets, for a late or lost bag, the lowest bag fee we charge a passenger like them, with a similar status and in the same class, who has no subscription.",
        teaches: ["lowest amount"],
      },
    ],
    title: "When a bag is late",
  },
  {
    lines: [
      {
        says: "We don't owe it when the bag is late because the passenger didn't pick it up and check it again at their first stop in the United States, as Customs requires.",
        teaches: ["pick up and recheck"],
      },
      {
        says: "Nor when it arrived on time where their ticket ends and it's the passenger's fault that nobody picked it up, as long as we wrote that down.",
        teaches: ["arrived on time"],
      },
      {
        says: "Nor when they agreed to travel without the bag on the same flight.",
        teaches: ["voluntary agreement"],
      },
      {
        says: "If a passenger checks in too late, or flies standby, and there's no time to load the bag, we can make them agree to a new day and place for it.",
        teaches: ["new baggage delivery date"],
      },
      {
        says: "Never make them give up the refund of the bag fee if the bag is lost, the payment for a damaged, lost or stolen bag, or their expenses when it comes after the day we agreed on.",
        teaches: ["waive the right"],
      },
    ],
    title: "When we don't owe the bag fee",
  },
  {
    lines: [
      {
        says: "You can offer a voucher instead of a refund only if you say its terms clearly.",
        teaches: ["terms of the offer"],
      },
      {
        says: "Say just as clearly that they have a right to the full refund.",
        teaches: ["right to a full refund under this section"],
      },
      {
        says: "A voucher stays good for at least 5 years from the day we issue it.",
        teaches: ["five years"],
      },
      { says: "When you issue it, tell them the day it expires.", teaches: ["expiration date"] },
      {
        says: "A passenger who says they have a disability can ask for that notice in an electronic format they can use.",
        teaches: ["electronic format"],
      },
      {
        says: "Silence isn't a yes. A passenger took the voucher only when they clearly said so.",
        teaches: ["affirmatively agrees"],
      },
    ],
    title: "A voucher instead of the money",
  },
];

export const FOOD_LESSONS: PolicyLesson[] = [
  {
    lines: [
      {
        says: "Só use matérias-primas, ingredientes e embalagens em boas condições de higiene e dentro da lei.",
        teaches: ["conformidade com a legislação"],
      },
      {
        says: "A equipe, os equipamentos, os móveis e os utensílios têm que dar conta do volume, da variedade e da dificuldade do que a cozinha prepara.",
        teaches: ["compatíveis com volume"],
      },
      {
        says: "Durante o preparo, tome cuidados para diminuir o risco de um alimento contaminar o outro.",
        teaches: ["medidas a fim de minimizar"],
      },
      {
        says: "Não deixe alimento cru, semipronto e pronto se tocarem, nem direta nem indiretamente.",
        teaches: ["contato direto ou indireto"],
      },
      {
        says: "Mexeu com alimento cru? Lave e desinfete as mãos antes de tocar no que já está preparado.",
        teaches: ["lavagem e a anti-sepsia"],
      },
      {
        says: "O que estraga rápido fica fora da geladeira só pelo tempo mínimo que o preparo pede.",
        teaches: ["tempo mínimo necessário"],
      },
      {
        says: "Sobrou ingrediente? Guarde bem embalado, com o nome do produto, a data em que foi dividido e a validade depois de aberto ou tirado da embalagem original.",
        teaches: ["data de fracionamento"],
      },
      {
        says: "Antes de começar, limpe a embalagem dos ingredientes, sempre que for o caso.",
        teaches: ["embalagens primárias"],
      },
    ],
    title: "Antes de cozinhar",
  },
  {
    lines: [
      {
        says: "Cozinhe até todas as partes do alimento chegarem a pelo menos 70ºC.",
        teaches: ["no mínimo, 70ºC"],
      },
      {
        says: "Dá para cozinhar abaixo disso só quando o tempo e a temperatura, juntos, bastam para garantir a segurança do alimento.",
        teaches: ["Temperaturas inferiores"],
      },
      {
        says: "Confira o cozimento pelo tempo e pela temperatura e, quando for o caso, pela cor e pela textura no centro do alimento.",
        teaches: ["eficácia do tratamento"],
      },
      {
        says: "Na fritura, além desses controles, tome cuidados para que o óleo e a gordura não contaminem a comida.",
        teaches: ["contaminação química"],
      },
      { says: "O óleo e a gordura não passam de 180ºC.", teaches: ["superiores a 180ºC"] },
      {
        says: "Troque o óleo na hora em que der para ver que ele mudou, como no cheiro ou no sabor, ou quando fizer muita espuma e fumaça.",
        teaches: ["substituídos imediatamente"],
      },
    ],
    title: "No fogo",
  },
  {
    lines: [
      {
        says: "Descongele o alimento antes de cozinhar, para o calor chegar ao centro. A exceção é quando o fabricante manda cozinhar ainda congelado: aí, siga o rótulo.",
        teaches: ["proceder ao descongelamento", "ainda congelado"],
      },
      {
        says: "Descongele de um jeito que a parte de fora do alimento não fique em condições boas para os micróbios se multiplicarem.",
        teaches: ["áreas superficiais"],
      },
      {
        says: "Descongele na geladeira, abaixo de 5ºC, ou no micro-ondas quando for cozinhar logo em seguida.",
        teaches: ["forno de microondas"],
      },
      {
        says: "Descongelou e não vai usar agora? Deixe na geladeira.",
        teaches: ["imediatamente utilizados"],
      },
      { says: "Nunca congele de novo o que já foi descongelado.", teaches: ["recongelados"] },
    ],
    title: "Na hora de descongelar",
  },
  {
    lines: [
      {
        says: "Depois de cozida, a comida fica em tempo e temperatura que não deixam os micróbios se multiplicarem.",
        teaches: ["condições de tempo e de temperatura"],
      },
      {
        says: "Comida quente fica acima de 60ºC por no máximo 6 horas.",
        teaches: ["6 (seis) horas"],
      },
      {
        says: "Antes de ir para a geladeira ou para o freezer, a comida passa pelo resfriamento.",
        teaches: ["previamente submetidos"],
      },
      {
        says: "Resfrie de um jeito que evite a contaminação cruzada e não deixe a comida parada em temperatura boa para os micróbios.",
        teaches: ["O processo de resfriamento de um"],
      },
      {
        says: "No resfriamento, a comida vai de 60ºC a 10ºC em até duas horas.",
        teaches: ["em até duas horas"],
      },
      {
        says: "Depois disso, ela fica na geladeira abaixo de 5ºC, ou congelada a -18ºC ou menos.",
        teaches: ["-18ºC"],
      },
      {
        says: "Na geladeira a 4ºC ou menos, a comida pronta dura no máximo 5 dias.",
        teaches: ["5 (cinco) dias"],
      },
      {
        says: "Entre 4ºC e 5ºC, o prazo tem que ser menor que isso.",
        teaches: ["consumo deve ser reduzido"],
      },
      {
        says: "Na embalagem da comida guardada, escreva pelo menos o nome, a data de preparo e a validade.",
        teaches: ["data de preparo"],
      },
      {
        says: "Confira e anote a temperatura de armazenamento com regularidade.",
        teaches: ["monitorada e registrada"],
      },
    ],
    title: "Depois de pronto",
  },
  {
    lines: [
      {
        says: "O que vai ser comido cru passa por higienização, sempre que for o caso.",
        teaches: ["processo de higienização"],
      },
      {
        says: "Use só produtos de higienização regularizados no Ministério da Saúde.",
        teaches: ["órgão competente"],
      },
      {
        says: "Aplique o produto de um jeito que não deixe resíduo na comida.",
        teaches: ["presença de resíduos"],
      },
      {
        says: "A cozinha faz o controle e a garantia da qualidade da comida pronta, e guarda tudo por escrito.",
        teaches: ["manter documentado"],
      },
    ],
    title: "Comida crua e registros",
  },
];
