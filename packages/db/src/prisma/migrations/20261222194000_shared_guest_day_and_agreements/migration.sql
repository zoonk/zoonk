-- CreateTable
CREATE TABLE "brand_guest_shared_days" (
    "day" DATE NOT NULL,
    "spent_micros" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "brand_guest_shared_days_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "brand_handover_agreements" (
    "handover_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consented_at" TIMESTAMP(3),
    "followed_at" TIMESTAMP(3),
    "follow_agreed_at" TIMESTAMP(3),
    "news_seen_at" TIMESTAMP(3),

    CONSTRAINT "brand_handover_agreements_pkey" PRIMARY KEY ("handover_id","user_id")
);

-- CreateIndex
CREATE INDEX "brand_handover_agreements_user_id_idx" ON "brand_handover_agreements"("user_id");

-- AddForeignKey
ALTER TABLE "brand_handover_agreements" ADD CONSTRAINT "brand_handover_agreements_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "brand_handovers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handover_agreements" ADD CONSTRAINT "brand_handover_agreements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

