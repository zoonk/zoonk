import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { addAttachment, createAttachmentUpload } from "../attachments/add-attachment";
import { attachFromAddress } from "../attachments/attach-from-address";
import {
  type Attachment,
  type AttachmentProblem,
  attachmentSchema,
  attachmentUploadSchema,
} from "../attachments/contract";
import { askForPictures } from "../attachments/picture-ask";
import { type CapabilityRefusal, defineCapability } from "./define-capability";

const MAX_ASKED = 10;
const MAX_SHOWS = 200;

const PROBLEMS: Record<AttachmentProblem | "invalid" | "limited" | "unreachable", string> = {
  clipTooLong: "A clip is 10 seconds and 8 MB at most. Keep the few seconds where it happens.",
  clipTrimmed:
    "The part you cut is still inside this clip, and people could see it. Encode it again, such as with ffmpeg -i in.mp4 -an -c:v libx264 out.mp4, and send that one.",
  clipUnreadable: "Send the clip as an MP4 with H.264, or a WebM with VP8 or VP9.",
  invalid: "That file isn't here. Send it again, then add it within a day.",
  limited: "This company sent as many pictures as it can in a day. Try again tomorrow.",
  pictureNotFromClip:
    "The still isn't the clip's shape. Take it from the clip itself, one whole frame.",
  tooSmall: "This picture is too small to read on a phone. Take it again, at 3x if it's a screen.",
  unreachable:
    "Nothing opened at that address. It has to be https, open without a login, and the picture itself, not a page that shows it.",
  unreadable: "Send a still picture: JPEG, PNG or WebP.",
};

const pictureSchema = z.object({
  expiresAt: z.iso
    .datetime()
    .nullable()
    .meta({ description: "Deleted then, unless a suggestion takes it" }),
  height: z.int(),
  id: uuidSchema().meta({ description: "What a screen takes: attachment: { id, alt }" }),
  isClip: z.boolean(),
  width: z.int(),
});

function toPicture({ clip, expiresAt, height, id, width }: Attachment) {
  return { expiresAt: expiresAt?.toISOString() ?? null, height, id, isClip: clip !== null, width };
}

function refuse(status: string): CapabilityRefusal {
  const problem = Object.entries(PROBLEMS).find(([name]) => name === status)?.[1];
  return { message: problem ?? PROBLEMS.invalid, status: "invalid" };
}

export const attachPicture = defineCapability({
  command: "attach",
  description:
    "Keeps a real picture of the company's product, for a lesson's screen to take by the id it answers. Send the https address of a picture that opens without a login, or a picture from this chat. Only the company's team sees it until a lesson with it is approved. With files on a computer, `npx zoonk brand upload shot.png` does the same, clips included. When you can't reach the picture, use ask_for_pictures.",
  effect: "propose",
  /** ChatGPT fills this one with a file of the chat: https://developers.openai.com/plugins/reference */
  fileInputs: ["file"],
  input: z.strictObject({
    file: z
      .object({
        download_url: z.string(),
        file_id: z.string(),
        file_name: z.string().optional(),
        mime_type: z.string().optional(),
      })
      .optional()
      .meta({ description: "A picture of this chat, when the app fills it in" }),
    url: z.string().optional().meta({ description: "The picture's own https address" }),
  }),
  method: "POST",
  name: "attach_picture",
  open: true,
  output: pictureSchema,
  path: "/pictures/from-address",
  reachesOut: true,
  role: "member",
  run: async (actor, { file, url }) => {
    const address = file?.download_url ?? url;

    if (!address) {
      return { message: "Send url or file.", status: "invalid" };
    }

    const added = await attachFromAddress(actor, address);
    return "status" in added ? refuse(added.status) : { data: toPicture(added), status: "ok" };
  },
  summary: "Keep a picture at an address, for a lesson",
  title: "Attach a picture",
});

export const askForPicturesTool = defineCapability({
  command: "pictures ask",
  description:
    "For pictures you can't take or send yourself: answers a page where the person adds them from their phone or computer, clips included, and the id each one will have. Say what each has to show, as you'd tell someone taking it. Give them the link, write the lesson with those ids meanwhile, and once they say they're done, check_changes tells you if one is missing.",
  effect: "propose",
  input: z.strictObject({
    pictures: z
      .array(z.string().trim().min(1).max(MAX_SHOWS))
      .min(1)
      .max(MAX_ASKED)
      .meta({
        description:
          "What each has to show, in order: “The Invoices list, right after you press Send”",
      }),
  }),
  method: "POST",
  name: "ask_for_pictures",
  open: true,
  output: z.object({
    addAt: z.url().meta({ description: "Give this to the person: it's where they add them" }),
    expiresAt: z.iso.datetime(),
    pictures: z.array(z.object({ id: uuidSchema(), shows: z.string() })),
  }),
  path: "/pictures/asks",
  role: "member",
  run: async (actor, { pictures }) => {
    const { expiresAt, ...ask } = await askForPictures(actor, pictures);
    return { data: { ...ask, expiresAt: expiresAt.toISOString() }, status: "ok" };
  },
  summary: "A page where someone adds the pictures a lesson needs",
  title: "Ask for pictures",
});

export const createPictureUpload = defineCapability({
  command: "",
  description:
    "A place for one picture or clip, which `PUT` sends straight to private storage with these headers, within 15 minutes. Then add it with `POST /pictures`.",
  effect: "propose",
  input: attachmentUploadSchema,
  method: "POST",
  name: "create_picture_upload",
  open: true,
  output: z.object({
    headers: z.record(z.string(), z.string()),
    pathname: z.string().meta({ description: "What names the file when it's added" }),
    url: z.url(),
  }),
  path: "/pictures/uploads",
  role: "member",
  run: async ({ organizationId }, input) => {
    const answer = await createAttachmentUpload({ input, organizationId });
    return "upload" in answer ? { data: answer.upload, status: "ok" } : refuse(answer.status);
  },
  summary: "A place to send a picture to",
  title: "Send a picture",
});

export const addPicture = defineCapability({
  command: "",
  description:
    "Keeps a picture that was sent, or a clip with one of its own frames as the picture, for a lesson's screen to take by the id it answers.",
  effect: "propose",
  input: attachmentSchema,
  method: "POST",
  name: "add_picture",
  open: true,
  output: pictureSchema,
  path: "/pictures",
  role: "member",
  run: async ({ organizationId }, input) => {
    const answer = await addAttachment({ input, organizationId });

    return "attachment" in answer
      ? { data: toPicture(answer.attachment), status: "ok" }
      : refuse(answer.status);
  },
  summary: "Keep a picture that was sent",
  title: "Add a picture",
});
