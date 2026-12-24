-- CreateIndex
CREATE INDEX CONCURRENTLY "content_fixes_status_decided_at_idx" ON "content_fixes"("status", "decided_at");
