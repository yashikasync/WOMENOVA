-- Sign-in by email or phone number, and one-time codes sent by email.
ALTER TABLE users ADD COLUMN email_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN phone text UNIQUE CHECK (phone ~ '^\+91[6-9][0-9]{9}$');

-- Accounts made before this change keep signing in without a code.
UPDATE users SET email_verified = true, data = data || '{"emailVerified": true}'::jsonb;

-- Phone numbers were free text. Indian mobile numbers become +91XXXXXXXXXX and can be used to sign in.
-- When several accounts share a number, the oldest account gets it.
WITH found AS (
  SELECT id, seq, substring(regexp_replace(data->>'phone', '[[:space:]-]', '', 'g') FROM '^(?:\+?91)?([6-9][0-9]{9})$') AS digits FROM users
), oldest AS (
  SELECT DISTINCT ON (digits) id, '+91' || digits AS phone FROM found WHERE digits IS NOT NULL ORDER BY digits, seq
)
UPDATE users SET phone = oldest.phone, data = jsonb_set(data, '{phone}', to_jsonb(oldest.phone)) FROM oldest WHERE users.id = oldest.id;
-- The other accounts keep the number as contact text. The spaces show that it is not a sign-in number.
UPDATE users SET data = jsonb_set(data, '{phone}', to_jsonb(regexp_replace(data->>'phone', '^\+91([0-9]{5})([0-9]{5})$', '+91 \1 \2')))
  WHERE phone IS NULL AND data->>'phone' ~ '^\+91[6-9][0-9]{9}$';

CREATE TABLE email_codes (
  id text PRIMARY KEY, seq bigint NOT NULL,
  email text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('signup','reset')),
  attempts integer NOT NULL CHECK (attempts BETWEEN 0 AND 5),
  data jsonb NOT NULL
);

-- A server that is still running reads the changed accounts again.
UPDATE workspace_revision SET revision = revision + 1;
