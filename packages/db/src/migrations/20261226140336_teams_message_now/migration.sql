ALTER TABLE "teams_messages" ADD COLUMN "at_any_hour" boolean DEFAULT false NOT NULL;
ALTER TABLE "teams_messages" ADD COLUMN "invite_digest" text;
CREATE UNIQUE INDEX "teams_messages_invite_digest_key" ON "teams_messages" ("invite_digest");