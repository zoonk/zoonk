-- Cursor is now Grok Build's desktop app, and still signs in with the client it had.
UPDATE "oauth_clients"
SET "name" = 'Grok Build', "uri" = 'https://grok.com', "updated_at" = CURRENT_TIMESTAMP
WHERE "client_id" = 'zoonk-cursor';

-- Public clients for two terminals that publish no document about themselves. Each answers only to
-- the person's own computer, on whatever port is free, and has no secret.
INSERT INTO "oauth_clients" ("client_id", "name", "uri", "token_endpoint_auth_method", "application_type", "require_pkce", "grant_types", "response_types", "redirect_uris", "scopes", "updated_at")
VALUES
  ('zoonk-grok', 'Grok Build terminal', 'https://grok.com', 'none', 'native', true, ARRAY['authorization_code', 'refresh_token'], ARRAY['code'], ARRAY['http://127.0.0.1/callback'], ARRAY['brand:read', 'brand:propose', 'offline_access'], CURRENT_TIMESTAMP),
  ('zoonk-muse', 'Muse Code', 'https://muse.ai', 'none', 'native', true, ARRAY['authorization_code', 'refresh_token'], ARRAY['code'], ARRAY['http://127.0.0.1/oauth/callback'], ARRAY['brand:read', 'brand:propose', 'offline_access'], CURRENT_TIMESTAMP);
