import generated from "./generated/index.json";

export type BaseMapRegionIndex = {
  id: string;
  name: string;
  assignable: boolean;
  aliases: readonly string[];
  box: { x: number; y: number; width: number; height: number };
};
export type BaseMapIndex = {
  maxZoom: number;
  width: number;
  height: number;
  regions: readonly BaseMapRegionIndex[];
};
export const baseMapIndex: Readonly<Record<string, BaseMapIndex>> = generated;
