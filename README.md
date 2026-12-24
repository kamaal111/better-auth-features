# better-auth-features

Enable features for individual Better Auth users. Features start off for everyone. Only server code can manage assignments.

## Install

Requires `better-auth@^1.7.31`.

```sh
npm install @kamaalio/better-auth-features
# or
pnpm add @kamaalio/better-auth-features
```

## Register a feature

Add the plugin to your existing Better Auth configuration. Give each feature a unique, case-sensitive ID and a nonblank title and description.

```ts
import { betterAuth } from 'better-auth';
import { defineFeature, features } from '@kamaalio/better-auth-features';

export const preview = defineFeature({
  id: 'report_preview',
  title: 'Report preview',
  description: 'Try the new report before release.',
});

export const flags = features([preview]);
export const auth = betterAuth({
  // Keep your existing database configuration.
  plugins: [flags],
});
```

## Set up your database

The plugin stores feature IDs in a JSON array on each user. For example, `[]` means no features are enabled and `["report_preview"]` enables the preview above.

**Using Better Auth’s built-in database adapter?** Run this from your project root and review the changes before confirming.

```sh
npx auth@latest migrate
```

**Using Drizzle?** Add `enabledFeatures` to your existing user table. For example, with SQLite and `text` from `drizzle-orm/sqlite-core`, add this field alongside `email` and `name`.

```ts
enabledFeatures: text('enabled_features', { mode: 'json' }).$type<string[]>().notNull().default([]),
```

Run `npx drizzle-kit generate`, review the generated SQL, then run `npx drizzle-kit migrate`. If you already store assignments, point the field at the existing column.

## Assign a feature

Run this in a trusted server script or after authorizing an admin. The plugin exposes no public management routes and does not check the caller's permissions.

```ts
import { auth, preview } from './auth';

const email = 'alex@example.com';
await auth.api.assignFeature({ body: { email, featureId: preview.id } });
```

## Check a feature in a request

Pass the incoming `Request` headers to Better Auth to identify the signed-in user. The plugin keeps assignments out of public user and session responses, so use the session email to look them up on the server.

```ts
import { auth, preview } from './auth';

export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return new Response('Sign in required', { status: 401 });

  const enabled = await auth.api.listUserFeatures({
    body: { email: session.user.email },
  });
  if (!enabled.some(feature => feature.id === preview.id)) {
    return new Response('Preview unavailable', { status: 403 });
  }

  return Response.json({ report: 'Preview report' });
}
```

If your authentication code already loaded the user's database record, skip the extra lookup. Pass the stored ID array to `resolveFeatures` and reuse the resulting set within this request.

```ts
const enabled = flags.resolveFeatures(user.enabledFeatures);
const canPreview = enabled.has(preview.id);
```

`resolveFeatures` makes no queries and ignores unregistered IDs. Use only a trusted server record for the signed-in user. Your app controls how often that record is refreshed.

## Server API

All methods return feature definitions in registration order. Assigning or removing a feature returns the user's updated list.

```ts
const email = 'alex@example.com';
const body = { email, featureId: preview.id };

await auth.api.listFeatures(); // All registered features
await auth.api.assignFeature({ body }); // Enable the preview
await auth.api.listUserFeatures({ body: { email } }); // Alex's enabled features
await auth.api.removeFeature({ body }); // Disable the preview
```

Email matching is case-insensitive. Missing users return 404. Multiple matches or concurrent changes return 409 without an automatic retry.

Avoid reusing retired IDs. The plugin ignores them on reads and removes them on the next assignment change.

## Development

Use Node from `.node-version`, pnpm and Just. Run `just ready` for formatting, lint, type checks and SQLite integration tests. Run `just compile` to build the ESM package and declarations.
