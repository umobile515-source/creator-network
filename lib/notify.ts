import { db } from "./db";

export async function notify(userId: string, text: string, link = "/dashboard") {
  await db.notification.create({ data: { userId, text: text.slice(0, 300), link } });
}
export async function notifyMany(userIds: string[], text: string, link = "/dashboard") {
  if (!userIds.length) return;
  await db.notification.createMany({ data: userIds.map((userId) => ({ userId, text: text.slice(0, 300), link })) });
}
export async function audit(actorId: string | null, action: string, target?: string, details?: string) {
  await db.auditLog.create({ data: { actorId, action, target, details: details?.slice(0, 1000) } });
}
