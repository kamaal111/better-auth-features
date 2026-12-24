# better-auth-features

Manage per-user feature assignments from trusted server code. Each feature is off until assigned. The plugin registers no public management routes and keeps assignments out of Better Auth's public user and session responses.

## Installation

Install the plugin in your Better Auth server project with npm or pnpm.

```sh
npm install @kamaalio/better-auth-features
# or
pnpm add @kamaalio/better-auth-features
```

The plugin requires `better-auth` version `^1.7.32` as a peer dependency. If you're setting up a new project, add `"better-auth@^1.7.32"` to the same command.

## Setup

Define each feature in its own file and register it once. TypeScript rejects empty or whitespace-only literals for the ID, title and description in `defineFeature`. Runtime checks also cover dynamic strings and JavaScript callers. Feature IDs must be unique. They are case-sensitive and preserved exactly.

```ts
import { betterAuth } from 'better-auth';
import { defineFeature, features } from '@kamaalio/better-auth-features';

const preview = defineFeature({
  id: 'report_preview',
  title: 'Report preview',
  description: 'Try the new report before release.',
});

const flags = features([preview]);
const auth = betterAuth({
  // Use your existing database configuration.
  plugins: [flags],
});
```

Generate and review the Better Auth migration before enabling the plugin. The user field `enabledFeatures` maps to `enabled_features`, a JSON array of strings. Backfill existing users with `[]` if needed. Preserve existing assignments if the column already exists.

## Server API

Authorize operators before invoking these methods from an admin service. The methods run on the server and do not authenticate the caller themselves.

```ts
const email = 'alex@example.com';
const body = { email, featureId: preview.id };

await auth.api.listFeatures();
await auth.api.assignFeature({ body });
await auth.api.listUserFeatures({ body: { email } });
await auth.api.removeFeature({ body });
```

Each method returns feature definitions in registration order. A mutation returns the user's resulting assignments. Emails match case-insensitively. Missing users return 404. Ambiguous users and concurrent changes return 409 without a retry. Retired IDs are ignored on reads and removed on the next write. Avoid reusing retired IDs.

## Request integration

Use `flags.resolveFeatures(user.enabledFeatures)` with a trusted database record already loaded during authentication. Keep the resulting set in private request state and call `enabled.has(preview.id)` to check access. Resolution itself makes no queries. The host owns session loading and freshness.

## Development

Use Node from `.node-version`, pnpm and Just. Run `just ready` for formatting, lint, type checks and SQLite integration tests. Run `just compile` to build the ESM package and declarations. The database adapter must support JSON equality and conditional updates. Verify these operations with your adapter before rollout.
