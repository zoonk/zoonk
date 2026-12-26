import { type TestCase } from "@/lib/types";
import { type IconCandidate, type IconMatchParams } from "@zoonk/ai/tasks/icons/icon-match";

export type IconMatchExpected = { reuse: (string | null)[] };

type IconMatchInput = Pick<IconMatchParams, "needs">;

function icon(id: string, name: string, tags: string[]): IconCandidate {
  return { id, name, tags };
}

const SCALE = icon("lib-scale", "balance scale", ["justice", "scales", "weigh"]);

const PIGGY = icon("lib-piggy", "piggy bank", ["savings", "coin", "save"]);

const COIN = icon("lib-coin", "coin", ["money", "cent"]);

const COINS = icon("lib-coins", "stack of coins", ["money", "savings"]);

const DROP = icon("lib-drop", "water drop", ["water", "liquid", "rain"]);

const BUILDING = icon("lib-building", "office building", ["company", "business"]);

const HOUSE = icon("lib-house", "house", ["home", "family"]);

const BULB = icon("lib-bulb", "light bulb", ["idea", "electricity", "lamp"]);

const METER = icon("lib-meter", "electricity meter", ["power", "utility bill", "energy"]);

const LEAF = icon("lib-leaf", "green leaf", ["plant", "nature"]);

const TREE = icon("lib-tree", "tree", ["plant", "forest"]);

const MAGNET = icon("lib-magnet", "horseshoe magnet", ["magnetism", "attract"]);

const COMPASS = icon("lib-compass", "compass", ["navigation", "direction finder", "bearing"]);
const SET_SQUARE = icon("lib-set-square", "set square", ["triangle ruler", "geometry"]);
const TANK = icon("lib-tank", "tank", ["armored vehicle", "military vehicle", "war machine"]);
const WATER_TANK = icon("lib-water-tank", "water tank", ["tank", "water storage", "container"]);
const TICKET = icon("lib-ticket", "ticket", ["admission", "stub", "event ticket"]);

const TRAFFIC_TICKET = icon("lib-traffic-ticket", "traffic ticket", [
  "citation",
  "parking ticket",
  "fine notice",
]);

const KEY = icon("lib-key", "key", ["keys", "access", "object"]);
const KEYHOLE = icon("lib-keyhole", "keyhole", ["lock", "opening"]);

function need(name: string, searchWords: string[]) {
  return { name, searchWords };
}

export const TEST_CASES: TestCase<IconMatchExpected, IconMatchInput>[] = [
  {
    expected: { reuse: ["lib-scale", null, "lib-drop"] },
    id: "en-same-thing-other-name",
    language: "en",
    userInput: {
      needs: [
        {
          candidates: [SCALE, BUILDING],
          need: need("scales of justice", ["law", "justice"]),
          usedFor: "a screen: a judge must weigh both sides before deciding",
        },
        {
          candidates: [PIGGY, COINS],
          need: need("savings jar", ["savings", "jar"]),
          usedFor: "a screen: Maya keeps her spare change in a jar on the shelf",
        },
        {
          candidates: [DROP],
          need: need("water droplet", ["water", "drop"]),
          usedFor: "the lesson map's idea: water moves up from the roots",
        },
      ],
    },
  },
  {
    expected: { reuse: [null, null, "lib-coins"] },
    id: "en-part-variant-or-generic",
    language: "en",
    userInput: {
      needs: [
        {
          candidates: [COIN, PIGGY],
          need: need("stack of coins", ["money", "coins"]),
          usedFor: "a screen: the interest piles up year after year",
        },
        {
          candidates: [BUILDING, HOUSE],
          need: need("city hall", ["government", "town hall", "building"]),
          usedFor: "a screen: the mayor's office sets the local tax",
        },
        {
          candidates: [COINS, COIN],
          need: need("pile of coins", ["money", "savings"]),
          usedFor: "a screen: everything the business keeps adds up",
        },
      ],
    },
  },
  {
    expected: { reuse: ["lib-meter", null] },
    id: "pt-conta-de-luz",
    language: "pt",
    userInput: {
      needs: [
        {
          candidates: [BULB, METER],
          need: need("electric meter", ["electricity", "power", "utility"]),
          usedFor:
            "a screen: Você gasta R$ 150,00 para pagar a luz de casa, um serviço necessário.",
        },
        {
          candidates: [BULB],
          need: need("power outlet", ["socket", "plug", "electricity"]),
          usedFor: "a screen: A tomada fornece energia para a geladeira da cozinha.",
        },
      ],
    },
  },
  {
    expected: { reuse: [null, "lib-tree", null] },
    id: "pt-plantas-e-imas",
    language: "pt",
    userInput: {
      needs: [
        {
          candidates: [LEAF, TREE],
          need: need("cactus", ["plant", "desert"]),
          usedFor: "a screen: O cacto guarda água no caule para aguentar a seca.",
        },
        {
          candidates: [TREE, LEAF],
          need: need("tree", ["plant", "forest"]),
          usedFor: "the lesson map's idea: As árvores tiram carbono do ar.",
        },
        {
          candidates: [MAGNET],
          need: need("compass", ["north", "navigation", "magnet"]),
          usedFor: "a screen: A agulha da bússola aponta para o norte magnético.",
        },
      ],
    },
  },
  {
    expected: { reuse: [null, "lib-water-tank"] },
    id: "en-same-word-other-meaning",
    language: "en",
    origin: "production",
    userInput: {
      needs: [
        {
          candidates: [COMPASS, SET_SQUARE],
          need: need("compass", ["drawing compass", "geometry", "circle"]),
          usedFor:
            "the lesson map's idea: A vector shape is saved as instructions, so it's redrawn.",
        },
        {
          candidates: [TANK, WATER_TANK],
          need: need("tank", ["water tank", "storage tank", "container"]),
          usedFor: "a screen: The program works out how many liters are left.",
        },
      ],
    },
  },
  {
    expected: { reuse: ["lib-traffic-ticket", "lib-key", "lib-compass"] },
    id: "pt-mesma-palavra",
    language: "pt",
    origin: "production",
    userInput: {
      needs: [
        {
          candidates: [TICKET, TRAFFIC_TICKET],
          need: need("ticket", ["fine", "citation", "penalty notice"]),
          usedFor: "a screen: O fiscal aplica a multa depois de verificar a infração.",
        },
        {
          candidates: [KEY, KEYHOLE],
          need: need("key", ["code", "access", "lock"]),
          usedFor: "the lesson map's idea: Uma tabela hash aplica uma regra à chave procurada.",
        },
        {
          candidates: [COMPASS],
          need: need("compass", ["navigation", "direction", "compass rose"]),
          usedFor:
            "the lesson map's idea: A componente horizontal da sustentação aponta para dentro.",
        },
      ],
    },
  },
];
