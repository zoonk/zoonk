import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { IMAGE_CONTENT_TYPES, MAX_SOURCE_UPLOAD_BYTES } from "../../library/sources/source-limits";

const CLIP_CONTENT_TYPES = ["video/mp4", "video/webm"] as const;

export const ATTACHMENT_LIMITS = {
  clipBytes: 8_388_608,
  clipMs: 10_000,
  /** Twice what the widest screen of a lesson draws. */
  edge: 1600,
  /** A smaller picture blurs on a phone. */
  minEdge: 200,
  pictureBytes: MAX_SOURCE_UPLOAD_BYTES,
} as const;

/** What a file may be, by what it's sent as. */
export const ATTACHMENT_FILES: Readonly<
  Record<AttachmentContentType, { ending: string; maxBytes: number }>
> = {
  "image/jpeg": { ending: "jpg", maxBytes: ATTACHMENT_LIMITS.pictureBytes },
  "image/png": { ending: "png", maxBytes: ATTACHMENT_LIMITS.pictureBytes },
  "image/webp": { ending: "webp", maxBytes: ATTACHMENT_LIMITS.pictureBytes },
  "video/mp4": { ending: "mp4", maxBytes: ATTACHMENT_LIMITS.clipBytes },
  "video/webm": { ending: "webm", maxBytes: ATTACHMENT_LIMITS.clipBytes },
};

const contentTypeSchema = z.enum([...IMAGE_CONTENT_TYPES, ...CLIP_CONTENT_TYPES]);

type AttachmentContentType = z.infer<typeof contentTypeSchema>;

const MAX_PATHNAME = 500;
const pathnameSchema = z.string().min(1).max(MAX_PATHNAME);

export const attachmentUploadSchema = z.strictObject({
  contentType: contentTypeSchema.meta({
    description: "What the file is. A clip is an MP4 with H.264, or a WebM",
  }),
});

export const attachmentSchema = z.strictObject({
  clip: pathnameSchema
    .optional()
    .meta({
      description: "The `pathname` the same picture moving was sent to, 10 seconds at most",
    }),
  id: uuidSchema()
    .optional()
    .meta({
      description:
        "What it will go by, when a link asked for it. Sending it again finds the one it made",
    }),
  picture: pathnameSchema.meta({
    description: "The `pathname` the picture was sent to. For a clip, one of its own frames",
  }),
});

/** A real picture of the product, for a screen to take by its id. */
export type Attachment = {
  /** The same picture moving. */
  clip: { durationMs: number; url: string } | null;
  /** Deleted then, unless changes that use it wait or went live. */
  expiresAt: Date | null;
  height: number;
  id: string;
  url: string;
  width: number;
};

/** What's wrong with the files, for whoever sent them to fix. */
export type AttachmentProblem =
  /** Not a JPEG, PNG or WebP, one that moves, or one too large to open. */
  | "unreadable"
  | "tooSmall"
  /** Not an MP4 with H.264 nor a WebM with VP8 or VP9. */
  | "clipUnreadable"
  /** Past 10 seconds, or 8 MB. */
  | "clipTooLong"
  /** It was cut without being encoded again, so what was cut is still in the file. */
  | "clipTrimmed"
  /** The picture isn't the clip's shape, so it isn't one of its frames. */
  | "pictureNotFromClip";
