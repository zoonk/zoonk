-- Zoonk's own company, where whoever has no account practices and which holds the courses every company may give.
-- The release adds it, so it's there before anybody opens the app.
INSERT INTO organizations (kind, name, slug)
VALUES ('teams', 'Zoonk', 'teams-zoonk')
ON CONFLICT DO NOTHING;

INSERT INTO teams_companies (address, country, languages, organization_id, time_zone)
SELECT slug, 'US', '{en}', id, 'UTC' FROM organizations WHERE slug = 'teams-zoonk'
ON CONFLICT DO NOTHING;
