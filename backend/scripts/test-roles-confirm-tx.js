/**
 * Smoke test: array $transaction with $executeRawUnsafe + createMany + create
 * Run: node scripts/test-roles-confirm-tx.js
 */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

(async () => {
  const pair = await prisma.pairRelation.findFirst();
  if (!pair) {
    console.log('SKIP: no pair');
    await prisma.$disconnect();
    return;
  }
  const sid = `test-tx-${Date.now()}`;
  await prisma.cookingSession.create({
    data: {
      sessionId: sid,
      pairId: pair.pairId,
      dishId: 'pair-default',
      dishName: 'tx-test',
      status: 'awaiting_partner_confirm',
      currentStepNo: 1
    }
  });
  const exp = new Date(Date.now() + 60000).toISOString();
  await prisma.$executeRawUnsafe(
    `UPDATE "CookingSession" SET "rolePickUserA" = 'prep', "rolePickUserB" = 'cook', "partnerConfirmInitiatorId" = ?, "partnerConfirmExpiresAt" = ? WHERE "sessionId" = ?`,
    pair.userAId,
    exp,
    sid
  );
  const uid = pair.userBId;
  const activateSql = prisma.$executeRawUnsafe(
    `UPDATE "CookingSession" SET "status" = 'active', "currentStepNo" = 1, "partnerConfirmExpiresAt" = NULL, "partnerConfirmInitiatorId" = NULL, "updatedAt" = datetime('now') WHERE "sessionId" = ? AND "status" = 'awaiting_partner_confirm'`,
    sid
  );
  const stepsOps = ['备菜', '烹饪', '摆盘'].map((name, index) =>
    prisma.sessionStepProgress.create({
      data: { sessionId: sid, stepNo: index + 1, stepName: name }
    })
  );
  const eventOp = prisma.interactionEvent.create({
    data: {
      sessionId: sid,
      eventType: 'session_roles_confirmed',
      actorId: uid,
      meta: '{}'
    }
  });
  await prisma.$transaction([activateSql, ...stepsOps, eventOp]);
  const done = await prisma.cookingSession.findUnique({ where: { sessionId: sid } });
  console.log('status', done.status, 'steps', await prisma.sessionStepProgress.count({ where: { sessionId: sid } }));
  await prisma.interactionEvent.deleteMany({ where: { sessionId: sid } });
  await prisma.sessionStepProgress.deleteMany({ where: { sessionId: sid } });
  await prisma.cookingSession.delete({ where: { sessionId: sid } });
  await prisma.$disconnect();
  console.log('OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
