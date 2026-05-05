# Admin Allowlist

The Treverra content engine (blog admin) restricts write access to a hardcoded
allowlist of email addresses stored in the `public.admin_emails` table. All
admin RLS policies on `posts`, `post_destinations`, and `admin_emails` itself
gate access through the `public.is_admin()` SECURITY DEFINER function, which
checks whether the current authenticated user's email (from `auth.email()`,
read from the JWT) appears in `admin_emails` (case-insensitive match).

## Seeded admin

The migration that created `admin_emails` seeded a single initial admin:

- `joshua.c.ma@gmail.com`

## How `is_admin()` works

```sql
SELECT EXISTS (
  SELECT 1
  FROM public.admin_emails
  WHERE lower(email) = lower(coalesce(auth.email(), ''))
);
```

- Anonymous users → `auth.email()` is `NULL` → returns `false`.
- Authenticated users not in the allowlist → returns `false`.
- Authenticated users whose JWT email is in the allowlist → returns `true`.

The function is `SECURITY DEFINER` so it can read `admin_emails` even though
`admin_emails` itself has RLS enabled with admin-only policies. This avoids
recursive policy evaluation.

## Adding a new admin

There is no UI for managing the allowlist in v1. Add new admins via the
Supabase SQL Editor while authenticated as an existing admin, OR via the
service role (Supabase dashboard SQL Editor uses service role by default).

```sql
INSERT INTO public.admin_emails (email)
VALUES ('new.admin@example.com')
ON CONFLICT (email) DO NOTHING;
```

The new admin then signs in via magic link (Phase A2 scaffolding) using that
exact email. No app restart, redeploy, or env-var change is required —
`is_admin()` re-evaluates on every query.

## Removing an admin

```sql
DELETE FROM public.admin_emails
WHERE lower(email) = lower('admin.to.remove@example.com');
```

Effective immediately on their next request. Any active session they hold
will lose admin RLS access on the next query (the JWT itself is unchanged,
but `is_admin()` will now return `false`).

## Listing current admins

```sql
SELECT email, created_at
FROM public.admin_emails
ORDER BY created_at;
```

Note: this query only succeeds when run as the service role (Supabase SQL
Editor) or as an authenticated admin user. Anonymous and non-admin
authenticated users get an empty result set due to RLS.

## Security notes

- The allowlist is enforced **server-side** via RLS. Client-side route
  guards in `/admin/*` are a UX convenience only — the database is the
  source of truth.
- `is_admin()` is `SET search_path = public` to prevent search-path
  hijacking.
- Never store the Supabase service role key in the frontend. Admin
  operations from the client run as the authenticated user and rely on
  RLS + `is_admin()` to authorize writes.
- If an admin's email changes in the auth provider, update `admin_emails`
  to match the new address — the lookup is purely email-based.

## EXECUTE permission on `is_admin()` — DO NOT REVOKE

`EXECUTE` on `public.is_admin()` is intentionally **GRANTed to the
`authenticated` role**. This is required for the RLS policies on
`posts`, `post_destinations`, and `admin_emails` to evaluate — those
policies call `is_admin()` and the calling role must be able to execute
the function, otherwise every authenticated read/write fails with:

```
42501: permission denied for function is_admin
```

The Supabase Security Linter will flag this as a warning
(`0029_authenticated_security_definer_function_executable` —
"Signed-In Users Can Execute SECURITY DEFINER Function"). **This warning
is expected and must be ignored.** The function only returns a boolean
based on the caller's own JWT email — it does not leak data, accept
arbitrary input, or perform privileged actions on behalf of the caller.
`EXECUTE` remains revoked from `anon` and `public`, so anonymous users
cannot probe admin status via PostgREST.

Do **not** re-revoke `EXECUTE` from `authenticated` to silence the
linter. Doing so will break the entire admin surface.
