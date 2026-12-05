import { KIT_PIECES, type KitPiece, getKitPiece } from "@/design-system/kit";
import { PREVIEW_DEVICES, readOption, readParam } from "../_utils/gallery-params";

type SearchParams = Record<string, string | string[] | undefined>;

export type KitDevice = (typeof PREVIEW_DEVICES)[number];

export type KitSelection = { device: KitDevice; piece: KitPiece; state: string };

export function parseKit(params: SearchParams): KitSelection | null {
  const piece = getKitPiece(readParam(params.piece)) ?? KIT_PIECES[0];
  const requested = readParam(params.state);
  const state = piece.states.find((option) => option.id === requested) ?? piece.states[0];

  return state
    ? { device: readOption(PREVIEW_DEVICES, params.device) ?? "phone", piece, state: state.id }
    : null;
}

export function kitHref({
  device,
  piece,
  state,
}: {
  device: KitDevice;
  piece: string;
  state?: string;
}) {
  const query = new URLSearchParams({ device, piece, ...(state ? { state } : {}) });
  return `/kit?${query.toString()}`;
}

export function kitShowHref({ piece, state }: { piece: string; state: string }) {
  return `/kit/show?${new URLSearchParams({ piece, state }).toString()}`;
}
