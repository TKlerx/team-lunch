import prisma from '../db.js';
import type { AuthSession } from './authSession.js';
import { serviceError } from '../routes/routeUtils.js';
import { normalizeDisplayName } from './displayName.js';
import { recordAuthAuditLog } from './authAudit.js';
import type { Prisma } from '../generated/client/client.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateEntraIds(tenantId: unknown, objectId: unknown) {
  if (typeof tenantId !== 'string' || typeof objectId !== 'string' ||
      !UUID.test(tenantId) || !UUID.test(objectId)) {
    throw serviceError('Entra tenant and object IDs are required', 401);
  }
  return { tenantId: tenantId.toLowerCase(), objectId: objectId.toLowerCase() };
}

async function assertAvailableEmail(tx: Prisma.TransactionClient, email: string, bootstrapEmail: string | undefined) {
  const collision = await tx.authAccessUser.findUnique({ where: { email } });
  const local = await tx.localAuthUser.findUnique({ where: { email } });
  if (collision || local || email === bootstrapEmail) {
    throw serviceError('Entra identity requires verified account linking', 409);
  }
}

export async function resolveEntraLogin(tenantId: string, objectId: unknown, rawEmail: string, rawDisplayName?: string | null) {
  const ids = validateEntraIds(tenantId, objectId);
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    throw serviceError('Entra sign-in name must be an email address', 401);
  }
  const displayName = normalizeDisplayName(rawDisplayName);
  const profile = { email, displayName, displayNameSource: 'entra' };
  const bootstrapEmail = process.env.AUTH_ADMIN_EMAIL?.trim().toLowerCase();
  const { account, previous } = await prisma.$transaction(async (tx) => {
    const bound = await tx.authAccessUser.findUnique({
      where: { entraTenantId_entraObjectId: { entraTenantId: ids.tenantId, entraObjectId: ids.objectId } },
    });
    const changedEmail = bound?.email !== email;
    if (changedEmail) {
      await assertAvailableEmail(tx, email, bootstrapEmail);
    }
    if (bound) {
      if (changedEmail && await tx.localAuthUser.findUnique({ where: { email: bound.email } })) {
        throw serviceError('Linked local account requires an administrator email update', 409);
      }
      const account = await tx.authAccessUser.update({ where: { id: bound.id }, data: {
        ...profile, ...(changedEmail ? { sessionVersion: { increment: 1 } } : {}),
      } });
      return { account, previous: bound };
    }
    const account = await tx.authAccessUser.create({ data: {
      ...profile, entraTenantId: ids.tenantId, entraObjectId: ids.objectId,
      approved: !bootstrapEmail, approvedAt: bootstrapEmail ? null : new Date(),
    } });
    return { account, previous: null };
  }, { isolationLevel: 'Serializable' });
  if (!previous) {
    await recordAuthAuditLog({ event: 'auth_profile_created', actorEmail: email, targetEmail: email, metadata: { source: 'entra' } });
  } else if (previous.displayName !== displayName || previous.displayNameSource !== 'entra') {
    await recordAuthAuditLog({ event: 'auth_profile_field_updated', actorEmail: email, targetEmail: email,
      field: 'displayName', oldValue: previous.displayName, newValue: displayName, metadata: { source: 'entra' } });
  }
  return { ...account, entraTenantId: ids.tenantId, entraObjectId: ids.objectId };
}

export async function getSessionActorKey(session: AuthSession): Promise<string> {
  const email = session.username.trim().toLowerCase();
  if (session.method === 'local') return email;
  const user = await prisma.authAccessUser.findUnique({ where: { email } });
  if (!user?.entraTenantId && !session.tenantId && !session.objectId) {
    // ponytail: retain existing unbound cookies until their normal expiry.
    const migrated = await prisma.authAuditLog.findFirst({
      where: { event: 'entra_identity_migrated', oldValue: email }, select: { id: true },
    });
    if (migrated) throw serviceError('Session expired', 401);
    return email;
  }
  if (!user || !matchesEntraSession(user, session)) {
    throw serviceError('Session expired', 401);
  }
  return user.id;
}

function matchesEntraSession(user: { entraTenantId: string | null; entraObjectId: string | null }, session: AuthSession) {
  return user.entraTenantId === session.tenantId && user.entraObjectId === session.objectId &&
    session.tenantId === process.env.ENTRA_TENANT_ID?.trim().toLowerCase();
}
