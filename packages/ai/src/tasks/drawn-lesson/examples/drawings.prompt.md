## Asked

- TITLE: Como a vacina prepara o corpo
- SUBJECT: Imunologia
- LEARNER: takes vaccines, doesn’t know what they do inside
- GOAL: say why the body answers faster the second time

## Answered

```json
{
  "difference": "A diferença: quantas células de defesa que encaixam no vírus já estão prontas no dia 0. Com uma, a defesa sobe devagar e o vírus se espalha; com seis, ela chega em poucos dias. Escolhi um diagrama meu, porque é uma quantidade que se conta ao longo dos dias e um encaixe que precisa de geometria exata.",
  "idea": "The first meeting with a germ is slow because only a few defence cells recognise it and they must multiply; a vaccine is a safe first meeting that leaves many of those cells ready, so the real germ gets a faster answer.",
  "facts": [
    "The body has a huge variety of defence cells called lymphocytes, and each one recognises only one kind of shape, or shapes very close to it.",
    "Before the first meeting, only a very small number of lymphocytes fit any given germ. When they find it, they copy themselves many times.",
    "Some of those copies make antibodies: tiny proteins that stick to the germ, can block it from entering cells, and mark it for removal.",
    "In a first meeting, it usually takes about 1 to 2 weeks to build up plenty of antibodies. In a later meeting with the same germ, the rise usually takes only a few days and goes higher.",
    "After the germ is gone, most of the copies die, but some stay for years as memory cells. Some antibodies can stay in the blood too.",
    "A vaccine shows the body the germ's shape, or instructions for making a piece of it, without the danger of the full disease. The measles vaccine uses a live but weakened measles virus.",
    "In someone unprotected, measles fever usually starts about 10 days after the virus enters. Two doses of the vaccine prevent about 97% of measles cases, so protection is very high but not perfect."
  ],
  "names": [
    "linfócitos: células de defesa; cada uma reconhece um formato",
    "anticorpos: proteínas que grudam no invasor e ajudam a barrá-lo",
    "células de memória: as que ficam prontas depois do primeiro encontro"
  ],
  "cases": [
    {
      "what": "The real measles virus enters a body that has never met it and has had no vaccine.",
      "ends": "A slow answer: very few matching cells at first, then more and more over about 1 to 2 weeks. Meanwhile the virus spreads and the person usually gets ill.",
      "why": "Only a few cells fit this virus. They have to find it and copy themselves many times before there are enough cells and antibodies, and the virus multiplies during that wait."
    },
    {
      "what": "Same body, never met measles, but what enters is the measles vaccine: the weakened virus.",
      "ends": "The answer is still slow, building over weeks, but there is usually no illness, or only something mild such as a fever. At the end, many matching memory cells remain.",
      "why": "It is still a first meeting, so the few matching cells still need time to multiply. The difference is that the weakened virus normally cannot cause the full disease while they do it."
    },
    {
      "what": "The real measles virus enters a body that completed its measles vaccination a year ago.",
      "ends": "A fast answer: antibodies are usually already there and many more rise within days. The virus is usually stopped before the person feels ill.",
      "why": "The body does not start from a few cells. The vaccine left many matching memory cells, which start copying themselves and making antibodies sooner, plus antibodies already in the blood."
    },
    {
      "what": "A body that took last year's flu vaccine meets this year's flu virus, whose surface has changed.",
      "ends": "The answer can be weaker or slower than expected, and the person may get ill, though some protection may remain.",
      "why": "Memory recognises a shape, not the name of a disease. If the virus's surface has changed, last year's memory cells and antibodies fit it poorly, so the body has to do part of the work again. How much protection remains varies with how much the virus changed and from person to person.",
      "surprise": true
    }
  ],
  "tries": [
    {
      "get": "Toque no cartão da vacina e passe os dias pra barrar o sarampo",
      "right": "{ends:barrou rápido}"
    },
    {
      "get": "Troque a vacina no cartão e passe os dias pra barrar esta gripe",
      "right": "{ends:costuma barrar}"
    }
  ]
}
```

```tsx
// Few or many fitting cells on day 0: a slow staircase or a full wall. The big pair on the left shows what "fits" means.
const PAIR = 38,
  COLUMNS = [126, 208, 290],
  WIDTH = 72,
  STEP = 22;
const VIRUS_ROW = 37,
  CELL_ROW = 138,
  GROUND = 152,
  DAYS = 170,
  PAIR_VIRUS = 51,
  SMALL = 0.9;
const TIPS = { sharp: [0, 45, 90, 135, 180, 225, 270, 315], square: [0, 60, 120, 180, 240, 300] };
const VIRUS = { sharp: "M-2.6 6.2 L0 11 L2.6 6.2 Z", square: "M-2.2 6 V10.5 H2.2 V6 Z" };
const CELL = {
  sharp: "M-3.6 -8.8 A9.5 9.5 0 1 0 3.6 -8.8 L0 -2.8 Z",
  square: "M-2.8 -9.1 A9.5 9.5 0 1 0 2.8 -9.1 V-3.6 H-2.8 Z",
};

// cells: how many fit on each day; old: memory that fits badly now; ill: the day the virus wins
const STORIES = {
  "measles-none": {
    virus: [1, 3, 6],
    cells: [1, 3, 9],
    old: 0,
    ill: 2,
    stamp: "costuma adoecer",
    tone: "highlight",
    says: "A defesa demorou, o vírus se espalhou e a pessoa costuma adoecer.",
  },
  "weak-none": {
    virus: [1, 1, 0],
    cells: [1, 3, 9],
    old: 0,
    ill: -1,
    stamp: "ficou memória",
    tone: "accent",
    says: "A defesa subiu devagar, sem a doença, e muitas células de memória ficaram.",
  },
  "measles-year": {
    virus: [1, 0, 0],
    cells: [6, 12, 12],
    old: 0,
    ill: -1,
    stamp: "barrou rápido",
    tone: "accent",
    says: "Já havia muitas células prontas e o vírus foi barrado em poucos dias.",
  },
  "flu-old": {
    virus: [1, 6, 1],
    cells: [1, 4, 7],
    old: 5,
    ill: 1,
    stamp: "pode adoecer",
    tone: "highlight",
    says: "O vírus mudou, a memória antiga encaixa mal e a pessoa pode adoecer.",
  },
  "flu-new": {
    virus: [1, 1, 0],
    cells: [6, 12, 12],
    old: 0,
    ill: -1,
    stamp: "costuma barrar",
    tone: "accent",
    says: "A vacina deste ano deixou células que encaixam melhor, e o corpo costuma barrar o vírus.",
  },
};
const BEFORE = { none: "nenhuma", year: "há 1 ano", old: "do ano passado", new: "deste ano" };
const OTHER = { none: "year", year: "none", old: "new", new: "old" };
const INVADER = {
  measles: ["vírus do", "sarampo"],
  weak: ["vacina:", "vírus fraco"],
  flu: ["gripe que", "mudou"],
};
const storyOf = (s) => STORIES[`${s.enter}-${s.vaccine}`] ?? STORIES["measles-none"];

// The place of thing i among n, three in a row, each row centered, from the bottom up
const place = (i, n, center, bottom) => {
  const row = Math.floor(i / 3);
  const inRow = Math.min(3, n - row * 3);
  return [center + ((i % 3) - (inRow - 1) / 2) * STEP, bottom - row * STEP];
};

const Virus = ({ id, x, y, shape, weak, gone, scale = SMALL }) => (
  <g id={id} transform={`translate(${x} ${y}) scale(${scale})`}>
    {gone ? (
      <circle
        className="stroke-muted-foreground fill-none"
        r={9}
        strokeDasharray="3 3"
        strokeWidth={1.5}
      />
    ) : (
      <>
        <g
          className={
            weak
              ? "fill-viz-highlight-soft stroke-viz-highlight"
              : "fill-viz-highlight stroke-viz-highlight"
          }
          strokeLinejoin="round"
          strokeWidth={weak ? 1.2 : 0.6}
        >
          <circle r={6.8} />
          {TIPS[shape].map((turn) => (
            <path d={VIRUS[shape]} key={turn} transform={`rotate(${turn})`} />
          ))}
        </g>
        {weak && <circle className="fill-viz-highlight-soft" r={6.7} />}
      </>
    )}
  </g>
);

const Cell = ({ id, x, y, shape, kind = "fits", scale = 1 }) => (
  <g id={id} transform={`translate(${x} ${y}) scale(${scale})`}>
    <path
      className={
        kind === "fits"
          ? "fill-viz-accent"
          : kind === "old"
            ? "fill-muted-foreground/45"
            : "stroke-muted-foreground fill-none"
      }
      d={CELL[shape]}
      strokeDasharray={kind === "gone" ? "3 3" : undefined}
      strokeWidth={kind === "gone" ? 1.5 : 0}
    />
  </g>
);

tool({
  start: { enter: "measles", vaccine: "none", day: 0, ended: false },
  tries: [
    { enter: "measles", vaccine: "none", day: 0, ended: false },
    { enter: "flu", vaccine: "old", day: 0, ended: false },
  ],
  cases: [
    { enter: "measles", vaccine: "none", day: 0, ended: false },
    { enter: "weak", vaccine: "none", day: 0, ended: false },
    { enter: "measles", vaccine: "year", day: 0, ended: false },
    { enter: "flu", vaccine: "old", day: 0, ended: false },
  ],
  moves: (s) =>
    s.enter === "weak"
      ? []
      : [
          {
            id: "vaccine",
            says: `Trocar a vacina de antes: ${BEFORE[OTHER[s.vaccine]]}`,
            to: { ...s, vaccine: OTHER[s.vaccine], day: 0, ended: false },
          },
        ],
  act: {
    label: "Passar os dias",
    film: (s) => [
      { ms: 900, day: 1, sound: "pop" },
      { ms: 1000, day: 2, sound: "pop" },
      { ms: 700, ended: true, sound: storyOf(s).tone === "accent" ? "ding" : "thud" },
    ],
  },
  result: (s) => ({ ends: s.ended ? storyOf(s).stamp : "?" }),
  says: (s) =>
    s.ended
      ? storyOf(s).says
      : `Vacina antes: ${BEFORE[s.vaccine]}. Dia ${s.day * 5}: ${storyOf(s).cells[s.day]} células que encaixam no vírus.`,
  draw: (s) => {
    const story = storyOf(s);
    const weak = s.enter === "weak";
    const shape = s.enter === "flu" ? "square" : "sharp";
    const misfit = story.old > 0;
    const none = s.vaccine === "none";
    const cellName = misfit
      ? ["memória", "encaixa mal"]
      : none
        ? ["célula que", "encaixa"]
        : ["memória que", "encaixa"];
    return (
      <div className="flex w-full flex-col gap-2.5">
        <div className="flex h-11 items-center justify-between gap-2">
          <div
            className="border-border bg-background flex h-11 items-center gap-2 rounded-xl border pr-3 pl-2"
            id="vaccine"
          >
            <Icon faded={none} gray={none} name="syringe" size={30} />
            <span className="flex flex-col">
              <span className="text-muted-foreground text-xs leading-4">vacina antes</span>
              <span className="text-sm leading-4 font-semibold whitespace-nowrap">
                {BEFORE[s.vaccine]}
              </span>
            </span>
          </div>
          <div className="flex flex-1 items-center justify-center whitespace-nowrap">
            {s.ended ? (
              <Stamp id="ends" tone={story.tone}>
                {story.stamp}
              </Stamp>
            ) : (
              <span className="text-muted-foreground text-xl font-bold">?</span>
            )}
          </div>
        </div>
        <svg className="block w-full" viewBox="0 0 329 174">
          <g className="fill-viz-highlight-text text-xs font-semibold" textAnchor="middle">
            <text x={PAIR} y={10}>
              {INVADER[s.enter][0]}
            </text>
            <text x={PAIR} y={25}>
              {INVADER[s.enter][1]}
            </text>
          </g>
          <Cell
            id="pair-cell"
            kind={misfit ? "old" : "fits"}
            scale={2}
            shape={misfit ? "sharp" : shape}
            x={PAIR}
            y={PAIR_VIRUS + (misfit ? 35 : 31)}
          />
          <Virus id="pair-virus" scale={2} shape={shape} weak={weak} x={PAIR} y={PAIR_VIRUS} />
          <g
            className={cn(
              "text-xs font-semibold",
              misfit ? "fill-muted-foreground" : "fill-viz-accent-text",
            )}
            textAnchor="middle"
          >
            <text x={PAIR} y={119}>
              {cellName[0]}
            </text>
            <text x={PAIR} y={misfit ? 138 : 134}>
              {cellName[1]}
            </text>
          </g>

          {COLUMNS.map((center, day) => {
            const reached = s.day >= day;
            const later = weak && day === 2 && s.ended;
            const viruses = story.virus[day];
            const justGone = viruses === 0 && story.virus[day - 1] > 0;
            const total = story.old + story.cells[day];
            return (
              <g key={day}>
                {reached && story.ill === day && (
                  <rect
                    className="fill-viz-highlight-soft"
                    height={50}
                    id="ill"
                    rx={10}
                    width={WIDTH}
                    x={center - WIDTH / 2}
                    y={1}
                  />
                )}
                {reached &&
                  Array.from({ length: viruses }, (_, i) => {
                    const [x, y] = place(i, viruses, center, VIRUS_ROW);
                    return (
                      <Virus
                        id={`virus-${day}-${i}`}
                        key={i}
                        shape={shape}
                        weak={weak}
                        x={x}
                        y={y}
                      />
                    );
                  })}
                {reached && justGone && (
                  <Virus gone id={`virus-${day}-gone`} shape={shape} x={center} y={VIRUS_ROW} />
                )}
                {reached &&
                  Array.from({ length: total }, (_, i) => {
                    const [x, y] = place(i, total, center, CELL_ROW);
                    const old = i < story.old;
                    return (
                      <Cell
                        id={`cell-${day}-${i}`}
                        key={i}
                        kind={old ? "old" : later && i >= 6 ? "gone" : "fits"}
                        shape={old ? "sharp" : shape}
                        x={x}
                        y={y}
                      />
                    );
                  })}
                <path
                  className={reached ? "stroke-muted-foreground" : "stroke-border"}
                  d={`M${center - WIDTH / 2 + 2} ${GROUND} h${WIDTH - 4}`}
                  strokeLinecap="round"
                  strokeWidth={2}
                />
                <text
                  className={cn(
                    "text-[13px]",
                    s.day === day ? "fill-foreground font-semibold" : "fill-muted-foreground",
                  )}
                  textAnchor="middle"
                  x={center}
                  y={DAYS}
                >
                  {later ? "depois" : `dia ${day * 5}`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  },
});
```

---

## Asked

- TITLE: Por que a bicicleta tem marchas
- SUBJECT: Mecânica
- LEARNER: rides a bike, changes gears without knowing why
- GOAL: choose the gear for a climb and for a flat road, and say why

## Answered

```json
{
  "difference": "**A diferença:** a mesma volta do pedal leva a bicicleta por 2,1 m ou por 6,3 m, e a força pedida cresce junto, então na subida a marcha pesada trava no meio do caminho. **O jeito:** um diagrama meu, com a bicicleta e o semáforo da biblioteca.",
  "idea": "A gear sets how far the bike goes with each turn of the pedals: a short distance means a light push, which suits a climb, and a long distance means a hard push, which pays off on a flat road once you're moving.",
  "facts": [
    "The chain links a toothed wheel at the pedals to a smaller or equal one on the back wheel. Each tooth that passes at the front pulls one tooth at the back.",
    "In this lesson the front always has 36 teeth. With 36 teeth at the back, one pedal turn gives 1 turn of the back wheel; with 24 it gives 1.5; with 18 it gives 2; with 12 it gives 3.",
    "A common adult bike wheel rolls about 2.1 m per turn. So one pedal turn moves the bike about 2.1 m with 36 teeth at the back, 3.15 m with 24, 4.2 m with 18 and 6.3 m with 12.",
    "The feet travel the same circle in every gear. If that same circle has to carry the bike 3 times as far against the same resistance, each push must be 3 times as hard. Gears add no strength: they trade distance for ease.",
    "On a flat road at a steady speed, little holds the bike back: mostly air, plus a little from the tyres. On a climb, each metre forward also lifts the weight of rider and bike.",
    "Example climb: the road rises 8 m for every 100 m, and rider plus bike weigh 80 kg. The average push on the pedals at a slow, steady speed is roughly the weight of 13 kg with 36 teeth at the back, 20 kg with 24, 26 kg with 18 and 40 kg with 12.",
    "At 60 pedal turns per minute, the bike goes about 7.5 km/h with 36 teeth at the back, 11 km/h with 24, 15 km/h with 18 and 23 km/h with 12."
  ],
  "names": [
    "marcha leve: a que anda pouco por pedalada e pede pouca força",
    "marcha pesada: a que anda muito por pedalada e pede mais força",
    "coroa: a roda dentada da frente, junto dos pedais",
    "pinhão: cada roda dentada de trás, presa à roda da bicicleta"
  ],
  "cases": [
    {
      "what": "Flat road, already rolling, 60 pedal turns per minute. Front 36 teeth, back 36 teeth.",
      "ends": "One pedal turn moves the bike about 2.1 m. The pedals feel almost empty, and the bike goes only about 7.5 km/h.",
      "why": "36 teeth pull 36 teeth, so one pedal turn gives exactly one wheel turn. Little holds the bike back on the flat, so the legs have strength to spare but gain little distance per turn."
    },
    {
      "what": "Same flat road, same 60 pedal turns per minute. Only the back changes: from 36 to 12 teeth.",
      "ends": "One pedal turn moves the bike about 6.3 m. The bike goes about 23 km/h, with a firmer push that is still comfortable, roughly the weight of 10 kg on average.",
      "why": "36 teeth at the front pull the 12-tooth wheel around 3 times, so the bike goes 3 times as far per pedal turn. The push grows, but the flat road asks for so little that the legs can handle it."
    },
    {
      "what": "Same gear, 36 at the front and 12 at the back. Only the road changes: now it climbs 8 m for every 100 m.",
      "ends": "The pedals feel stuck. The average push needed is roughly the weight of 40 kg, and most casual riders slow down until they almost stop.",
      "why": "Each pedal turn still tries to carry the bike 6.3 m, but now those metres also go up. One turn has to lift rider and bike by about half a metre."
    },
    {
      "what": "Same climb. Only the back changes: from 12 to 36 teeth.",
      "ends": "The pedals turn again and the bike climbs slowly, 2.1 m per pedal turn. The average push falls to roughly the weight of 13 kg.",
      "why": "Each pedal turn now covers a third of the distance, so it lifts rider and bike only a third as much and needs a third of the push. The price is 3 times as many pedal turns to reach the top."
    },
    {
      "what": "Flat road, but the bike is stopped at a traffic light. Front 36 teeth, back 12 teeth, the gear that worked well on the flat.",
      "ends": "The first pedal turns are heavy and the bike starts slowly and wobbly. With 36 or 24 teeth at the back, it sets off easily.",
      "why": "The road is flat, but the bike isn't rolling yet. Setting the whole weight in motion takes much more push than keeping it moving, so the start asks for a light gear, like a climb. That's why it helps to change to a light gear just before stopping.",
      "surprise": true
    }
  ],
  "tries": [
    {
      "get": "Toque em outro número de pinhão e suba com uns 20 kg de força",
      "right": "{ends:sobe firme}"
    },
    {
      "get": "Toque em outro número de pinhão e ande com ela, a 15 km/h",
      "right": "{ends:15 km/h}"
    },
    {
      "get": "Toque no número de um pinhão que faça a bicicleta sair fácil",
      "right": "{ends:sai fácil}"
    }
  ]
}
```

```tsx
const LEFT = 8,
  RIGHT = 321,
  GROUND = 100,
  START = 52,
  WHEEL = 80,
  FULL = 240;
const BIKE = 56,
  BIKE_UP = 21;
const BAR = 24,
  BAR_HIGH = 12,
  KILO = 6;
const NAMES = GROUND + 21,
  STAMP = 147;
const BACK = 32,
  FRONT = 84,
  AXLE = 166,
  TOOTH = 22 / 36,
  CRANK = 26,
  PARTS = 213;
const CHIP = 44,
  CHIP_STEP = 51,
  CHIPS = 124,
  CHIP_TOP = 172;
const TEETH = [36, 24, 18, 12];
const METERS = { 36: "2,1", 24: "3,15", 18: "4,2", 12: "6,3" };
// How hard the push is: the size of the bar, and what's written over it. Where there's no sure number, a word says it.
const PUSH = {
  flat: { 36: 1, 24: 2, 18: 4, 12: 10 },
  climb: { 36: 13, 24: 20, 18: 26, 12: 40 },
  stop: { 36: 9, 24: 13, 18: 17, 12: 26 },
};
const SAID = {
  flat: { 36: "quase nada", 24: "pouca", 18: "pouca", 12: "10 kg" },
  climb: { 36: "13 kg", 24: "20 kg", 18: "26 kg", 12: "40 kg" },
  stop: { 36: "pouca", 24: "pouca", 18: "média", 12: "muita" },
};
const ROAD = { flat: "plano", climb: "subida", stop: "partida" };
const ENDS = {
  flat: {
    36: ["7,5 km/h", "highlight"],
    24: ["11 km/h", "accent"],
    18: ["15 km/h", "accent"],
    12: ["23 km/h", "accent"],
  },
  climb: {
    36: ["sobe leve", "accent"],
    24: ["sobe firme", "accent"],
    18: ["sobe pesado", "highlight"],
    12: ["quase para", "highlight"],
  },
  stop: {
    36: ["sai fácil", "accent"],
    24: ["sai fácil", "accent"],
    18: ["sai pesado", "highlight"],
    12: ["sai bamba", "highlight"],
  },
};
// How many quarters of a pedal turn the legs manage before the picture stops.
const last = (s) => (s.teeth !== 12 || s.road === "flat" ? 4 : s.road === "climb" ? 1 : 2);
const cog = (n, r) =>
  Array.from({ length: n }, (_, i) => {
    const step = (2 * Math.PI) / n;
    return [
      [-0.32, r - 1.5],
      [-0.14, r + 2],
      [0.14, r + 2],
      [0.32, r - 1.5],
    ]
      .map(([a, far]) => {
        const angle = (i + a) * step;
        return `${(Math.cos(angle) * far).toFixed(2)} ${(Math.sin(angle) * far).toFixed(2)}`;
      })
      .join(" L");
  }).join(" L");
const chain = (r) => {
  const big = 36 * TOOTH;
  const sin = (big - r) / (FRONT - BACK);
  const cos = Math.sqrt(1 - sin * sin);
  return `M${BACK - r * sin} ${AXLE - r * cos} L${FRONT - big * sin} ${AXLE - big * cos} A${big} ${big} 0 1 1 ${FRONT - big * sin} ${AXLE + big * cos} L${BACK - r * sin} ${AXLE + r * cos} A${r} ${r} 0 0 1 ${BACK - r * sin} ${AXLE - r * cos}`;
};
tool({
  start: { road: "flat", teeth: 36, turn: 0 },
  tries: [
    { road: "climb", teeth: 12, turn: 0 },
    { road: "flat", teeth: 36, turn: 0 },
    { road: "stop", teeth: 12, turn: 0 },
  ],
  cases: [
    { road: "flat", teeth: 36, turn: 0 },
    { road: "flat", teeth: 12, turn: 0 },
    { road: "climb", teeth: 12, turn: 0 },
    { road: "climb", teeth: 36, turn: 0 },
    { road: "stop", teeth: 12, turn: 0 },
  ],
  moves: (s) =>
    TEETH.filter((n) => n !== s.teeth).map((n) => ({
      id: `teeth-${n}`,
      says: `Pinhão de ${n} dentes`,
      to: { ...s, teeth: n, turn: 0 },
    })),
  act: {
    label: "Dar uma pedalada",
    film: (s) => {
      const end = last(s);
      const ms = end === 1 ? 1800 : end === 2 ? 1300 : 500;
      return [
        ...(s.turn > 0 ? [{ ms: 200, turn: 0 }] : []),
        ...Array.from({ length: end }, (_, i) => ({
          ms,
          turn: i + 1,
          ...(i + 1 === end
            ? { sound: ENDS[s.road][s.teeth][1] === "accent" ? "ding" : "thud" }
            : {}),
        })),
      ];
    },
  },
  result: (s) => ({
    done: s.turn >= last(s),
    ends: s.turn >= last(s) ? ENDS[s.road][s.teeth][0] : "",
    meters: s.turn >= last(s) ? METERS[s.teeth] : "",
  }),
  says: (s) => {
    const where = {
      flat: "Estrada plana, já andando",
      climb: "Subida",
      stop: "Saindo do sinal, com a bicicleta parada",
    }[s.road];
    if (s.turn < last(s))
      return `${where}. Coroa de 36 dentes na frente e pinhão de ${s.teeth} atrás.`;
    return `${where}. Com o pinhão de ${s.teeth} dentes, uma pedalada vale ${METERS[s.teeth]} metros; força no pedal: ${SAID[s.road][s.teeth]}; resultado: ${ENDS[s.road][s.teeth][0]}.`;
  },
  draw: (s) => {
    const slope = s.road === "climb" ? 0.08 : 0;
    const tilt = (-Math.atan(slope) * 180) / Math.PI;
    const y = (x) => GROUND - slope * (x - LEFT);
    const whole = (36 / s.teeth) * WHEEL;
    const gone = (whole * s.turn) / 4;
    const now = START + gone;
    const goal = START + whole;
    const moving = s.turn > 0;
    const done = s.turn >= last(s);
    const short = done && s.turn < 4;
    const push = PUSH[s.road][s.teeth];
    const r = s.teeth * TOOTH;
    const [word, tone] = ENDS[s.road][s.teeth];
    const cuts = [1, 2].map((i) => START + i * WHEEL).filter((x) => x < now - 1);
    return (
      <svg className="block w-full" viewBox="0 0 329 226">
        <text className="fill-foreground text-[13px] font-semibold" x={START} y={16}>
          força no pedal
        </text>
        <text
          className={cn(
            "text-base font-bold tabular-nums",
            moving ? "fill-viz-highlight-text" : "fill-muted-foreground",
          )}
          id="push-number"
          textAnchor="end"
          x={START + FULL}
          y={16}
        >
          {moving ? SAID[s.road][s.teeth] : "?"}
        </text>
        <rect
          className="fill-muted-foreground/15"
          height={BAR_HIGH}
          rx={4}
          width={FULL}
          x={START}
          y={BAR}
        />
        <rect
          className="fill-viz-highlight"
          height={BAR_HIGH}
          id="push"
          rx={moving ? 4 : 0}
          width={moving ? push * KILO : 0}
          x={START}
          y={BAR}
        />

        <path
          className="fill-muted-foreground/20"
          d={`M${LEFT} ${GROUND} L${RIGHT} ${y(RIGHT)} V${GROUND} Z`}
          id="hill"
        />
        <path
          className="stroke-muted-foreground/60"
          d={`M${LEFT} ${GROUND} L${RIGHT} ${y(RIGHT)}`}
          id="road"
          strokeLinecap="round"
          strokeWidth={2}
        />
        {short && (
          <path
            className="stroke-viz-accent fill-none"
            d={`M${now + 6} ${y(now + 6)} L${goal} ${y(goal)} M${goal} ${y(goal) - 8} v16`}
            id="missing"
            strokeDasharray="4 4"
            strokeWidth={3}
          />
        )}
        {moving && (
          <path
            className="stroke-viz-accent"
            d={`M${START} ${y(START)} L${now} ${y(now)}`}
            id="gone"
            strokeLinecap="round"
            strokeWidth={6}
          />
        )}
        {cuts.map((x) => (
          <path
            className="stroke-background"
            d={`M${x} ${y(x) - 4} v8`}
            id={`wheel-${x}`}
            key={x}
            strokeWidth={2.5}
          />
        ))}
        {s.road === "stop" && <Picture name="traffic light" size={40} x={14} y={GROUND - 21} />}
        {gone >= BIKE && (
          <g className="opacity-30">
            <Picture gray name="bicycle" size={BIKE} turn={tilt} x={START} y={y(START) - BIKE_UP} />
          </g>
        )}
        <g id="bike" transform={`translate(${now} ${y(now) - BIKE_UP})`}>
          <Picture name="bicycle" size={BIKE} turn={tilt} x={0} y={0} />
        </g>
        {done && (
          <text
            className="fill-viz-accent-text text-[13px] font-semibold tabular-nums"
            id="meters"
            textAnchor="middle"
            x={START + whole / 2}
            y={NAMES}
          >
            1 pedalada: {METERS[s.teeth]} m
          </text>
        )}
        <text className="fill-muted-foreground text-[13px]" textAnchor="end" x={RIGHT} y={NAMES}>
          {ROAD[s.road]}
        </text>

        <g transform={`translate(${FRONT} ${AXLE})`}>
          <path className="fill-muted-foreground/40" d={`M${cog(36, 36 * TOOTH)} Z`} />
        </g>
        <g id="back" transform={`translate(${BACK} ${AXLE})`}>
          <path className="fill-viz-accent" d={`M${cog(s.teeth, r)} Z`} />
          <circle className="fill-background" cx={0} cy={0} r={2.5} />
        </g>
        <path
          className="stroke-foreground/75 fill-none"
          d={chain(r)}
          id="chain"
          strokeLinejoin="round"
          strokeWidth={2.5}
        />
        <g id="crank" transform={`rotate(${s.turn * 90} ${FRONT} ${AXLE})`}>
          <path
            className="stroke-foreground"
            d={`M${FRONT} ${AXLE} h${CRANK}`}
            strokeLinecap="round"
            strokeWidth={5}
          />
          <circle className="fill-foreground" cx={FRONT + CRANK} cy={AXLE} r={4.5} />
        </g>
        <circle className="fill-foreground" cx={FRONT} cy={AXLE} r={5} />
        <text
          className="fill-viz-accent-text text-[13px] font-semibold"
          textAnchor="middle"
          x={BACK}
          y={PARTS}
        >
          pinhão
        </text>
        <text className="fill-muted-foreground text-[13px]" textAnchor="middle" x={FRONT} y={PARTS}>
          coroa 36
        </text>

        {done && (
          <StampAt tone={tone} x={(CHIPS + RIGHT) / 2} y={STAMP}>
            {word}
          </StampAt>
        )}
        {TEETH.map((n, i) => {
          const on = n === s.teeth;
          const x = CHIPS + i * CHIP_STEP;
          return (
            <g id={`teeth-${n}`} key={n}>
              <rect
                className={
                  on ? "fill-viz-accent-soft stroke-viz-accent" : "fill-background stroke-border"
                }
                height={CHIP}
                rx={12}
                strokeWidth={on ? 2 : 1.5}
                width={CHIP}
                x={x}
                y={CHIP_TOP}
              />
              <text
                className={cn(
                  "text-base font-bold tabular-nums",
                  on ? "fill-viz-accent-text" : "fill-muted-foreground",
                )}
                textAnchor="middle"
                x={x + CHIP / 2}
                y={CHIP_TOP + 28}
              >
                {n}
              </text>
            </g>
          );
        })}
      </svg>
    );
  },
});
```

---

## Asked

- TITLE: Quando o “a” leva crase
- SUBJECT: Gramática
- LEARNER: writes every day and always guesses
- GOAL: decide by themselves whether an “a” takes the accent

## Answered

```json
{
  "difference": "1. **The difference:** two places before the noun, one filled by the verb and one by the noun. When both hold an \"a\", they fuse into \"à\". When one is empty or taken by \"uma\", the \"a\" stays alone, with no accent. 2. **The way:** a diagram, by me. The masculine check sits on top (a | o) and the feminine sentence below, in the same columns, so what is missing above is also missing below.",
  "idea": "\"À\" is two a's in one: the \"a\" that the verb asks for (vou a...) plus the \"a\" that comes before a feminine noun (a feira); if either one is missing, there is no accent.",
  "facts": [
    "Some verbs ask for a linking \"a\" before what follows: whoever goes, goes \"a\" somewhere (vou a). Others, like \"visitar\", connect directly to a thing or place: visitei o mercado.",
    "Many feminine nouns come with their own \"a\", the word for \"the\": a feira. Masculine nouns come with \"o\": o mercado.",
    "With a masculine noun, both pieces can be heard: a + o = ao, as in \"Vou ao mercado\".",
    "With a feminine noun, the two pieces are the same vowel, so they merge: a + a = à, as in \"Vou à feira\". The accent marks that merger.",
    "The test: swap the feminine noun for a similar masculine one and leave the rest alone. If \"ao\" appears, write \"à\". If only \"o\" or only \"a\" appears, write \"a\" with no accent.",
    "\"Uma\" takes the place of the article \"a\": people say \"uma feira\", never \"a uma feira\" to mean \"the a fair\". So before \"uma\" meaning \"a/an\", only the linking \"a\" can be there.",
    "Some place names normally come without an article. People say \"Brasília é bonita\" and \"volto de Brasília\", but \"a feira é bonita\" and \"volto da feira\"."
  ],
  "names": [
    "crase: a fusão de dois \"a\" em um só",
    "acento grave: o sinal em \"à\" que mostra essa fusão",
    "preposição \"a\": o \"a\" de ligação que o verbo pede, como em \"vou a\"",
    "artigo \"a\": o \"a\" que acompanha o nome feminino, como em \"a feira\""
  ],
  "cases": [
    {
      "what": "\"Vou ao mercado.\" Swap only the place: \"mercado\" becomes \"feira\".",
      "ends": "\"Vou à feira.\" With accent.",
      "why": "\"Vou\" asks for an \"a\", and \"feira\" brings its own \"a\". In \"ao\" the two pieces are heard separately; here they are equal and merge into \"à\"."
    },
    {
      "what": "Same place, only the verb changes: \"Vou\" becomes \"Visitei\". Masculine check: \"Visitei o mercado.\"",
      "ends": "\"Visitei a feira.\" No accent.",
      "why": "\"Visitei\" asks for no linking \"a\". The check gives just \"o\", not \"ao\", so the only \"a\" here is the one that belongs to \"feira\"."
    },
    {
      "what": "Back to \"Vou à feira\", and only the little word before \"feira\" changes: \"a\" (the) becomes \"uma\". Masculine check: \"Vou a um mercado.\"",
      "ends": "\"Vou a uma feira.\" No accent.",
      "why": "\"Vou\" still asks for its \"a\", but \"uma\" has taken the place of the noun's \"a\". The check gives just \"a\", not \"ao\": there is no second \"a\" to merge with."
    },
    {
      "what": "\"Vou à feira\", and only the place changes: \"feira\" becomes \"Brasília\". It is the same verb, with a feminine place right after it, so \"à\" looks certain. Masculine check with another place name: \"Vou a Portugal.\"",
      "ends": "\"Vou a Brasília.\" No accent.",
      "why": "The name Brasília comes without an \"a\": people say \"Brasília é bonita\", not \"a Brasília é bonita\". Only the \"a\" from \"vou\" is there. The check agrees: \"Vou a Portugal\", not \"ao Portugal\".",
      "surprise": true
    }
  ],
  "tries": [
    {
      "get": "Toque em “praia” e escolha a letra que completa a frase",
      "right": "{write:à,chosen:à}"
    },
    {
      "get": "Toque em “escola” e escolha a letra que completa a frase",
      "right": "{write:a,chosen:a}"
    },
    {
      "get": "Toque em “Brasília” e escolha a letra que completa a frase",
      "right": "{write:a,chosen:a}"
    }
  ]
}
```

```tsx
const L0 = 80,
  L1 = 130,
  R0 = 134,
  R1 = 184,
  MID = 132;
const LC = 105,
  RC = 159;
const VERB_END = 70,
  ICON = 208,
  NOUN = 230;
const CHECK_Y = 44,
  MAIN_Y = 108,
  BOTTOM_Y = 176;
const CHECK_H = 40,
  MAIN_H = 48;
const CENTER = 164.5,
  PICK_PLAIN = 60,
  PICK_ACCENT = 120,
  PICK_STAMP = 236;
const STAMP_W = 120,
  STAMP_H = 34;

// verb: does it ask for "a"? art: what stands in the noun's place, feminine and masculine
const PHRASES = {
  feira: {
    verb: "Vou",
    asks: true,
    art: ["a", "o"],
    fem: ["feira", "market stall"],
    masc: ["mercado", "shopping cart"],
  },
  visitei: {
    verb: "Visitei",
    asks: false,
    art: ["a", "o"],
    fem: ["feira", "market stall"],
    masc: ["mercado", "shopping cart"],
  },
  uma: {
    verb: "Vou",
    asks: true,
    art: ["uma", "um"],
    fem: ["feira", "market stall"],
    masc: ["mercado", "shopping cart"],
  },
  brasilia: {
    verb: "Vou",
    asks: true,
    art: ["", ""],
    fem: ["Brasília", "government building"],
    masc: ["Portugal", "coastal map"],
  },
  praia: {
    verb: "Vou",
    asks: true,
    art: ["a", "o"],
    fem: ["praia", "beach umbrella"],
    masc: ["parque", "tree"],
  },
  escola: {
    verb: "Visitei",
    asks: false,
    art: ["a", "o"],
    fem: ["escola", "school building"],
    masc: ["museu", "museum"],
  },
  umaescola: {
    verb: "Vou",
    asks: true,
    art: ["uma", "um"],
    fem: ["escola", "school building"],
    masc: ["museu", "museum"],
  },
};
const both = (p) => p.asks && p.art[0] === "a";
const right = (p) => (both(p) ? "à" : "a");
const tile = (x0, x1, cy, h, rl, rr) => {
  const t = cy - h / 2,
    b = cy + h / 2;
  return `M${x0 + rl} ${t} H${x1 - rr} A${rr} ${rr} 0 0 1 ${x1} ${t + rr} V${b - rr} A${rr} ${rr} 0 0 1 ${x1 - rr} ${b} H${x0 + rl} A${rl} ${rl} 0 0 1 ${x0} ${b - rl} V${t + rl} A${rl} ${rl} 0 0 1 ${x0 + rl} ${t} Z`;
};

tool({
  // mode: "show" = the cases; "ask" = their turn, word not swapped yet; "swapped" = their turn, word swapped
  start: { phrase: "feira", mode: "show", pick: "", step: 0 },
  tries: [
    { phrase: "praia", mode: "ask" },
    { phrase: "escola", mode: "ask" },
    { phrase: "brasilia", mode: "ask" },
  ],
  cases: [{ phrase: "feira" }, { phrase: "visitei" }, { phrase: "uma" }, { phrase: "brasilia" }],
  moves: (s) => {
    const p = PHRASES[s.phrase];
    if (s.mode === "ask")
      return [
        {
          id: "noun",
          says: `Trocar ${p.fem[0]} por ${p.masc[0]}`,
          to: { ...s, mode: "swapped", pick: "", step: 0 },
        },
      ];
    if (s.mode === "swapped")
      return [
        { id: "pick-plain", says: "Escolher a sem acento", to: { ...s, pick: "a", step: 0 } },
        { id: "pick-accent", says: "Escolher à com acento", to: { ...s, pick: "à", step: 0 } },
      ];
    return [];
  },
  act: {
    label: "Encaixar as peças",
    film: (s) => {
      const p = PHRASES[s.phrase];
      if (s.mode === "ask") return [{ ms: 500, mode: "swapped", sound: "pop" }];
      if (s.mode === "swapped" && !s.pick) return [{ ms: 300, step: 0 }];
      const wrong = s.mode === "swapped" && s.pick !== right(p);
      return [
        { ms: 700, step: 1, sound: "click" },
        { ms: 800, step: 2, sound: wrong ? "dong" : both(p) ? "ding" : "pop" },
      ];
    },
  },
  result: (s) => {
    const p = PHRASES[s.phrase];
    if (s.step < 2) return { write: "?" };
    return {
      write: right(p),
      fromVerb: p.asks,
      fromNoun: p.art[0] === "a",
      chosen: s.pick,
      correct: s.pick ? s.pick === right(p) : true,
    };
  },
  says: (s) => {
    const p = PHRASES[s.phrase];
    const um = p.art[0] === "uma";
    const check = `${p.verb} ${p.asks ? (p.art[1] === "o" ? "ao" : "a") : "o"} ${um ? "um " : ""}${p.masc[0]}`;
    const rest = `${um ? "uma " : ""}${p.fem[0]}`;
    if (s.step === 2)
      return `${check}. ${p.verb} ${right(p)} ${rest}, ${both(p) ? "com acento: os dois a viraram um só" : "sem acento: só há um a"}.${s.pick ? (s.pick === right(p) ? " Você acertou." : ` Você escolheu ${s.pick}.`) : ""}`;
    if (s.mode === "ask")
      return `${p.verb}, espaço vazio, ${rest}. Falta trocar por uma palavra masculina.`;
    return `${check}. ${p.verb}, ${s.pick || "espaço vazio"}, ${rest}.`;
  },
  draw: (s) => {
    const p = PHRASES[s.phrase];
    const um = p.art[0] === "uma";
    const verdict = s.step === 2;
    const merged = verdict && both(p);
    const checked = s.mode !== "ask";
    const practice = s.mode === "swapped";
    const ok = s.pick === right(p);

    const Empty = ({ id, x0, x1, cy, h }) => (
      <path
        id={id}
        className="stroke-muted-foreground/60 fill-none"
        d={tile(x0 + 1, x1 - 1, cy, h - 2, 10, 10)}
        strokeDasharray="4 4"
        strokeWidth={1.5}
      />
    );
    const Letter = ({ id, x, cy, size, className, children }) => (
      <text
        id={id}
        className={cn("font-bold", className)}
        fontSize={size}
        textAnchor="middle"
        x={x}
        y={cy + size * 0.3}
      >
        {children}
      </text>
    );
    // one place: a piece with its letter, the gray word that took the place, or nothing.
    // `written` rings the letter that ends up in the sentence
    const Place = ({ id, side, word, cy, h, size, written }) => {
      const verb = side === "verb";
      const x0 = verb ? L0 : R0,
        x1 = verb ? L1 : R1,
        c = verb ? LC : RC;
      if (!word) return <Empty id={`${id}-empty`} x0={x0} x1={x1} cy={cy} h={h} />;
      const taken = word.length > 1;
      const ring = written && !taken;
      return (
        <g id={id}>
          <path
            className={
              taken
                ? "fill-muted-foreground/15"
                : verb
                  ? "fill-viz-accent-soft"
                  : "fill-viz-secondary-soft"
            }
            d={tile(x0, x1, cy, h, 10, 10)}
          />
          {ring && (
            <path
              className="stroke-foreground fill-none"
              d={tile(x0, x1, cy, h, 10, 10)}
              strokeWidth={2}
            />
          )}
          <Letter
            x={c}
            cy={ring ? cy + 1 : cy}
            size={taken ? 17 : ring ? 34 : size}
            className={
              taken
                ? "fill-muted-foreground"
                : ring
                  ? "fill-foreground"
                  : verb
                    ? "fill-viz-accent-text"
                    : "fill-viz-secondary-text"
            }
          >
            {word}
          </Letter>
        </g>
      );
    };
    const Choice = ({ id, x, letter }) => {
      const on = s.pick === letter;
      return (
        <g id={id}>
          <rect
            className={cn("fill-background", on ? "stroke-foreground" : "stroke-border")}
            height={44}
            rx={12}
            strokeWidth={on ? 2 : 1.5}
            width={48}
            x={x - 24}
            y={BOTTOM_Y - 22}
          />
          <Letter
            x={x}
            cy={BOTTOM_Y}
            size={24}
            className={on || !verdict ? "fill-foreground" : "fill-muted-foreground"}
          >
            {letter}
          </Letter>
          {on && verdict && (
            <g id="mark">
              <circle
                className={ok ? "fill-viz-accent" : "fill-viz-highlight"}
                cx={x + 22}
                cy={BOTTOM_Y - 20}
                r={9}
              />
              <path
                className="stroke-background fill-none"
                d={
                  ok
                    ? `M${x + 18} ${BOTTOM_Y - 20} l3 3 l5 -6`
                    : `M${x + 19} ${BOTTOM_Y - 23} l6 6 m0 -6 l-6 6`
                }
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
              />
            </g>
          )}
        </g>
      );
    };
    // the stamp in neutral ink: teal and amber are kept for right and wrong
    const NeutralStamp = ({ x, y, children }) => (
      <g transform={`rotate(-2 ${x} ${y})`}>
        <rect
          className="fill-background stroke-foreground"
          height={STAMP_H}
          rx={8}
          strokeWidth={2.5}
          width={STAMP_W}
          x={x - STAMP_W / 2}
          y={y - STAMP_H / 2}
        />
        <text
          className="fill-foreground font-bold"
          fontSize={16}
          textAnchor="middle"
          x={x}
          y={y + 5.5}
        >
          {children}
        </text>
      </g>
    );

    return (
      <svg className="block w-full" viewBox="0 0 329 208">
        {(checked || s.step > 0) && (
          <g id="heads">
            <text
              className="fill-viz-accent-text text-xs font-semibold"
              textAnchor="middle"
              x={LC}
              y={14}
            >
              verbo
            </text>
            <text
              className="fill-viz-secondary-text text-xs font-semibold"
              textAnchor="middle"
              x={RC}
              y={14}
            >
              nome
            </text>
          </g>
        )}

        {/* the masculine check */}
        <text
          className="fill-muted-foreground font-semibold"
          fontSize={17}
          id="check-verb"
          textAnchor="end"
          x={VERB_END}
          y={CHECK_Y + 6}
        >
          {p.verb}
        </text>
        {checked ? (
          <>
            <Place
              id="check-from-verb"
              side="verb"
              word={p.asks ? "a" : ""}
              cy={CHECK_Y}
              h={CHECK_H}
              size={23}
            />
            <Place
              id="check-from-noun"
              side="noun"
              word={p.art[1]}
              cy={CHECK_Y}
              h={CHECK_H}
              size={23}
            />
            <g id="check-noun">
              <Picture name={p.masc[1]} size={32} x={ICON} y={CHECK_Y} />
              <text
                className="fill-muted-foreground font-semibold"
                fontSize={17}
                x={NOUN}
                y={CHECK_Y + 6}
              >
                {p.masc[0]}
              </text>
            </g>
          </>
        ) : (
          <>
            <Empty id="check-blank" x0={L0} x1={R1} cy={CHECK_Y} h={CHECK_H} />
            <Empty id="check-noun-blank" x0={192} x1={312} cy={CHECK_Y} h={CHECK_H} />
            <Letter
              id="check-noun-ask"
              x={252}
              cy={CHECK_Y}
              size={18}
              className="fill-muted-foreground"
            >
              ?
            </Letter>
          </>
        )}

        {/* the sentence they write */}
        <rect
          className="fill-background stroke-border"
          height={64}
          rx={16}
          strokeWidth={1.5}
          width={321}
          x={4}
          y={MAIN_Y - 32}
        />
        <text
          className="fill-foreground font-semibold"
          fontSize={17}
          id="verb"
          textAnchor="end"
          x={VERB_END}
          y={MAIN_Y + 6}
        >
          {p.verb}
        </text>

        {s.step === 0 && (
          <g id="blank">
            {s.pick ? (
              <path
                className="fill-muted-foreground/15"
                d={tile(L0, um ? L1 : R1, MAIN_Y, MAIN_H, 10, 10)}
              />
            ) : (
              <Empty x0={L0} x1={um ? L1 : R1} cy={MAIN_Y} h={MAIN_H} />
            )}
            <Letter
              x={um ? LC : MID}
              cy={MAIN_Y}
              size={s.pick ? 28 : 20}
              className={s.pick ? "fill-foreground" : "fill-muted-foreground"}
            >
              {s.pick || "?"}
            </Letter>
          </g>
        )}
        {s.step === 0 && um && (
          <Place id="from-noun" side="noun" word="uma" cy={MAIN_Y} h={MAIN_H} size={28} />
        )}

        {s.step > 0 && !merged && (
          <>
            <Place
              id="from-verb"
              side="verb"
              word={p.asks ? "a" : ""}
              cy={MAIN_Y}
              h={MAIN_H}
              size={28}
              written={verdict}
            />
            <Place
              id="from-noun"
              side="noun"
              word={p.art[0]}
              cy={MAIN_Y}
              h={MAIN_H}
              size={28}
              written={verdict}
            />
          </>
        )}
        {merged && (
          <>
            <g id="from-verb">
              <path className="fill-viz-accent-soft" d={tile(L0, MID, MAIN_Y, MAIN_H, 10, 0.01)} />
              <Letter x={L0 + 17} cy={MAIN_Y + 2} size={22} className="fill-viz-accent-text/45">
                a
              </Letter>
            </g>
            <g id="from-noun">
              <path
                className="fill-viz-secondary-soft"
                d={tile(MID, R1, MAIN_Y, MAIN_H, 0.01, 10)}
              />
              <Letter x={R1 - 17} cy={MAIN_Y + 2} size={22} className="fill-viz-secondary-text/45">
                a
              </Letter>
            </g>
            <g id="fused">
              <path
                className="stroke-foreground fill-none"
                d={tile(L0, R1, MAIN_Y, MAIN_H, 10, 10)}
                strokeWidth={2}
              />
              <Letter x={MID} cy={MAIN_Y + 1} size={34} className="fill-foreground">
                à
              </Letter>
            </g>
          </>
        )}

        <g id="noun">
          <rect
            className="fill-transparent"
            height={48}
            rx={12}
            width={128}
            x={188}
            y={MAIN_Y - 24}
          />
          <Picture name={p.fem[1]} size={34} x={ICON} y={MAIN_Y} />
          <text className="fill-foreground font-semibold" fontSize={17} x={NOUN} y={MAIN_Y + 6}>
            {p.fem[0]}
          </text>
        </g>

        {practice && (
          <>
            <Choice id="pick-plain" x={PICK_PLAIN} letter="a" />
            <Choice id="pick-accent" x={PICK_ACCENT} letter="à" />
          </>
        )}
        {verdict && (
          <NeutralStamp x={practice ? PICK_STAMP : CENTER} y={BOTTOM_Y}>
            {both(p) ? "com acento" : "sem acento"}
          </NeutralStamp>
        )}
      </svg>
    );
  },
});
```

---

## Asked

- TITLE: Por que a dívida do cartão cresce tão rápido
- SUBJECT: Educação financeira
- LEARNER: pays only the minimum of the credit card bill
- GOAL: tell how much a debt grows month by month and what changes it

## Answered

```json
{
  "difference": "Someone who owes R$1,000 pays every month. If the payment is shorter than the month's interest, the missing piece piles on top of the debt. If it's longer, the extra piece eats the debt. I chose a diagram: two bars on one scale, amber for the first month's interest and teal for the payment, with a dashed line carrying the interest's end down to the payment. That comparison is the cause.",
  "idea": "Each month the card adds interest on everything still owed, so the debt only shrinks when the payment is bigger than that month's interest.",
  "facts": [
    "Interest is the price of owing: a percentage of the whole amount still owed, added every month. At 15% a month, owing R$1,000 costs R$150 that month.",
    "15% a month is this lesson's example, close to what Brazilian cards have charged on average for unpaid bills in recent years. The real rate varies by bank and is printed on the bill.",
    "All examples start at R$1,000, with no new purchases. Each month the interest is added first, then the payment is taken off. Taxes and late fees are left out, so a real bill would be somewhat higher.",
    "Unpaid interest joins the debt, and next month's interest is charged on that larger amount. With no payment at 15%, the interest is R$150, then R$172.50, then about R$198.",
    "A payment covers the month's interest first. Only what is left over reduces the debt.",
    "The minimum is the smallest payment the bank accepts without treating the bill as late. Each bank sets it, often around 15% of the bill. On a bill of R$1,150 that is R$172.50: R$150 covers the interest and only R$22.50 reduces the debt.",
    "In Brazil, the unpaid part of a bill can stay in the 'rotativo' only until the next bill. Then the bank must offer something with better terms, usually fixed installments, which still charge interest. The examples keep one rate throughout to make the effect easy to see."
  ],
  "names": [
    "juros: o preço de dever, uma porcentagem cobrada todo mês sobre o que falta pagar",
    "juros compostos: juros cobrados também sobre os juros que não foram pagos",
    "pagamento mínimo: o menor valor que o banco aceita sem considerar a fatura atrasada",
    "rotativo: o crédito caro que cobre a parte da fatura que ficou sem pagar"
  ],
  "cases": [
    {
      "what": "Debt of R$1,000, interest of 15% a month, payment of R$0 a month",
      "ends": "The debt grows faster each month: R$1,150 after one month, R$1,322.50 after two, about R$1,521 after three.",
      "why": "Nothing covers the interest, so it joins the debt. The next month's 15% is taken from a bigger amount, so each jump is bigger than the last: R$150, R$172.50, about R$198."
    },
    {
      "what": "Same debt and same 15%, payment of R$100 a month",
      "ends": "The debt still grows, even though they pay every month: R$1,050, then R$1,107.50, then about R$1,174. They have paid R$300 and owe more than at the start.",
      "why": "The first month's interest is R$150 and the payment covers only R$100 of it. The missing R$50 joins the debt, which makes the next month's interest larger."
    },
    {
      "what": "Same debt and same 15%, payment of R$150 a month",
      "ends": "The debt stands still: R$1,000 after one month, after two, after three. After a year they would have paid R$1,800 and still owe R$1,000.",
      "why": "The payment is exactly the size of the month's interest. It covers the interest and nothing is left to reduce the debt."
    },
    {
      "what": "Same debt and same 15%, payment of R$300 a month",
      "ends": "The debt falls, faster each month: R$850, R$677.50, about R$479, about R$251, then zero with a smaller fifth payment of about R$289. Total paid: about R$1,489.",
      "why": "In the first month R$150 covers the interest and the other R$150 reduces the debt. A smaller debt creates less interest, so more of each next payment goes to the debt itself."
    },
    {
      "what": "Same debt of R$1,000 and the same R$150 a month that left it standing still, but the card debt was swapped for a cheaper loan at 5% a month (an example rate)",
      "ends": "Now the debt falls: R$900 after one month, R$795 after two, about R$685 after three. It ends in the ninth month, with about R$1,247 paid in total.",
      "why": "At 5%, the first month's interest is R$50 instead of R$150. The same R$150 now covers the interest and leaves R$100 to reduce the debt. The payment didn't change; the interest it has to beat did.",
      "surprise": true
    }
  ],
  "tries": [
    {
      "get": "Puxe a bolinha “você paga” e faça a dívida cair o mais rápido",
      "right": "{debt:479}"
    },
    { "get": "Pague menos de R$ 300 e ainda faça a dívida cair", "right": "{debt:826}" }
  ]
}
```

```tsx
// Cause on top: the month's interest against the payment, on one scale. Effect below: the debt, month by month, against where it started.
const NAMES = 4,
  X0 = 92,
  PER_REAL = 0.5,
  RIGHT = 323;
const INTEREST_Y = 6,
  PAY_Y = 36,
  BAR = 18;
const GROUND = 208,
  TALL = 0.079,
  COLUMN = 48,
  FIRST = X0 + COLUMN / 2,
  PITCH = 61;
const PAYMENTS = [0, 100, 150, 200, 300];
const START_LINE = GROUND - 1000 * TALL;
const cents = (n) => Math.round(n * 100) / 100;
const rateOf = (s) => (s.loan ? 5 : 15);
const debtsOf = (s) => {
  const all = [1000];
  for (let i = 0; i < 3; i++) all.push(cents(all[i] + cents((all[i] * rateOf(s)) / 100) - s.pay));
  return all;
};
const money = (n) => {
  const half = Math.abs(n - Math.floor(n) - 0.5) < 0.001;
  const whole = half ? Math.floor(n) : Math.round(n);
  const text =
    whole >= 1000
      ? `${Math.floor(whole / 1000)}.${String(whole % 1000).padStart(3, "0")}`
      : String(whole);
  return half ? `${text},50` : text;
};
const endOf = (s) =>
  s.loan ? (s.pay === 150 ? 9 : 0) : s.pay === 200 ? 10 : s.pay === 300 ? 5 : 0;
const wordOf = (s) => {
  const last = debtsOf(s)[3];
  return last > 1000 ? (s.pay === 0 ? "dispara" : "cresce") : last === 1000 ? "parada" : "cai";
};
tool({
  start: { pay: 0, loan: false, step: 0 },
  tries: [
    { pay: 100, loan: false, step: 0 },
    { pay: 150, loan: false, step: 0 },
  ],
  cases: [
    { pay: 0, loan: false, step: 0 },
    { pay: 100, loan: false, step: 0 },
    { pay: 150, loan: false, step: 0 },
    { pay: 300, loan: false, step: 0 },
    { pay: 150, loan: true, step: 0 },
  ],
  moves: (s) =>
    s.loan
      ? []
      : [
          {
            id: "pay",
            says: "Quanto pagar por mês",
            stops: PAYMENTS.map((pay) => ({
              to: { ...s, pay, step: 0 },
              says: `R$ ${pay} por mês`,
            })),
          },
        ],
  act: {
    label: "Passar 3 meses",
    film: () => [
      { ms: 600, step: 1, sound: "pop" },
      { ms: 700, step: 2, sound: "click" },
      { ms: 500, step: 3, sound: "pop" },
      { ms: 600, step: 4, sound: "click" },
      { ms: 500, step: 5, sound: "pop" },
      { ms: 700, step: 6, sound: "ding" },
    ],
  },
  result: (s) => ({
    debt: s.step === 6 ? money(debtsOf(s)[3]) : "?",
    goes: s.step === 6 ? wordOf(s) : "?",
  }),
  says: (s) => {
    const first = `Dívida de R$ 1.000, juros de ${rateOf(s)}% ao mês (R$ ${rateOf(s) * 10} no primeiro mês) e pagamento de R$ ${s.pay} por mês`;
    return s.step === 6
      ? `${first}: depois de 3 meses, a dívida é de R$ ${money(debtsOf(s)[3])}.`
      : `${first}.`;
  },
  draw: (s) => {
    const debts = debtsOf(s);
    const interest = rateOf(s) * 10;
    const done = s.step === 6;
    const month = Math.ceil(s.step / 2);
    const adding = s.step % 2 === 1;
    const limit = X0 + interest * PER_REAL;
    const paid = X0 + s.pay * PER_REAL;
    const last = debts[3];
    const end = endOf(s);
    const resultColor =
      last > 1000
        ? "fill-viz-highlight-text"
        : last < 1000
          ? "fill-viz-accent-text"
          : "fill-foreground";
    const Column = ({ i }) => {
      const x = FIRST + i * PITCH;
      const left = x - COLUMN / 2;
      const name = i === 0 ? "hoje" : `mês ${i}`;
      const known = i <= month;
      const half = adding && i === month;
      const level = half ? cents(debts[i] + s.pay) : debts[i];
      const gray = Math.min(half ? debts[i - 1] : level, 1000);
      const top = GROUND - level * TALL;
      const grayTop = GROUND - gray * TALL;
      const highest = Math.min(top, START_LINE);
      const final = done && i === 3;
      return (
        <g id={`month-${i}`}>
          {known ? (
            <>
              {level < 1000 && (
                <rect
                  className="fill-viz-accent-soft stroke-viz-accent"
                  height={(1000 - level) * TALL}
                  id={`gone-${i}`}
                  strokeDasharray="3 3"
                  strokeWidth={1.5}
                  width={COLUMN - 1.5}
                  x={left + 0.75}
                  y={START_LINE}
                />
              )}
              <rect
                className="fill-muted-foreground/40"
                height={gray * TALL}
                id={`debt-${i}`}
                width={COLUMN}
                x={left}
                y={grayTop}
              />
              {level > gray && (
                <rect
                  className="fill-viz-highlight"
                  height={(level - gray) * TALL}
                  id={`extra-${i}`}
                  width={COLUMN}
                  x={left}
                  y={top}
                />
              )}
              {!half && (
                <text
                  className={cn(
                    "tabular-nums",
                    final ? "text-lg font-bold" : "text-[13px] font-semibold",
                    final ? resultColor : "fill-foreground",
                  )}
                  id={`value-${i}`}
                  textAnchor="middle"
                  x={x}
                  y={highest - 7}
                >
                  {i === 0 ? "R$ 1.000" : money(debts[i])}
                </text>
              )}
            </>
          ) : (
            <text
              className="fill-muted-foreground text-base font-semibold"
              textAnchor="middle"
              x={x}
              y={GROUND - 34}
            >
              ?
            </text>
          )}
          <text
            className="fill-muted-foreground text-[13px]"
            textAnchor="middle"
            x={x}
            y={GROUND + 17}
          >
            {name}
          </text>
        </g>
      );
    };
    return (
      <svg className="block w-full" viewBox="0 0 329 230">
        <text
          className="fill-viz-highlight-text text-sm font-semibold"
          x={NAMES}
          y={INTEREST_Y + 14}
        >
          juros {rateOf(s)}%
        </text>
        {s.loan && (
          <rect
            className="stroke-viz-highlight fill-none"
            height={BAR - 2}
            id="interest-before"
            rx={3}
            strokeDasharray="3 3"
            strokeWidth={1.5}
            width={100 * PER_REAL}
            x={limit}
            y={INTEREST_Y + 1}
          />
        )}
        <rect
          className="fill-viz-highlight"
          height={BAR}
          id="interest"
          rx={3}
          width={interest * PER_REAL}
          x={X0}
          y={INTEREST_Y}
        />
        <text
          className="fill-muted-foreground text-xs"
          x={X0 + 150 * PER_REAL + 10}
          y={INTEREST_Y + 13}
        >
          no mês 1
        </text>
        <text
          className="fill-viz-highlight-text text-sm font-semibold tabular-nums"
          textAnchor="end"
          x={RIGHT}
          y={INTEREST_Y + 14}
        >
          R$ {interest}
        </text>

        <text className="fill-viz-accent-text text-sm font-semibold" x={NAMES} y={PAY_Y + 14}>
          você paga
        </text>
        <path
          className="stroke-border"
          d={`M${X0} ${PAY_Y + BAR / 2} H${X0 + 300 * PER_REAL}`}
          strokeLinecap="round"
          strokeWidth={3}
        />
        {s.pay < interest && (
          <rect
            className="fill-viz-highlight-soft stroke-viz-highlight"
            height={BAR - 2}
            id="missing"
            strokeDasharray="3 3"
            strokeWidth={1.5}
            width={limit - paid}
            x={paid}
            y={PAY_Y + 1}
          />
        )}
        <rect
          className="fill-viz-accent"
          height={BAR}
          id="paid"
          rx={3}
          width={s.pay * PER_REAL}
          x={X0}
          y={PAY_Y}
        />
        <path
          className="stroke-foreground"
          d={`M${limit} ${INTEREST_Y - 4} V${PAY_Y + BAR + 6}`}
          id="limit"
          strokeDasharray="3 3"
          strokeWidth={1.5}
        />
        <g id="pay">
          <rect fill="transparent" height={44} width={44} x={paid - 22} y={PAY_Y + BAR / 2 - 22} />
          <circle
            className="fill-viz-accent stroke-background"
            cx={paid}
            cy={PAY_Y + BAR / 2}
            r={10}
            strokeWidth={2.5}
          />
        </g>
        <text
          className="fill-viz-accent-text text-sm font-semibold tabular-nums"
          textAnchor="end"
          x={RIGHT}
          y={PAY_Y + 14}
        >
          R$ {s.pay}
        </text>

        <text className="fill-foreground text-sm font-semibold" x={NAMES} y={92}>
          dívida
        </text>
        <text className="fill-muted-foreground text-xs" id="kind" x={NAMES} y={108}>
          {s.loan ? "empréstimo" : "do cartão"}
        </text>
        <Picture name={s.loan ? "hand coin" : "credit card"} size={36} x={NAMES + 18} y={132} />
        {[0, 1, 2, 3].map((i) => (
          <Column i={i} key={i} />
        ))}
        <path
          className="stroke-foreground/60"
          d={`M${X0} ${START_LINE} H${RIGHT}`}
          strokeDasharray="4 4"
          strokeWidth={1.5}
        />
        <path
          className="stroke-muted-foreground"
          d={`M${X0} ${GROUND} H${RIGHT}`}
          strokeLinecap="round"
          strokeWidth={2}
        />
        {done && (
          <text className={cn("text-lg font-bold", resultColor)} id="goes" x={NAMES} y={171}>
            {wordOf(s)}
          </text>
        )}
        {done && end > 0 && (
          <g id="end">
            <text className="fill-muted-foreground text-xs" x={NAMES} y={190}>
              zera no
            </text>
            <text className="fill-muted-foreground text-xs" x={NAMES} y={208}>
              mês {end}
            </text>
          </g>
        )}
      </svg>
    );
  },
});
```

---

## Asked

- TITLE: O que é impedimento
- SUBJECT: Futebol
- LEARNER: watches games with friends, never understood why some goals don’t count
- GOAL: tell when a player is offside and when they aren’t

## Answered

```json
{
  "difference": "A diferença está na faixa entre duas linhas no instante do passe: a do último defensor e a do atacante. Atrás da linha é teal, na mesma linha as duas viram uma só, e à frente é âmbar. Escolhi um diagrama meu: o campo visto de cima, com as distâncias em escala, 7 px por metro. O artista desenha só os jogadores e a bola.",
  "idea": "A player is offside if, at the instant a teammate passes the ball to them, they are closer to the opponents' goal than both the ball and the last defender, with only the goalkeeper left ahead.",
  "facts": [
    "What counts is where the player is at the instant the teammate plays the ball, not where they are when they receive it.",
    "In the usual scene, the goalkeeper is near the goal and one defender is the next closest to it. The attacker is compared with that defender.",
    "The exact rule says 'second-last opponent': the goalkeeper normally counts as the last one, so the second-last is usually the last defender.",
    "Being exactly level with that defender is not offside.",
    "A player is only in an offside position if they are in the opponents' half and also ahead of the ball.",
    "Any part of the head, body or feet can put a player offside. Hands and arms don't count.",
    "Standing in an offside position is not punished by itself. It is punished when the player takes part in the play, for example by receiving the pass."
  ],
  "names": [
    "impedimento: receber o passe estando adiantado no instante em que a bola saiu",
    "mesma linha: atacante e defensor à mesma distância do gol; não é impedimento",
    "penúltimo adversário: quase sempre o último defensor, porque o goleiro também conta"
  ],
  "cases": [
    {
      "what": "The goalkeeper is on the goal line. The last defender is 20 m from the goal line. A teammate has the ball 35 m from it. When the pass leaves, the striker is 25 m from the goal line, so the defender is closer to the goal than he is. He receives the ball there, then goes on to score.",
      "ends": "Not offside. The goal counts.",
      "why": "When the pass left, both the defender and the goalkeeper were between the striker and the goal line. He had no head start."
    },
    {
      "what": "Same scene, same pass, but when the ball leaves the striker is 20 m from the goal line, exactly level with the last defender. He receives it there and scores.",
      "ends": "Not offside. The goal counts.",
      "why": "Level is allowed. To be offside he has to be closer to the goal line than the defender, and here they are at the same distance."
    },
    {
      "what": "Same scene, same pass, but when the ball leaves the striker is 17 m from the goal line, 3 m beyond the last defender. He receives it there and scores.",
      "ends": "Offside. The goal doesn't count, and the other team gets a free kick.",
      "why": "When the pass left, he was ahead of the ball and of the last defender, with only the goalkeeper between him and the goal line. That is the head start the rule forbids."
    },
    {
      "what": "Same scene. When the pass leaves, the striker is level with the last defender, 20 m from the goal line. While the ball is travelling he sprints past the defender, and he receives it 12 m from the goal line, alone in front of the goalkeeper. He scores.",
      "ends": "Not offside. The goal counts, even though he is 8 m beyond the defender when he gets the ball.",
      "why": "The position is judged like a photo taken the instant the pass leaves, and in that photo he was level. He got ahead by running afterwards, which is allowed.",
      "surprise": true
    }
  ],
  "tries": [
    {
      "get": "Arraste o atacante pra um lugar em que o gol valha e faça o passe",
      "right": "{offside:false}"
    },
    {
      "get": "Arraste o atacante até o lugar mais perto da linha que já dá impedimento",
      "right": "{ahead:1}"
    },
    {
      "get": "Arraste o atacante pra ele correr, receber na frente e o gol valer",
      "right": "{offside:false}"
    }
  ]
}
```

```tsx
const GOAL = 292,
  M = 7,
  TOP = 24,
  BOTTOM = 176,
  FEET = 164,
  BACK = 92,
  NET = [48, 144],
  MAN = 56;
const px = (m) => GOAL - m * M;
const LINE = px(20),
  BALL = px(35),
  RECEIVED = 12;
const STOPS = [25, 22, 20, 19, 17];
const gap = (at) =>
  at === 20 ? "mesma linha" : at > 20 ? `${at - 20} m atrás` : `${20 - at} m à frente`;
const Man = ({ id, name, x, feet, dot, faded }) => (
  <g id={id} transform={`translate(${x} ${feet})`}>
    <g className={faded ? "opacity-40" : ""}>
      <Picture name={name} size={MAN} x={-3} y={-MAN / 2 - 3} />
    </g>
    {dot && <circle className={dot} cx={0} cy={0} r={5} />}
  </g>
);
tool({
  start: { at: 25, run: false, passed: false, ran: false, ball: "feet", done: false },
  tries: [
    { at: 17, run: false },
    { at: 22, run: false },
    { at: 19, run: true },
  ],
  cases: [
    { at: 25, run: false },
    { at: 20, run: false },
    { at: 17, run: false },
    { at: 20, run: true },
  ],
  pictures: {
    "teal footballer":
      "footballer in teal shirt, standing facing right, arms at the sides, no ball",
    "purple footballer":
      "footballer in purple shirt, standing facing left, arms at the sides, no ball",
    "purple goalkeeper": "goalkeeper in purple shirt, big white gloves, standing facing left",
    "soccer ball": "classic soccer ball",
  },
  moves: (s) => [
    {
      id: "striker",
      says: "Escolher onde o atacante está no passe",
      stops: STOPS.map((at) => ({
        says: `A ${at} m do gol`,
        to: { ...s, at, passed: false, ran: false, ball: "feet", done: false },
      })),
    },
  ],
  act: {
    label: "Fazer o passe",
    film: (s) => [
      { ms: 500, passed: true, sound: "click" },
      { ms: 1100, ball: "striker", ran: s.run, sound: "pop" },
      { ms: 700, ball: "goal" },
      { ms: 400, done: true, sound: s.at < 20 ? "dong" : "ding" },
    ],
  },
  result: (s) => ({ offside: s.at < 20, ahead: 20 - s.at, ranAfter: s.run }),
  says: (s) => {
    const where =
      s.at === 20 ? "na mesma linha do último defensor" : `${gap(s.at)} do último defensor`;
    if (!s.passed) return `O atacante está ${where}, e a bola ainda está com o colega.`;
    const ran = s.ran ? " Depois ele correu e recebeu a 12 m do gol." : "";
    return `No instante do passe, o atacante estava ${where}.${ran}${s.done ? (s.at < 20 ? " Impedimento: o gol não vale." : " O gol valeu.") : ""}`;
  },
  draw: (s) => {
    const off = s.at < 20,
      level = s.at === 20;
    const mark = px(s.at),
      now = s.ran ? px(RECEIVED) : mark;
    const ball =
      s.ball === "feet" ? [BALL, FEET] : s.ball === "striker" ? [now - 12, FEET] : [308, 130];
    const late = s.passed && off;
    const dot = late ? "fill-viz-highlight" : "fill-viz-accent";
    const word = late ? "fill-viz-highlight-text" : "fill-viz-accent-text";
    const tip = now - 14;
    return (
      <svg className="block w-full" viewBox="0 0 329 216">
        {s.passed && !level && (
          <rect
            className={off ? "fill-viz-highlight-soft" : "fill-viz-accent-soft"}
            height={BOTTOM - TOP}
            id="gap"
            width={Math.abs(mark - LINE)}
            x={Math.min(mark, LINE)}
            y={TOP}
          />
        )}
        <path
          className="stroke-border fill-none"
          d={`M8 ${TOP} H${GOAL} V${BOTTOM} H8 M${GOAL} 36 H${px(5.5)} V156 H${GOAL}`}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
        />
        <path
          className="stroke-muted-foreground/40 fill-none"
          d={`M299 ${NET[0]} V${NET[1]} M306 ${NET[0]} V${NET[1]} M313 ${NET[0]} V${NET[1]} M${GOAL} 60 H320 M${GOAL} 72 H320 M${GOAL} 84 H320 M${GOAL} 96 H320 M${GOAL} 108 H320 M${GOAL} 120 H320 M${GOAL} 132 H320`}
          strokeWidth={1}
        />
        <path
          className="stroke-foreground/70 fill-none"
          d={`M${GOAL} ${NET[0]} H320 V${NET[1]} H${GOAL}`}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={3}
        />

        <path
          className="stroke-viz-secondary"
          d={`M${LINE} ${TOP} V${BOTTOM}`}
          id="line"
          strokeDasharray={s.passed ? undefined : "4 5"}
          strokeLinecap="round"
          strokeWidth={s.passed ? 3 : 2}
        />
        {s.passed && (
          <path
            className={off ? "stroke-viz-highlight" : "stroke-viz-accent"}
            d={`M${mark} ${level ? BACK : TOP} V${BOTTOM}`}
            id="mine"
            strokeLinecap="round"
            strokeWidth={level ? 4 : 3}
          />
        )}

        {s.ball !== "feet" && (
          <path
            className="stroke-muted-foreground/70 fill-none"
            d={`M${BALL + 10} ${FEET} H${now - 12}${s.ball === "goal" ? ` M${now + 10} ${FEET - 3} L298 133` : ""}`}
            strokeDasharray="2 5"
            strokeLinecap="round"
            strokeWidth={2}
          />
        )}
        {s.passed && s.ball !== "feet" && (
          <circle
            className="stroke-muted-foreground fill-none"
            cx={BALL}
            cy={FEET}
            r={7}
            strokeDasharray="3 3"
            strokeWidth={1.5}
          />
        )}

        <Man feet={FEET} id="passer" name="teal footballer" x={BALL - 17} />
        <Man dot="fill-viz-secondary" feet={BACK} id="defender" name="purple footballer" x={LINE} />
        <Man feet={BACK} id="keeper" name="purple goalkeeper" x={GOAL - 10} />
        {s.ran && <Man dot={dot} feet={FEET} id="then" name="teal footballer" x={mark} />}
        {s.ran && (
          <path
            className="stroke-viz-accent fill-none"
            d={`M${mark + 14} 136 H${tip} M${tip - 5} 131 L${tip} 136 L${tip - 5} 141`}
            id="run"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={3}
          />
        )}
        <Man
          dot={s.ran ? "fill-muted-foreground" : dot}
          faded={s.ran && s.done}
          feet={FEET}
          id="striker"
          name="teal footballer"
          x={now}
        />
        <g id="ball" transform={`translate(${ball[0]} ${ball[1]})`}>
          <Picture
            faded={s.done && off}
            gray={s.done && off}
            name="soccer ball"
            size={16}
            x={0}
            y={0}
          />
        </g>

        <text
          className="fill-viz-secondary-text text-[13px] font-semibold"
          textAnchor="middle"
          x={LINE}
          y={15}
        >
          último defensor
        </text>
        <text
          className="fill-muted-foreground text-[13px]"
          textAnchor="middle"
          x={GOAL - 10}
          y={15}
        >
          goleiro
        </text>
        <g id="name" transform={`translate(${mark} 0)`}>
          <text
            className={
              s.passed
                ? "fill-muted-foreground text-[13px]"
                : "fill-viz-accent-text text-[13px] font-semibold"
            }
            textAnchor="middle"
            x={0}
            y={193}
          >
            {s.passed ? "no passe" : "atacante"}
          </text>
          {s.passed && (
            <text className={`${word} text-sm font-bold`} textAnchor="middle" x={0} y={210}>
              {gap(s.at)}
            </text>
          )}
        </g>
        {s.ran && (
          <text
            className="fill-muted-foreground text-[13px]"
            id="after"
            textAnchor="middle"
            x={now}
            y={100}
          >
            depois
          </text>
        )}
        {s.done && (
          <StampAt id="ends" tone={off ? "highlight" : "accent"} x={67} y={62}>
            {off ? "impedimento" : "é gol"}
          </StampAt>
        )}
      </svg>
    );
  },
});
```
