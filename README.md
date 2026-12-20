# COLLECTA

COLLECTA is an Android-first application for managing food-waste collection operations in South Korea.

The project is planned with:
- **Driver app:** Android, built with React Native, Expo and TypeScript.
- **Admin dashboard:** Web application, planned with Next.js and TypeScript.
- **Backend:** Supabase Auth and PostgreSQL.
- **Maps:** Kakao Maps (integration to be configured).

## Current project status

This repository is the starting point for the COLLECTA application. The application source code and deployment configuration have not yet been added.

The first release (V1) focuses only on collection operations. Billing, BSF production and machine monitoring are out of scope.

## V1 scope

### Driver app
- Sign in with an individual driver account.
- View and search the shared list of companies.
- View company contact and address information.
- Record a collection and the number of boxes collected.
- Automatically record the signed-in driver and collection timestamp.
- View collection history.
- Open the company map.

### Web administration
- Create, edit, activate and deactivate companies.
- Manage driver accounts and access.
- View all collections and collection history.
- Correct collection records with an audit trail.

### Collection rules
- Multiple collections for the same company on the same day are allowed.
- Both drivers use the same company list.
- An internet connection is required to save a collection.
- Collection records are synchronized with Supabase immediately.
- Collection suggestions based on historical habits may be added after sufficient operating history is available.

## Backend

The dedicated Supabase project is **COLLECTA**.

The initial database schema contains:
- `profiles` — user profiles and roles.
- `companies` — companies to visit.
- `collections` — collection records.
- `collection_audit_logs` — traceable changes to collection records.

Row Level Security (RLS) is enabled on these tables. Driver and administrator permissions must continue to be enforced by Supabase policies and trusted server-side configuration.

Do not put Supabase service-role keys, OAuth client secrets, or other private credentials in this repository.

## Languages

The application interface is planned to support:
- Korean (`ko`)
- English (`en`)

## Deployment status

This repository currently contains documentation only. **A README file alone is not a deployable application.** Before Vercel can build the web administration app, the repository needs its application source code and a valid `package.json` with build scripts (and any required framework configuration).

The Android app will have its own Expo build and distribution workflow; it is not deployed as a Vercel website.

## Next implementation steps

1. Add the Next.js web-admin application.
2. Add the Expo Android driver application.
3. Configure environment variables in the relevant hosting/build platforms.
4. Configure Supabase Auth redirect URLs for the final web and app URLs.
5. Configure Kakao Maps credentials and allowed domains.
6. Run the production build and verify the deployment.

## Security notes

- Never commit `.env` files or credentials.
- Use the Supabase publishable/anon key only in client applications with correct RLS policies.
- Keep privileged Supabase keys on trusted server-side environments only.
- Do not allow users to grant themselves the administrator role.
