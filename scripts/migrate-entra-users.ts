import 'dotenv/config';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  'from-domain': { type: 'string' }, 'to-domain': { type: 'string' },
  exclude: { type: 'string', multiple: true, default: [] },
  count: { type: 'string' }, apply: { type: 'boolean', default: false },
} });
const from = values['from-domain'];
const to = values['to-domain'];
const expected = Number(values.count);
if (!from || !to || from === to || !Number.isInteger(expected) || expected < 1) {
  throw new Error('Provide --from-domain, --to-domain and expected --count');
}
const { default: prisma } = await import('../src/server/db.js');
const { migrateEntraAccounts } = await import('../src/server/services/entraMigration.js');
try {
  const sources = await prisma.authAccessUser.findMany({ where: {
    email: { endsWith: `@${from}`, notIn: values.exclude },
  }, orderBy: { email: 'asc' } });
  const tenantId = process.env.ENTRA_TENANT_ID?.trim().toLowerCase();
  if (!tenantId) throw new Error('ENTRA_TENANT_ID is required');
  const targets = sources.length ? sources.map((s) => s.email.replace(`@${from}`, `@${to}`)) :
    (await prisma.authAccessUser.findMany({ where: { entraTenantId: tenantId, email: { endsWith: `@${to}` } } })).map((s) => s.email);
  if (targets.length !== expected) throw new Error(`Expected ${expected} users, found ${targets.length}`);
  const tokenResponse = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
    method: 'POST', body: new URLSearchParams({
      client_id: process.env.ENTRA_CLIENT_ID ?? '', client_secret: process.env.ENTRA_CLIENT_SECRET ?? '',
      scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials',
    }), signal: AbortSignal.timeout(15_000),
  });
  const token = await tokenResponse.json() as { access_token?: string };
  if (!tokenResponse.ok || !token.access_token) throw new Error(`Graph token request failed (${tokenResponse.status})`);
  const mappings = [];
  for (const newEmail of targets) {
    const response = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(newEmail)}?$select=id,userPrincipalName,accountEnabled,userType`, {
      headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(15_000),
    });
    const user = await response.json() as { id: string; userPrincipalName: string; accountEnabled: boolean; userType: string };
    if (!response.ok || user.userPrincipalName?.toLowerCase() !== newEmail || !user.accountEnabled || user.userType !== 'Member') {
      throw new Error(`Directory mapping could not be verified for ${newEmail} (${response.status})`);
    }
    mappings.push({ oldEmail: newEmail.replace(`@${to}`, `@${from}`), newEmail, tenantId, objectId: user.id });
  }
  console.log(JSON.stringify({ apply: values.apply, users: await migrateEntraAccounts(mappings, values.apply) }, null, 2));
} finally {
  await prisma.$disconnect();
}
