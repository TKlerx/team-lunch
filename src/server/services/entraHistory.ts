import type { Prisma } from '../generated/client/client.js';

export async function migrateEntraHistory(tx: Prisma.TransactionClient, keys: string[], accountId: string) {
  await tx.pollVote.updateMany({ where: { actorKey: { in: keys } }, data: { actorKey: accountId } });
  await tx.foodOrder.updateMany({ where: { actorKey: { in: keys } }, data: { actorKey: accountId } });
  await tx.mealRecommendationImpression.updateMany({ where: { actorKey: { in: keys } }, data: { actorKey: accountId } });
  await tx.userAnticipatedLike.updateMany({ where: { actorKey: { in: keys } }, data: { actorKey: accountId } });
  await tx.userPreference.updateMany({ where: { userKey: { in: keys } }, data: { userKey: accountId } });
  await tx.userMenuDefaultPreference.updateMany({ where: { userKey: { in: keys } }, data: { userKey: accountId } });
  await tx.poll.updateMany({ where: { createdBy: { in: keys } }, data: { createdBy: accountId } });
  await tx.foodSelection.updateMany({ where: { createdBy: { in: keys } }, data: { createdBy: accountId } });
  for (const model of await tx.recommenderModel.findMany()) {
    const params = model.paramsJson as { featureIndex?: Record<string, number> };
    if (!params.featureIndex) continue;
    const changed = rekeyModelFeatures(params.featureIndex, keys, accountId);
    if (changed) await tx.recommenderModel.update({ where: { id: model.id }, data: { paramsJson: params } });
  }
}

function rekeyModelFeatures(features: Record<string, number>, keys: string[], accountId: string) {
  let changed = false;
  for (const key of keys) {
    const oldKey = `user:${key}`;
    const newKey = `user:${accountId}`;
    if (!Object.hasOwn(features, oldKey)) continue;
    if (Object.hasOwn(features, newKey)) throw new Error('Conflicting recommendation model identities');
    features[newKey] = features[oldKey];
    delete features[oldKey];
    changed = true;
  }
  return changed;
}
