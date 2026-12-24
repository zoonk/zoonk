import "server-only";
import { API_URL } from "@zoonk/utils/url";
import { type SendingChannel } from "../plan-delivery";
import { type Channel } from "./channel";
import { emailChannel } from "./email";
import { openTexts } from "./text";
import { openWhatsApp } from "./whatsapp";

/** The API route Twilio calls. */
const TEXT_EVENTS_PATH = "/messages/text";

/** Where Twilio reports, which its signature covers, so it's written the same way in both places. */
export function getTextEventsUrl(): string {
  return `${API_URL}${TEXT_EVENTS_PATH}`;
}

function openTextChannel(): Channel | null {
  const {
    TWILIO_ACCOUNT_SID: accountSid,
    TWILIO_AUTH_TOKEN: authToken,
    TWILIO_MESSAGING_SERVICE_SID: messagingServiceSid,
  } = process.env;

  return accountSid && authToken && messagingServiceSid
    ? openTexts({ accountSid, authToken, messagingServiceSid, reportUrl: getTextEventsUrl() })
    : null;
}

function openWhatsAppChannel(): Channel | null {
  const { WHATSAPP_ACCESS_TOKEN: accessToken, WHATSAPP_PHONE_NUMBER_ID: phoneNumberId } =
    process.env;

  return accessToken && phoneNumberId ? openWhatsApp({ accessToken, phoneNumberId }) : null;
}

/** The ways a message can go today. One whose account doesn't exist simply isn't there. */
export function openChannels(): ReadonlyMap<SendingChannel, Channel> {
  const channels = [emailChannel, openTextChannel(), openWhatsAppChannel()];
  return new Map(channels.flatMap((channel) => (channel ? [[channel.kind, channel]] : [])));
}
