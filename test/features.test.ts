import sqlite from 'node:sqlite';

import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';

import { defineFeature, features } from '../src/index.ts';

const first = defineFeature({ id: 'pro_override', title: 'Pro', description: 'Grant Pro access' });
const second = defineFeature({ ...first, id: 'preview' });
const plugin = features([first, second]);
const email = 'person@example.com';
const body = { email, featureId: first.id };

async function setup() {
  const database = new sqlite.DatabaseSync(':memory:');

  const auth = betterAuth({
    database,
    baseURL: 'http://localhost:3000',
    secret: crypto.randomUUID(),
    emailAndPassword: { enabled: true },
    plugins: [plugin],
  });

  await (await getMigrations(auth.options)).runMigrations();

  return { auth, database };
}

test('leaves physical column naming to the adapter', () => {
  expect(plugin.schema.user.fields.enabledFeatures).not.toHaveProperty('fieldName');
});

test('preserves application-defined IDs exactly', () => {
  const ids = ['earlyAccess', 'early-access', 'Reports.V2', 'reports.v2'] as const;

  const registry = features([
    defineFeature({ ...first, id: ids[0] }),
    ...ids.slice(1).map(id => defineFeature({ ...first, id })),
  ]);

  expect([...registry.resolveFeatures(ids)]).toEqual(ids);
});

test('preserves surrounding whitespace and custom feature metadata', () => {
  const definition = { id: ' pro ', title: ' Pro ', description: ' Access ', group: 'billing' };

  expect(defineFeature(definition)).toEqual(definition);
});

test('validates definitions and resolves only known IDs', () => {
  expect(Object.isFrozen(first)).toBe(true);

  const blanks: string[] = ['', '  ', '\t\n', '\u00a0\u3000'];

  for (const value of blanks) {
    expect(() => defineFeature({ ...first, id: value })).toThrow(TypeError);
    expect(() => defineFeature({ ...first, title: value })).toThrow(TypeError);
    expect(() => defineFeature({ ...first, description: value })).toThrow(TypeError);
  }

  expect(() => features([first, first])).toThrow('Duplicate');
  expect(plugin.resolveFeatures(['retired', second.id])).toEqual(new Set([second.id]));
});

test('manages assignments with server-only methods', async ({ onTestFinished }) => {
  const { auth, database } = await setup();
  onTestFinished(() => database.close());
  expect(await auth.api.listFeatures()).toEqual([first, second]);
  await expect(auth.api.assignFeature({ body })).rejects.toMatchObject({ status: 'NOT_FOUND' });

  const credentials = { email, password: 'password123', name: 'Alex', enabledFeatures: [first.id] };

  const signup = await auth.api.signUpEmail({
    body: credentials,
    returnHeaders: true,
  });

  expect(signup.response.user).not.toHaveProperty('enabledFeatures');
  expect(await auth.api.listUserFeatures({ body: { email } })).toEqual([]);
  expect(await auth.api.assignFeature({ body: { ...body, email: email.toUpperCase() } })).toEqual([first]);
  expect(await auth.api.assignFeature({ body })).toEqual([first]);
  expect(await auth.api.assignFeature({ body: { email, featureId: second.id } })).toEqual([first, second]);
  expect(await auth.api.removeFeature({ body })).toEqual([second]);
  expect(await auth.api.listUserFeatures({ body: { email } })).toEqual([second]);
  const headers = new Headers({ cookie: signup.headers.get('set-cookie') ?? '' });
  await auth.handler(
    new Request('http://localhost:3000/api/auth/update-user', {
      method: 'POST',
      headers: {
        cookie: headers.get('cookie') ?? '',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ name: 'Updated', enabledFeatures: [first.id] }),
    }),
  );
  expect(await auth.api.listUserFeatures({ body: { email } })).toEqual([second]);
  const session = await auth.api.getSession({ headers });
  expect(session?.user.email).toBe(email);
  expect(session?.user).not.toHaveProperty('enabledFeatures');
  expect(
    (await auth.handler(new Request('http://localhost:3000/api/auth/assign-feature', { method: 'POST' }))).status,
  ).toBe(404);
});

test('rejects ambiguous users and conflicting writes without retrying', async ({ onTestFinished }) => {
  const { auth, database } = await setup();
  onTestFinished(() => database.close());

  const insert = database.prepare(
    'INSERT INTO user (id,name,email,emailVerified,createdAt,updatedAt,enabledFeatures) VALUES (?,?,?,0,1,1,?)',
  );

  insert.run('one', 'First', email, '["retired"]');
  expect(await auth.api.listUserFeatures({ body: { email } })).toEqual([]);
  expect(database.prepare('SELECT enabledFeatures FROM user').get()).toMatchObject({
    enabledFeatures: '["retired"]',
  });
  await auth.api.assignFeature({ body });
  expect(database.prepare('SELECT enabledFeatures FROM user').get()).toMatchObject({
    enabledFeatures: JSON.stringify([first.id]),
  });
  database.exec('CREATE TRIGGER conflict BEFORE UPDATE ON user BEGIN SELECT RAISE(IGNORE); END');
  await expect(auth.api.removeFeature({ body })).rejects.toMatchObject({ status: 'CONFLICT' });
  insert.run('two', 'Other', email.toUpperCase(), '[]');
  await expect(auth.api.assignFeature({ body })).rejects.toMatchObject({ status: 'CONFLICT' });
});
