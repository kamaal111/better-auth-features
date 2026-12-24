import { betterAuth } from 'better-auth';

import { defineFeature, features, type FeatureDefinition } from '../src/index.ts';

test('infers registered feature IDs', () => {
  const plugin = features([defineFeature({ id: 'preview', title: 'Preview', description: 'Enable preview' })]);
  const auth = betterAuth({ plugins: [plugin] });
  expectTypeOf(plugin.resolveFeatures([])).toEqualTypeOf<Set<'preview'>>();

  type Input = NonNullable<Parameters<typeof auth.api.assignFeature>[0]>;

  expectTypeOf<Input['body']['featureId']>().toEqualTypeOf<'preview'>();
});

test('rejects empty and whitespace-only literals for each field', () => {
  const valid = defineFeature({ id: 'Reports.V2', title: ' Reports ', description: 'Show reports' });
  expectTypeOf(valid.description).toEqualTypeOf<'Show reports'>();
  expectTypeOf(valid.id).toEqualTypeOf<'Reports.V2'>();
  expectTypeOf(valid.title).toEqualTypeOf<' Reports '>();

  // @ts-expect-error Empty feature ID
  defineFeature({ ...valid, id: '' });
  // @ts-expect-error Whitespace-only ID
  defineFeature({ ...valid, id: ' \t\n' });
  // @ts-expect-error Empty title
  defineFeature({ ...valid, title: '' });
  // @ts-expect-error Whitespace-only title
  defineFeature({ ...valid, title: '\u00a0\u3000' });
  // @ts-expect-error Empty description
  defineFeature({ ...valid, description: '' });
  // @ts-expect-error Whitespace-only description
  defineFeature({ ...valid, description: '\r\n \ufeff' });
});

test('preserves literal fields and the registered ID union', () => {
  const reports = defineFeature({ id: 'reports', title: 'Reports', description: 'View reports' });
  const preview = defineFeature({ id: 'preview', title: 'Preview', description: 'Try preview' });
  const auth = betterAuth({ plugins: [features([reports, preview])] });

  type Input = NonNullable<Parameters<typeof auth.api.removeFeature>[0]>;

  expectTypeOf<Input['body']['featureId']>().toEqualTypeOf<'reports' | 'preview'>();
  expectTypeOf<FeatureDefinition<' ', 'Reports', 'View reports'>['id']>().toBeNever();
  expectTypeOf<FeatureDefinition<'reports', '', 'View reports'>['title']>().toBeNever();
  expectTypeOf<FeatureDefinition<'reports', 'Reports', ' '>['description']>().toBeNever();
});
