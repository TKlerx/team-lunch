import { getAuthSessionFromCookieHeader, type AuthMethod } from '../services/authSession.js';
import {
  getAuthDisplayProfile,
  getBlockedUserMessage,
  assertAuthSessionVersion,
  ensureAuthAccessUserForLogin,
  resolveUserApproval,
} from '../services/authAccess.js';
import { localAuthUserExists } from '../services/localAuth.js';
import { serviceError } from './routeUtils.js';
import { getSessionActorKey } from '../services/entraIdentity.js';

export type AuthenticatedActor = {
  actorKey: string;
  actorEmail: string;
  displayNameSnapshot: string;
  isAdmin: boolean;
  method: AuthMethod;
};

export async function requireAuthenticatedActor(
  cookieHeader: string | undefined,
): Promise<AuthenticatedActor> {
  const session = getAuthSessionFromCookieHeader(cookieHeader);
  if (!session) {
    throw serviceError('Authentication required', 401);
  }
  if (session.method === 'local' && !(await localAuthUserExists(session.username))) {
    throw serviceError('Session expired', 401);
  }

  const actorKey = await getSessionActorKey(session);
  const approval = await resolveUserApproval(session.username);
  await ensureAuthAccessUserForLogin(session.username);
  await assertAuthSessionVersion(session.username, session.sessionVersion ?? 0);
  if (approval.blocked) {
    throw serviceError(getBlockedUserMessage(), 403);
  }
  if (approval.approvalRequired && !approval.approved && !approval.isAdmin) {
    throw serviceError('User is awaiting approval', 403);
  }

  const profile = await getAuthDisplayProfile(session.username);
  return {
    actorKey,
    actorEmail: profile.email,
    displayNameSnapshot: profile.displayNameSnapshot,
    isAdmin: approval.isAdmin,
    method: session.method,
  };
}
