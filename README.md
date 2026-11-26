# Library Catalog

Plain HTML, CSS, and JavaScript app backed by Supabase Auth, Postgres RLS, and the `books` / `profiles` tables.

## Run it

Open `login.html` or `index.html` in a browser. Serving the folder is recommended (a shared session across pages):

```sh
python -m http.server 8000
```

Then visit <http://localhost:8000/login.html>.

With `file://`, each page may need its own sign-in; `admin.html` includes a fallback sign-in form for that reason.

## Auth flow

1. **Sign in first** on `login.html` (or create an account there).
2. The app reads the user from Supabase Auth and checks `public.profiles`.
   - If the row exists, its `role` is used.
   - If it does not exist, the app inserts it with `role = 'user'`.
   - A database trigger also creates the profile on sign-up, as a second guarantee.
3. `index.html` then shows content for that role:
   - **guest** — public catalog only, with a Sign in button
   - **user** — catalog + own display-name editing; no book editing
   - **admin** — catalog + book add/edit/delete + link to user management

Email sign-up is enabled. For the local demo, **turn off Confirm email** in the Supabase Dashboard (Authentication → Sign In / Providers → Email → *Confirm email* → Save). Then "Create account" signs you in immediately and no confirmation email or hourly email limit is involved.

While Confirm email is on, Supabase's built-in SMTP has a project-wide hourly limit and only delivers to team-member addresses; sign-ups then fail with `email rate limit exceeded` / `over_email_send_rate_limit`. The app handles both modes automatically: if a session is returned it redirects to the catalog, otherwise it asks the user to check their email.

## Test accounts

| Role  | Email                 | Password    |
| ----- | --------------------- | ----------- |
| admin | `admin@library.test`  | `Admin123!` |
| user  | `user@library.test`   | `User123!`  |

Both are already created and confirmed in Supabase Auth. The sign-in page has quick-fill buttons for them.

## Pages

- `login.html` / `login.js` — dedicated sign-in and sign-up
- `index.html` / `app.js` — role-based catalog, own profile, admin book CRUD
- `admin.html` / `admin.js` — admin-only user management and role assignment

## Files

- `config.js` — project URL and publishable key
- `auth.js` — shared Supabase client, `getProfile`, `ensureProfile`
- `styles.css` — shared styling

## Database tables

Only two tables are needed for a library catalog:

| Table      | Purpose |
| ---------- | ------- |
| `profiles` | auth-linked users and their `user`/`admin` role |
| `books`    | the catalog (title, author, year, price) |

**No `orders` table is needed** just to display a catalog. If you later want borrowing (who took which book, when it is due, returns), add a `loans` table, e.g. `id`, `book_id`, `user_id`, `borrowed_at`, `due_at`, `returned_at`, with RLS so users see only their own loans and admins see all.

## Supabase setup applied

Project ref: `hqfkqbwebjpbihbvlbls`

Migrations:

1. `enable_public_books_access` — initial demo access
2. `add_user_admin_rls` — auth-linked `profiles`, role constraint, security-definer helpers, RLS policies, triggers
3. `create_test_role_users_v3` — creates the two test users and promotes the admin
4. `harden_security_definer_functions` — moves helper functions into a non-exposed `private` schema
5. `allow_own_profile_creation` — users may insert only their own profile with role `user`

### `profiles` RLS

- users can **select** and **update** only their own profile
- admins can **select** and **update** all profiles
- users can **insert** only their own profile, always as `user`
- only admins can change a `role` (`protect_role_changes` trigger)
- the last admin cannot be demoted (`protect_last_admin` trigger)
- every new auth user gets a profile (`handle_new_user` trigger)

### `books` RLS

- anyone (including anonymous visitors) can **select** books
- only users with role `admin` can **insert**, **update**, or **delete** books

## Before production

- The publishable key is safe in browser code because access is controlled by RLS. Never put a service-role or secret key in these files.
- Set **Site URL** and **Redirect URLs** in Supabase Auth settings to your deployed domain (and `http://localhost:8000` for local development).
- Either turn **Confirm email** back on with a custom SMTP provider (or Send Email hook) and raise the limit in Authentication → Rate Limits, or keep it off only if anyone may sign up with any email address.
- Enable **Leaked Password Protection** in Authentication → Providers → Email.
- Set up **Redirect URLs** if you use confirmation or password-reset links.

## Troubleshooting: `email rate limit exceeded`

This error comes from Supabase, not from this app. It happens when **Confirm email** is on and the built-in SMTP service reaches its hourly project-wide limit (or the address is not a team-member address).

Fix it in one of these ways:

1. **Local demo (fastest):** Dashboard → Authentication → Sign In / Providers → Email → turn **Confirm email** off → Save. Creating an account then signs you in instantly and sends no email.
2. **Wait:** the hourly limit resets by itself.
3. **Production:** configure custom SMTP (or a Send Email hook) and raise the limit in Authentication → Rate Limits.
4. **No email at all:** ask the agent to create pre-confirmed accounts directly in Supabase Auth.

The sign-in page now translates this error into a readable instruction.

## Verified behaviour

Anonymous users can read books but not write. Regular users see/edit only their own profile, cannot promote themselves, and cannot write books. Admins see/edit all profiles, assign roles, and manage books. The last admin cannot be demoted. Helper functions are not reachable via `/rest/v1/rpc`.
