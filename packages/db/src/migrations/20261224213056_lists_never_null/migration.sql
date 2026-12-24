-- A list nobody wrote reads as an empty one. The default comes first, so the release still running
-- never writes a NULL between the backfill and the new rule.
UPDATE "brand_documents" SET "unread_pages" = '{}' WHERE "unread_pages" IS NULL;--> statement-breakpoint
ALTER TABLE "brand_documents" ALTER COLUMN "unread_pages" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "brand_sites" ALTER COLUMN "languages" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "brand_sites" SET "languages" = '{}' WHERE "languages" IS NULL;--> statement-breakpoint
UPDATE "brand_sites" SET "linked_sites" = '{}' WHERE "linked_sites" IS NULL;--> statement-breakpoint
ALTER TABLE "brand_sites" ALTER COLUMN "languages" SET NOT NULL, ALTER COLUMN "linked_sites" SET NOT NULL;--> statement-breakpoint
UPDATE "code_runs" SET "input" = '{}' WHERE "input" IS NULL;--> statement-breakpoint
ALTER TABLE "code_runs" ALTER COLUMN "input" SET NOT NULL;--> statement-breakpoint
UPDATE "content_fixes" SET "request_kept" = '{}' WHERE "request_kept" IS NULL;--> statement-breakpoint
ALTER TABLE "content_fixes" ALTER COLUMN "request_kept" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "device_codes" ALTER COLUMN "resources" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "device_codes" SET "resources" = '{}' WHERE "resources" IS NULL;--> statement-breakpoint
ALTER TABLE "device_codes" ALTER COLUMN "resources" SET NOT NULL;--> statement-breakpoint
UPDATE "goals" SET "curriculum_questions" = '{}' WHERE "curriculum_questions" IS NULL;--> statement-breakpoint
ALTER TABLE "goals" ALTER COLUMN "curriculum_questions" SET NOT NULL;--> statement-breakpoint
UPDATE "language_conversations" SET "objectives_met" = '{}' WHERE "objectives_met" IS NULL;--> statement-breakpoint
ALTER TABLE "language_conversations" ALTER COLUMN "objectives_met" SET NOT NULL;--> statement-breakpoint
UPDATE "learner_mind_maps" SET "source_ids" = '{}' WHERE "source_ids" IS NULL;--> statement-breakpoint
UPDATE "learner_mind_maps" SET "near_map_ids" = '{}' WHERE "near_map_ids" IS NULL;--> statement-breakpoint
ALTER TABLE "learner_mind_maps" ALTER COLUMN "source_ids" SET NOT NULL, ALTER COLUMN "near_map_ids" SET NOT NULL;--> statement-breakpoint
UPDATE "learner_sources" SET "organization_ids" = '{}' WHERE "organization_ids" IS NULL;--> statement-breakpoint
ALTER TABLE "learner_sources" ALTER COLUMN "organization_ids" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson_icons" ALTER COLUMN "tags" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "lesson_icons" SET "tags" = '{}' WHERE "tags" IS NULL;--> statement-breakpoint
ALTER TABLE "lesson_icons" ALTER COLUMN "tags" SET NOT NULL;--> statement-breakpoint
UPDATE "lesson_sentences" SET "other_sentence_orders" = '{}' WHERE "other_sentence_orders" IS NULL;--> statement-breakpoint
UPDATE "lesson_sentences" SET "other_translation_orders" = '{}' WHERE "other_translation_orders" IS NULL;--> statement-breakpoint
UPDATE "lesson_sentences" SET "distractors" = '{}' WHERE "distractors" IS NULL;--> statement-breakpoint
UPDATE "lesson_sentences" SET "translation_distractors" = '{}' WHERE "translation_distractors" IS NULL;--> statement-breakpoint
ALTER TABLE "lesson_sentences" ALTER COLUMN "other_sentence_orders" SET NOT NULL, ALTER COLUMN "other_translation_orders" SET NOT NULL, ALTER COLUMN "distractors" SET NOT NULL, ALTER COLUMN "translation_distractors" SET NOT NULL;--> statement-breakpoint
UPDATE "lesson_words" SET "distractors" = '{}' WHERE "distractors" IS NULL;--> statement-breakpoint
ALTER TABLE "lesson_words" ALTER COLUMN "distractors" SET NOT NULL;--> statement-breakpoint
UPDATE "library_chapters" SET "objectives" = '{}' WHERE "objectives" IS NULL;--> statement-breakpoint
ALTER TABLE "library_chapters" ALTER COLUMN "objectives" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "library_lesson_sources" ALTER COLUMN "articles" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "library_lesson_sources" SET "articles" = '{}' WHERE "articles" IS NULL;--> statement-breakpoint
UPDATE "library_lesson_sources" SET "search_terms" = '{}' WHERE "search_terms" IS NULL;--> statement-breakpoint
ALTER TABLE "library_lesson_sources" ALTER COLUMN "articles" SET NOT NULL, ALTER COLUMN "search_terms" SET NOT NULL;--> statement-breakpoint
UPDATE "library_lessons" SET "related_questions" = '{}' WHERE "related_questions" IS NULL;--> statement-breakpoint
ALTER TABLE "library_lessons" ALTER COLUMN "related_questions" SET NOT NULL;--> statement-breakpoint
UPDATE "members" SET "home_put_away" = '{}' WHERE "home_put_away" IS NULL;--> statement-breakpoint
ALTER TABLE "members" ALTER COLUMN "home_put_away" SET NOT NULL;--> statement-breakpoint
UPDATE "mistake_patterns" SET "mistake_ids" = '{}' WHERE "mistake_ids" IS NULL;--> statement-breakpoint
ALTER TABLE "mistake_patterns" ALTER COLUMN "mistake_ids" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "mistake_practice_rounds" ALTER COLUMN "mistake_ids" SET DEFAULT '{}'::uuid[];--> statement-breakpoint
UPDATE "mistake_practice_rounds" SET "mistake_ids" = '{}' WHERE "mistake_ids" IS NULL;--> statement-breakpoint
UPDATE "mistake_practice_rounds" SET "seen_lesson_ids" = '{}' WHERE "seen_lesson_ids" IS NULL;--> statement-breakpoint
ALTER TABLE "mistake_practice_rounds" ALTER COLUMN "mistake_ids" SET NOT NULL, ALTER COLUMN "seen_lesson_ids" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_access_tokens" ALTER COLUMN "resources" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_access_tokens" ALTER COLUMN "requested_user_info_claims" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_access_tokens" ALTER COLUMN "scopes" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "oauth_access_tokens" SET "resources" = '{}' WHERE "resources" IS NULL;--> statement-breakpoint
UPDATE "oauth_access_tokens" SET "requested_user_info_claims" = '{}' WHERE "requested_user_info_claims" IS NULL;--> statement-breakpoint
UPDATE "oauth_access_tokens" SET "scopes" = '{}' WHERE "scopes" IS NULL;--> statement-breakpoint
ALTER TABLE "oauth_access_tokens" ALTER COLUMN "resources" SET NOT NULL, ALTER COLUMN "requested_user_info_claims" SET NOT NULL, ALTER COLUMN "scopes" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "scopes" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "contacts" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "redirect_uris" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "post_logout_redirect_uris" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "grant_types" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "response_types" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "oauth_clients" SET "scopes" = '{}' WHERE "scopes" IS NULL;--> statement-breakpoint
UPDATE "oauth_clients" SET "client_credentials_scopes" = '{}' WHERE "client_credentials_scopes" IS NULL;--> statement-breakpoint
UPDATE "oauth_clients" SET "contacts" = '{}' WHERE "contacts" IS NULL;--> statement-breakpoint
UPDATE "oauth_clients" SET "redirect_uris" = '{}' WHERE "redirect_uris" IS NULL;--> statement-breakpoint
UPDATE "oauth_clients" SET "post_logout_redirect_uris" = '{}' WHERE "post_logout_redirect_uris" IS NULL;--> statement-breakpoint
UPDATE "oauth_clients" SET "grant_types" = '{}' WHERE "grant_types" IS NULL;--> statement-breakpoint
UPDATE "oauth_clients" SET "response_types" = '{}' WHERE "response_types" IS NULL;--> statement-breakpoint
ALTER TABLE "oauth_clients" ALTER COLUMN "scopes" SET NOT NULL, ALTER COLUMN "client_credentials_scopes" SET NOT NULL, ALTER COLUMN "contacts" SET NOT NULL, ALTER COLUMN "redirect_uris" SET NOT NULL, ALTER COLUMN "post_logout_redirect_uris" SET NOT NULL, ALTER COLUMN "grant_types" SET NOT NULL, ALTER COLUMN "response_types" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_consents" ALTER COLUMN "resources" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_consents" ALTER COLUMN "requested_user_info_claims" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_consents" ALTER COLUMN "scopes" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "oauth_consents" SET "resources" = '{}' WHERE "resources" IS NULL;--> statement-breakpoint
UPDATE "oauth_consents" SET "requested_user_info_claims" = '{}' WHERE "requested_user_info_claims" IS NULL;--> statement-breakpoint
UPDATE "oauth_consents" SET "scopes" = '{}' WHERE "scopes" IS NULL;--> statement-breakpoint
ALTER TABLE "oauth_consents" ALTER COLUMN "resources" SET NOT NULL, ALTER COLUMN "requested_user_info_claims" SET NOT NULL, ALTER COLUMN "scopes" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ALTER COLUMN "resources" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ALTER COLUMN "requested_user_info_claims" SET DEFAULT '{}'::text[];--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ALTER COLUMN "scopes" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "oauth_refresh_tokens" SET "resources" = '{}' WHERE "resources" IS NULL;--> statement-breakpoint
UPDATE "oauth_refresh_tokens" SET "requested_user_info_claims" = '{}' WHERE "requested_user_info_claims" IS NULL;--> statement-breakpoint
UPDATE "oauth_refresh_tokens" SET "scopes" = '{}' WHERE "scopes" IS NULL;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ALTER COLUMN "resources" SET NOT NULL, ALTER COLUMN "requested_user_info_claims" SET NOT NULL, ALTER COLUMN "scopes" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_resources" ALTER COLUMN "allowed_scopes" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "oauth_resources" SET "allowed_scopes" = '{}' WHERE "allowed_scopes" IS NULL;--> statement-breakpoint
ALTER TABLE "oauth_resources" ALTER COLUMN "allowed_scopes" SET NOT NULL;--> statement-breakpoint
UPDATE "onboarding_drafts" SET "source_ids" = '{}' WHERE "source_ids" IS NULL;--> statement-breakpoint
ALTER TABLE "onboarding_drafts" ALTER COLUMN "source_ids" SET NOT NULL;--> statement-breakpoint
UPDATE "onboarding_missions" SET "done" = '{}' WHERE "done" IS NULL;--> statement-breakpoint
UPDATE "onboarding_missions" SET "skipped" = '{}' WHERE "skipped" IS NULL;--> statement-breakpoint
ALTER TABLE "onboarding_missions" ALTER COLUMN "done" SET NOT NULL, ALTER COLUMN "skipped" SET NOT NULL;--> statement-breakpoint
UPDATE "plans" SET "source_skill_ids" = '{}' WHERE "source_skill_ids" IS NULL;--> statement-breakpoint
UPDATE "plans" SET "setup_tasks" = '{}' WHERE "setup_tasks" IS NULL;--> statement-breakpoint
ALTER TABLE "plans" ALTER COLUMN "source_skill_ids" SET NOT NULL, ALTER COLUMN "setup_tasks" SET NOT NULL;--> statement-breakpoint
UPDATE "products" SET "aliases" = '{}' WHERE "aliases" IS NULL;--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "aliases" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "source_change_notices" ALTER COLUMN "fields" SET DEFAULT '{}'::text[];--> statement-breakpoint
UPDATE "source_change_notices" SET "fields" = '{}' WHERE "fields" IS NULL;--> statement-breakpoint
ALTER TABLE "source_change_notices" ALTER COLUMN "fields" SET NOT NULL;--> statement-breakpoint
UPDATE "spoken_takes" SET "flagged_words" = '{}' WHERE "flagged_words" IS NULL;--> statement-breakpoint
UPDATE "spoken_takes" SET "unscored_words" = '{}' WHERE "unscored_words" IS NULL;--> statement-breakpoint
ALTER TABLE "spoken_takes" ALTER COLUMN "flagged_words" SET NOT NULL, ALTER COLUMN "unscored_words" SET NOT NULL;--> statement-breakpoint
UPDATE "user_learning_profiles" SET "suggested_tools" = '{}' WHERE "suggested_tools" IS NULL;--> statement-breakpoint
UPDATE "user_learning_profiles" SET "start_source_ids" = '{}' WHERE "start_source_ids" IS NULL;--> statement-breakpoint
ALTER TABLE "user_learning_profiles" ALTER COLUMN "suggested_tools" SET NOT NULL, ALTER COLUMN "start_source_ids" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "writing_admissions" ALTER COLUMN "item_ids" SET DEFAULT '{}'::uuid[];--> statement-breakpoint
UPDATE "writing_admissions" SET "item_ids" = '{}' WHERE "item_ids" IS NULL;--> statement-breakpoint
ALTER TABLE "writing_admissions" ALTER COLUMN "item_ids" SET NOT NULL;
