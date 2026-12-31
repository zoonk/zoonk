import "server-only";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type PageWriter } from "../profile/_utils/change-own-page";

/**
 * Call it in the transaction that lets others see the photo. The choice is saved at once, so whatever
 * they choose next stands, and the picture follows once it's checked. One that's ours already needs
 * nothing.
 */
export async function oweGooglePhoto({ tx, userId }: PageWriter): Promise<void> {
  await oweFollowUps({ db: tx, followUps: [{ input: {}, kind: "keepGooglePhoto" }], userId });
}
