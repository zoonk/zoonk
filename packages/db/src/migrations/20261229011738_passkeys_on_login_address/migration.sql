-- They belong to zoonk.com, and passkeys now belong to the login page's address, so no device can
-- use one again. While a row stays, its owner is asked to confirm with it before adding a new one.
DELETE FROM "passkeys";
