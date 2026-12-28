-- A name someone let go stays theirs only if others may have met it: once their page was ever public.
-- A name nobody saw goes back to everyone, so trying one out at sign-up doesn't use it up. Closing an
-- account always keeps the name it had. It runs after the row's own unique key was settled, so it
-- also sees a name given up a moment before.
CREATE OR REPLACE FUNCTION keep_past_username() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'DELETE' AND NEW.username IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM past_usernames past
      WHERE past.username = NEW.username AND past.user_id IS DISTINCT FROM NEW.id
    ) THEN
      RAISE EXCEPTION 'This username was someone else''s'
        USING ERRCODE = 'unique_violation', TABLE = 'past_usernames', CONSTRAINT = 'past_usernames_pkey';
    END IF;

    DELETE FROM past_usernames WHERE username = NEW.username;
  END IF;

  IF OLD.username IS NOT NULL AND (
    TG_OP = 'DELETE'
    OR (
      TG_OP = 'UPDATE'
      AND NEW.username IS DISTINCT FROM OLD.username
      AND EXISTS (
        SELECT 1 FROM profiles page
        WHERE page.user_id = OLD.id
          AND (page.published_at IS NOT NULL OR page.adult_on <= (now() AT TIME ZONE 'UTC')::date)
      )
    )
  ) THEN
    INSERT INTO past_usernames (username, user_id)
    VALUES (OLD.username, CASE WHEN TG_OP = 'UPDATE' THEN NEW.id END)
    ON CONFLICT (username) DO UPDATE SET user_id = EXCLUDED.user_id;
  END IF;

  RETURN NULL;
END;
$$;
