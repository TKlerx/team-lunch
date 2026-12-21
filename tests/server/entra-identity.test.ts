import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import prisma from '../../src/server/db.js';
import { cleanDatabase } from './helpers/db.js';
import { getSessionActorKey, resolveEntraLogin } from '../../src/server/services/entraIdentity.js';
import { migrateEntraAccounts } from '../../src/server/services/entraMigration.js';
import { createSessionCookieValue, parseSessionCookieValue } from '../../src/server/services/authSession.js';
import { requireAuthenticatedActor } from '../../src/server/routes/authIdentity.js';
import { listFallbackOrderCandidates, placeFallbackOrder } from '../../src/server/services/foodSelection.js';

const tenantId = '11111111-1111-4111-8111-111111111111';
const objectId = '22222222-2222-4222-8222-222222222222';
const oldEmail = 'person@old.example';
const newEmail = 'person@new.example';
const mapping = { oldEmail, newEmail, tenantId, objectId };

describe('stable Entra identity', () => {
  const originalTenant = process.env.ENTRA_TENANT_ID;
  const originalAdmin = process.env.AUTH_ADMIN_EMAIL;
  beforeEach(async () => { await cleanDatabase(); process.env.ENTRA_TENANT_ID = tenantId; });
  afterEach(() => {
    if (originalTenant === undefined) delete process.env.ENTRA_TENANT_ID;
    else process.env.ENTRA_TENANT_ID = originalTenant;
    if (originalAdmin === undefined) delete process.env.AUTH_ADMIN_EMAIL;
    else process.env.AUTH_ADMIN_EMAIL = originalAdmin;
  });

  it('keeps a stable UUID across username changes and rejects another object taking the email', async () => {
    process.env.AUTH_ADMIN_EMAIL = 'bootstrap@new.example';
    await expect(resolveEntraLogin(tenantId, randomUUID(), process.env.AUTH_ADMIN_EMAIL)).rejects.toThrow('verified account linking');
    const first = await resolveEntraLogin(tenantId, objectId, newEmail);
    expect(first).toMatchObject({ approved: false, isAdmin: false, entraTenantId: tenantId, entraObjectId: objectId });
    await prisma.authAccessUser.update({ where: { id: first.id }, data: { approved: true, isAdmin: true } });
    const renamed = await resolveEntraLogin(tenantId, objectId, 'renamed@new.example');
    expect(renamed).toMatchObject({ id: first.id, approved: true, isAdmin: true, sessionVersion: 1 });
    await expect(resolveEntraLogin(tenantId, randomUUID(), renamed.email)).rejects.toThrow('verified account linking');
    const cookie = createSessionCookieValue({ username: renamed.email, method: 'entra', iat: Date.now()/1000,
      tenantId, objectId, sessionVersion: renamed.sessionVersion });
    expect(parseSessionCookieValue(cookie)).toMatchObject({ tenantId, objectId });
    expect((await requireAuthenticatedActor(`team_lunch_auth_session=${cookie}`)).actorKey).toBe(first.id);
    await expect(getSessionActorKey({ username: renamed.email, method: 'entra', iat: 0 })).rejects.toThrow('Session expired');
    await expect(getSessionActorKey({ username: renamed.email, method: 'entra', iat: 0, tenantId, objectId: randomUUID() })).rejects.toThrow('Session expired');
    process.env.ENTRA_TENANT_ID = randomUUID();
    await expect(getSessionActorKey(parseSessionCookieValue(cookie)!)).rejects.toThrow('Session expired');
  });

  it('requires valid object IDs and explicit linking for existing accounts', async () => {
    await prisma.authAccessUser.create({ data: { email: oldEmail, approved: true, isAdmin: true } });
    await expect(resolveEntraLogin(tenantId, undefined, oldEmail)).rejects.toThrow('IDs are required');
    await expect(resolveEntraLogin(tenantId, 'bad', oldEmail)).rejects.toThrow('IDs are required');
    await expect(resolveEntraLogin(tenantId, objectId, oldEmail)).rejects.toThrow('verified account linking');
  });

  it('dry runs, preserves source access/history, merges pending target membership and retries safely', async () => {
    const office = await prisma.officeLocation.create({ data: { key: 'office', name: 'Office' } });
    const source = await prisma.authAccessUser.create({ data: { email: oldEmail, approved: true, isAdmin: true,
      officeLocationId: office.id, officeMemberships: { create: { officeLocationId: office.id } } } });
    const pending = await prisma.authAccessUser.create({ data: { email: newEmail, sessionVersion: 8 } });
    const localEmail = 'test@old.example';
    await prisma.localAuthUser.create({ data: { email: localEmail, passwordHash: 'unchanged' } });
    await prisma.userPreference.create({ data: { userKey: oldEmail, allergiesJson: ['nuts'] } });
    const menu = await prisma.menu.create({ data: { officeLocationId: office.id, name: 'Lunch' } });
    const poll = await prisma.poll.create({ data: { officeLocationId: office.id, createdBy: oldEmail,
      description: 'Lunch', status: 'ended', startedAt: new Date(), endsAt: new Date() } });
    await prisma.pollVote.create({ data: { pollId: poll.id, menuId: menu.id, menuName: menu.name,
      nickname: 'Person', actorKey: newEmail, actorEmail: newEmail } });
    const selection = await prisma.foodSelection.create({ data: { officeLocationId: office.id, pollId: poll.id,
      createdBy: oldEmail, menuName: 'Lunch', status: 'completed', startedAt: new Date(), endsAt: new Date() } });
    await prisma.foodOrder.create({ data: { selectionId: selection.id, nickname: 'Person', actorKey: oldEmail,
      actorEmail: oldEmail, itemName: 'Soup', rating: 5, notes: 'keep me' } });
    await prisma.recommenderModel.create({ data: { version: 1, status: 'active',
      factorDim: 1, trainedAt: new Date(), trainingSampleCount: 1,
      paramsJson: { featureIndex: { [`user:${oldEmail}`]: 0 }, linearWeights: [0.5] } } });
    await migrateEntraAccounts([mapping]);
    expect(await prisma.authAccessUser.findUnique({ where: { email: oldEmail } })).not.toBeNull();
    await migrateEntraAccounts([mapping], true);
    expect(await prisma.authAccessUser.findUnique({ where: { email: newEmail } })).toMatchObject({
      id: source.id, approved: true, isAdmin: true, officeLocationId: office.id, entraTenantId: tenantId, entraObjectId: objectId, sessionVersion: 9,
    });
    expect(await prisma.authAccessUser.findUnique({ where: { id: pending.id } })).toBeNull();
    expect(await prisma.authAccessUserOffice.count({ where: { authAccessUserId: source.id } })).toBe(1);
    expect(await prisma.foodOrder.findFirst()).toMatchObject({ actorKey: source.id, actorEmail: oldEmail, rating: 5, notes: 'keep me' });
    expect(await prisma.pollVote.findFirst()).toMatchObject({ actorKey: source.id });
    expect(await prisma.userPreference.findUnique({ where: { userKey: source.id } })).toMatchObject({ allergiesJson: ['nuts'] });
    expect(await prisma.recommenderModel.findFirst()).toMatchObject({
      paramsJson: { featureIndex: { [`user:${source.id}`]: 0 }, linearWeights: [0.5] },
    });
    expect(await prisma.poll.findUnique({ where: { id: poll.id } })).toMatchObject({ createdBy: source.id });
    await expect(getSessionActorKey({ username: oldEmail, method: 'entra', iat: 0 })).rejects.toThrow('Session expired');
    expect(await prisma.localAuthUser.findUnique({ where: { email: localEmail } })).toMatchObject({ passwordHash: 'unchanged' });
    expect(await migrateEntraAccounts([mapping], true)).toMatchObject([{ accountId: source.id, alreadyMigrated: true }]);
    expect(await prisma.authAuditLog.count({ where: { event: 'entra_identity_migrated' } })).toBe(1);
  });

  it('uses stable voter identity for default meals when display names match', async () => {
    const office = await prisma.officeLocation.create({ data: { key: 'office', name: 'Office' } });
    const menu = await prisma.menu.create({ data: { officeLocationId: office.id, name: 'Lunch' } });
    const item = await prisma.menuItem.create({ data: { menuId: menu.id, name: 'Soup' } });
    const poll = await prisma.poll.create({ data: { officeLocationId: office.id,
      description: 'Lunch', status: 'ended', startedAt: new Date(), endsAt: new Date() } });
    const selection = await prisma.foodSelection.create({ data: { officeLocationId: office.id, pollId: poll.id,
      menuId: menu.id, menuName: menu.name, status: 'ordering', startedAt: new Date(), endsAt: new Date() } });
    const actorKey = randomUUID();
    await prisma.pollVote.createMany({ data: [
      { pollId: poll.id, menuId: menu.id, menuName: menu.name, nickname: 'Person', actorKey: randomUUID(), actorEmail: 'another@new.example' },
      { pollId: poll.id, menuId: menu.id, menuName: menu.name, nickname: 'Person', actorKey, actorEmail: newEmail },
    ] });
    await prisma.userMenuDefaultPreference.create({ data: { userKey: actorKey, menuId: menu.id, itemId: item.id, allowOrganizerFallback: true } });
    expect(await listFallbackOrderCandidates(selection.id)).toMatchObject([{ actorKey, nickname: 'Person' }]);
    expect(await placeFallbackOrder(selection.id, actorKey, 'Organizer')).toMatchObject({ actorKey, nickname: 'Person', itemId: item.id });
    expect(await listFallbackOrderCandidates(selection.id)).toEqual([]);
  });

  it('rolls the entire batch back when history conflicts and protects local accounts', async () => {
    await prisma.authAccessUser.create({ data: { email: oldEmail, approved: true } });
    await prisma.userPreference.createMany({ data: [{ userKey: oldEmail }, { userKey: newEmail }] });
    await expect(migrateEntraAccounts([mapping], true)).rejects.toThrow();
    expect(await prisma.authAccessUser.findUnique({ where: { email: oldEmail } })).not.toBeNull();
    expect(await prisma.userPreference.count()).toBe(2);
    await prisma.localAuthUser.create({ data: { email: oldEmail, passwordHash: 'unchanged' } });
    await expect(migrateEntraAccounts([mapping], true)).rejects.toThrow('Local account');
  });
});
