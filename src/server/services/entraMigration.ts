import prisma from '../db.js';
import type { Prisma } from '../generated/client/client.js';
import { migrateEntraHistory } from './entraHistory.js';
import { validateEntraIds } from './entraIdentity.js';

export type EntraMapping = { oldEmail: string; newEmail: string; tenantId: string; objectId: string };

function assertPendingTarget(target: { email: string; approved: boolean; isAdmin: boolean; blocked: boolean; entraObjectId: string | null }) {
  if ([target.approved, target.isAdmin, target.blocked, target.entraObjectId].some(Boolean)) {
    throw new Error(`Target has existing access or identity for ${target.email}`);
  }
}

async function migrateOneAccount(tx: Prisma.TransactionClient, mapping: EntraMapping) {
  const { oldEmail, newEmail, tenantId, objectId } = mapping;
  const source = await tx.authAccessUser.findUnique({ where: { email: oldEmail } });
  const target = await tx.authAccessUser.findUnique({ where: { email: newEmail }, include: { officeMemberships: true } });
  if (!source) {
    if (target?.entraTenantId !== tenantId || target.entraObjectId !== objectId) {
      throw new Error(`Missing source account for ${oldEmail}`);
    }
    return { oldEmail, newEmail, accountId: target.id, alreadyMigrated: true };
  }
  const local = await tx.localAuthUser.count({ where: { email: { in: [oldEmail, newEmail] } } });
  if (local) throw new Error(`Local account requires separate handling for ${oldEmail}`);
  const keys = [oldEmail, newEmail];
  let sessionVersion = source.sessionVersion + 1;
  let mergedAccountId = null;
  if (target) {
    assertPendingTarget(target);
    keys.push(target.id);
    sessionVersion = Math.max(sessionVersion, target.sessionVersion + 1);
    mergedAccountId = target.id;
    await tx.authAccessUserOffice.createMany({
      data: target.officeMemberships.map((office) => ({ authAccessUserId: source.id, officeLocationId: office.officeLocationId })),
      skipDuplicates: true,
    });
    await tx.authAccessUser.delete({ where: { id: target.id } });
  }
  await migrateEntraHistory(tx, keys, source.id);
  await tx.authAccessUser.update({ where: { id: source.id }, data: {
    email: newEmail, entraTenantId: tenantId, entraObjectId: objectId,
    sessionVersion,
  } });
  await tx.authAuditLog.create({ data: {
    event: 'entra_identity_migrated', targetEmail: newEmail, oldValue: oldEmail, newValue: newEmail,
    metadata: { accountId: source.id, tenantId, objectId, mergedAccountId },
  } });
  return { oldEmail, newEmail, accountId: source.id, alreadyMigrated: false };
}

export async function migrateEntraAccounts(mappings: EntraMapping[], apply = false) {
  const emails = new Set<string>();
  const objects = new Set<string>();
  for (const mapping of mappings) {
    validateEntraIds(mapping.tenantId, mapping.objectId);
    if (mapping.oldEmail !== mapping.oldEmail.toLowerCase() || mapping.newEmail !== mapping.newEmail.toLowerCase() ||
        emails.has(mapping.oldEmail) || emails.has(mapping.newEmail) || objects.has(mapping.objectId)) {
      throw new Error('Duplicate or noncanonical migration mapping');
    }
    emails.add(mapping.oldEmail);
    emails.add(mapping.newEmail);
    objects.add(mapping.objectId);
  }
  const report: Array<{ oldEmail: string; newEmail: string; accountId: string; alreadyMigrated: boolean }> = [];
  const dryRun = new Error('Dry run rollback');
  try {
    await prisma.$transaction(async (tx) => {
      for (const mapping of mappings) {
        report.push(await migrateOneAccount(tx, mapping));
      }
      if (!apply) throw dryRun;
    }, { isolationLevel: 'Serializable', timeout: 120_000 });
  } catch (error) {
    if (error !== dryRun) throw error;
  }
  return report;
}
