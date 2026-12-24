import type { BetterAuthPlugin, DBAdapter } from 'better-auth';
import { APIError, createAuthEndpoint } from 'better-auth/api';
import { z } from 'zod';

import { freezeFeature, type FeatureDefinition } from './feature.js';

const lookup = z.object({ email: z.string().trim().pipe(z.email()) });
const assignments = z.array(z.string());

async function findUser(adapter: DBAdapter, email: string) {
  const rows = await adapter.findMany<{ id: string; enabledFeatures: string[] }>({
    model: 'user',
    select: ['id', 'enabledFeatures'],
    where: [{ field: 'email', value: email, mode: 'insensitive' }],
    limit: 2,
  });

  const [user] = rows;

  if (!user) {
    throw new APIError('NOT_FOUND', { message: 'User not found' });
  }

  if (rows.length !== 1) {
    throw new APIError('CONFLICT', { message: 'Ambiguous email' });
  }

  return user;
}

export function features<const T extends readonly [FeatureDefinition, ...FeatureDefinition[]]>(definitions: T) {
  type Id = T[number]['id'];

  const registry = Object.freeze(definitions.map(feature => freezeFeature<T[number]>(feature)));
  const ids = definitions.map((feature): Id => feature.id);

  if (new Set(ids).size !== ids.length) {
    throw new TypeError('Duplicate feature ID');
  }

  const change = lookup.extend({ featureId: z.enum(ids) });

  function resolveFeatures(values: readonly string[]) {
    const stored = new Set(values);

    return new Set(ids.filter(id => stored.has(id)));
  }

  function list(enabled: ReadonlySet<Id>) {
    return registry.filter(feature => enabled.has(feature.id));
  }

  function mutation(enabled: boolean) {
    return createAuthEndpoint.serverOnly({ method: 'POST', body: change }, async ctx => {
      const { email, featureId } = ctx.body;
      const adapter = ctx.context.adapter;
      const user = await findUser(adapter, email);
      const previous = assignments.parse(user.enabledFeatures);
      const next = resolveFeatures(previous);

      if (enabled) {
        next.add(featureId);
      } else {
        next.delete(featureId);
      }

      const updated = await adapter.updateMany({
        model: 'user',
        where: [
          { field: 'id', value: user.id },
          { field: 'email', value: email, mode: 'insensitive' },
          { field: 'enabledFeatures', value: previous },
        ],
        update: { enabledFeatures: [...next] },
      });

      if (updated !== 1) {
        throw new APIError('CONFLICT', { message: 'Feature assignments changed' });
      }

      return list(next);
    });
  }

  return {
    id: 'features',
    schema: {
      user: {
        fields: {
          enabledFeatures: {
            type: 'json',
            fieldName: 'enabled_features',
            required: true,
            defaultValue: (): string[] => [],
            input: false,
            returned: false,
          },
        },
      },
    },
    endpoints: {
      listFeatures: createAuthEndpoint.serverOnly({ method: 'GET' }, async () => registry),
      listUserFeatures: createAuthEndpoint.serverOnly({ method: 'POST', body: lookup }, async ctx => {
        const user = await findUser(ctx.context.adapter, ctx.body.email);

        return list(resolveFeatures(assignments.parse(user.enabledFeatures)));
      }),
      assignFeature: mutation(true),
      removeFeature: mutation(false),
    },
    resolveFeatures,
  } satisfies BetterAuthPlugin & { resolveFeatures: typeof resolveFeatures };
}
