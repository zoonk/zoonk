import { type World } from "./base.mts";
import { rowlife } from "./rowlife.mts";
export const rowlifebr = (world: World) => rowlife(world, { country: "BR" });
