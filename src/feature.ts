import { z } from 'zod';

import type { NonBlank } from './non-blank.js';

const nonBlank = z.string().regex(/\S/);

const featureSchema = z.object({
  id: nonBlank,
  title: nonBlank,
  description: nonBlank,
});

export interface FeatureDefinition<
  Id extends string = string,
  Title extends string = string,
  Description extends string = string,
> {
  readonly id: NonBlank<Id>;
  readonly title: NonBlank<Title>;
  readonly description: NonBlank<Description>;
}

export function defineFeature<const T extends FeatureDefinition>(
  feature: T & FeatureDefinition<T['id'], T['title'], T['description']>,
): Readonly<T> {
  return freezeFeature(feature);
}

export function freezeFeature<T extends FeatureDefinition>(feature: T) {
  if (!featureSchema.safeParse(feature).success) {
    throw new TypeError('Feature ID, title and description must be nonblank');
  }

  return Object.freeze({ ...feature });
}
