-- Public clients that reach a company's page, with no secret: our CLI for companies, by device code,
-- and Cursor, which names itself with a fixed client. Neither can hold a staff scope.
INSERT INTO "oauth_clients" ("client_id", "name", "uri", "token_endpoint_auth_method", "application_type", "require_pkce", "grant_types", "response_types", "redirect_uris", "scopes", "updated_at")
VALUES
  ('zoonk-brands-cli', 'Zoonk command line', NULL, 'none', 'native', true, ARRAY['urn:ietf:params:oauth:grant-type:device_code', 'refresh_token'], ARRAY[]::TEXT[], ARRAY[]::TEXT[], ARRAY['brand:read', 'brand:propose', 'offline_access'], CURRENT_TIMESTAMP),
  ('zoonk-cursor', 'Cursor', 'https://cursor.com', 'none', 'native', true, ARRAY['authorization_code', 'refresh_token'], ARRAY['code'], ARRAY['http://localhost:8787/callback', 'https://www.cursor.com/agents/mcp/oauth/callback', 'cursor://anysphere.cursor-mcp/oauth/callback'], ARRAY['brand:read', 'brand:propose', 'offline_access'], CURRENT_TIMESTAMP);
