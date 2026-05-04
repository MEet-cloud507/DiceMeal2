const express = require('express');
const authMiddleware = require('../middleware/auth');
const prisma = require('../config/prisma');
const TAKEOUT_PAIR_DISH_NAMES = require('../constants/takeoutPairDishNames');

const router = express.Router();

const RELATION_TYPES = ['情侣', '伴侣', '室友', '自定义'];
const SESSION_REMIND_COOLDOWN_MS = 30 * 1000;
const DEFAULT_STEPS = ['备菜', '烹饪', '摆盘'];
const DISH_POOL = [
  { id: 'dish-1', name: '番茄炒蛋' },
  { id: 'dish-2', name: '蒜蓉西兰花' },
  { id: 'dish-3', name: '宫保鸡丁' },
  { id: 'dish-4', name: '可乐鸡翅' },
  { id: 'dish-5', name: '土豆炖牛腩' },
  { id: 'dish-6', name: '紫菜蛋花汤' }
];

/** Fisher–Yates 洗牌副本；避免 `sort(() => 0.5 - Math.random())` 的有偏分布 */
function shuffleCopy(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

const RELATION_CARD_LAYOUT = [
  { relationType: '情侣', slots: 1 },
  { relationType: '家人', slots: 3 },
  { relationType: '闺蜜', slots: 3 },
  { relationType: '朋友/同学', slots: 5 }
];

const TAKEOUT_NAME_SET = new Set(TAKEOUT_PAIR_DISH_NAMES);

function parseJsonStringArray(raw) {
  try {
    const v = JSON.parse(String(raw || '[]'));
    return Array.isArray(v) ? v.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

function validateTakeoutPicksInput(picks) {
  const arr = Array.isArray(picks) ? picks : [];
  const names = [...new Set(arr.map((x) => String(x || '').trim()).filter(Boolean))];
  if (!names.length) return { error: '请至少选择一个菜名' };
  for (const n of names) {
    if (!TAKEOUT_NAME_SET.has(n)) {
      return { error: `所选菜名不在「不想自己做」清单内：${n}` };
    }
  }
  return { names };
}

function parseRelationSlotId(slotId) {
  const s = String(slotId || '').trim();
  const m = s.match(/^(.*)-(\d+)$/);
  if (!m) return null;
  const idx = Number(m[2]);
  if (!Number.isFinite(idx) || idx < 1) return null;
  return { relationType: m[1], slotIndex: idx };
}

async function buildShowcaseMomentsForPair(pairId) {
  const finishedSessions = await prisma.cookingSession.findMany({
    where: { pairId, status: 'finished' },
    orderBy: { endedAt: 'desc' },
    take: 80,
    select: {
      sessionId: true,
      dishName: true,
      endedAt: true,
      updatedAt: true,
      pairInShowcase: true,
      pairShowcaseComment: true,
      pairShowcasePhotoUrl: true
    }
  });
  return finishedSessions
    .filter((s) => {
      const c = String(s.pairShowcaseComment || '').trim();
      const p = String(s.pairShowcasePhotoUrl || '').trim();
      return Number(s.pairInShowcase) === 1 || c.length > 0 || p.length > 0;
    })
    .map((s) => {
      const c = String(s.pairShowcaseComment || '').trim();
      const p = String(s.pairShowcasePhotoUrl || '').trim();
      return {
        sessionId: s.sessionId,
        dishName: s.dishName || '未命名菜品',
        at: s.endedAt || s.updatedAt,
        comment: c || null,
        photoUrl: p || null
      };
    });
}

/** 分工：prep=备菜 cook=做菜 collab=合作（双方可同时 collab） */
const SESSION_ROLES = ['prep', 'cook', 'collab'];

function rolePickConflict(roleA, roleB) {
  if (!roleA || !roleB) return false;
  if (roleA === 'prep' && roleB === 'prep') return true;
  if (roleA === 'cook' && roleB === 'cook') return true;
  return false;
}

const PARTNER_CONFIRM_MS = 60 * 1000;
const COOK_INVITE_MS = 30 * 1000;

/** 等待对方确认分工超时 → expired */
async function maybeExpirePartnerConfirmation(sessionId) {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT "status", "partnerConfirmExpiresAt", "partnerConfirmInitiatorId" FROM "CookingSession" WHERE "sessionId" = ?`,
      sessionId
    );
    const row = rows && rows[0];
    if (!row || row.status !== 'awaiting_partner_confirm' || !row.partnerConfirmExpiresAt) return;
    if (new Date().getTime() <= new Date(row.partnerConfirmExpiresAt).getTime()) return;
    const timeoutActorId = Number(row.partnerConfirmInitiatorId);
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "status" = 'expired', "partnerConfirmExpiresAt" = NULL, "partnerConfirmInitiatorId" = NULL, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
      sessionId
    );
    await prisma.interactionEvent.create({
      data: {
        sessionId,
        eventType: 'session_partner_confirm_timeout',
        actorId: Number.isFinite(timeoutActorId) ? timeoutActorId : 1,
        meta: JSON.stringify({ reason: 'partner_confirm_timeout' })
      }
    }).catch(() => {});
  } catch (e) {
    console.error('maybeExpirePartnerConfirmation', sessionId, e.message);
  }
}

/** 进入做菜邀请超时 → 对方无响应状态 */
async function maybeExpireCookInvite(sessionId) {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT "status", "cookInviteExpiresAt", "cookInviteInitiatorId" FROM "CookingSession" WHERE "sessionId" = ?`,
      sessionId
    );
    const row = rows && rows[0];
    if (!row || row.status !== 'active' || !row.cookInviteExpiresAt || !row.cookInviteInitiatorId) return;
    if (new Date().getTime() <= new Date(row.cookInviteExpiresAt).getTime()) return;
    const initiatorId = Number(row.cookInviteInitiatorId);
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "cookInviteExpiresAt" = NULL, "cookInviteNoResponse" = 1, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
      sessionId
    );
    await prisma.interactionEvent
      .create({
        data: {
          sessionId,
          eventType: 'pair_cook_entry_timeout',
          actorId: Number.isFinite(initiatorId) ? initiatorId : 1,
          meta: JSON.stringify({ reason: 'cook_invite_timeout' })
        }
      })
      .catch(() => {});
  } catch (e) {
    console.error('maybeExpireCookInvite', sessionId, e.message);
  }
}

async function trackAnalytics(eventType, actorId, payload = {}) {
  const data = {
    eventType,
    actorId: actorId || null,
    pairId: payload.pairId || null,
    sessionId: payload.sessionId || null,
    source: payload.source || 'server',
    actorLocalDate: payload.actorLocalDate || null,
    idempotencyKey: payload.idempotencyKey || null,
    meta: payload.meta ? JSON.stringify(payload.meta) : null
  };
  if (data.idempotencyKey) {
    return prisma.analyticsEvent.upsert({
      where: { idempotencyKey: data.idempotencyKey },
      create: data,
      update: data
    });
  }
  return prisma.analyticsEvent.create({ data });
}

function trackAnalyticsSafe(eventType, actorId, payload = {}) {
  trackAnalytics(eventType, actorId, payload).catch(() => {});
}

function resolveLocalDate(clientTs, timezoneOffsetMinutes) {
  const ts = Number(clientTs) || Date.now();
  const offset = Number(timezoneOffsetMinutes) || 0;
  const shifted = new Date(ts - offset * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

async function ensureUserPair(userId) {
  const id = Number(userId);
  if (!Number.isFinite(id)) return null;
  return prisma.pairRelation.findFirst({
    where: {
      OR: [{ userAId: id }, { userBId: id }]
    }
  });
}

/** True if this pair row is exactly the two users (order-independent). */
function pairCoversBothUsers(pair, userId1, userId2) {
  if (!pair || userId1 == null || userId2 == null) return false;
  const a = Number(pair.userAId);
  const b = Number(pair.userBId);
  const u1 = Number(userId1);
  const u2 = Number(userId2);
  return (a === u1 && b === u2) || (a === u2 && b === u1);
}

function normalizeRelationType(relationType) {
  return RELATION_TYPES.includes(relationType) ? relationType : '自定义';
}

/** Raw 行键名在部分 SQLite 驱动下为小写，与 Prisma camelCase 不一致时会导致 { ...base, ...extras } 未覆盖 pairGroceryDone 等字段 */
const SESSION_EXTRAS_CANONICAL_KEYS = [
  'rolePickUserA',
  'rolePickUserB',
  'partnerConfirmExpiresAt',
  'partnerConfirmInitiatorId',
  'pairRecipeCart',
  'cookInviteExpiresAt',
  'cookInviteInitiatorId',
  'cookInviteNoResponse',
  'pairShoppingList',
  'pairGrocerySkipped',
  'pairGroceryDone',
  'pairPrepCookHandoff',
  'pairInShowcase',
  'pairShowcaseIntimacyDone',
  'pairShowcaseComment',
  'pairShowcasePhotoUrl'
];

function normalizeSessionExtrasRow(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const lowerToVal = {};
  for (const [k, v] of Object.entries(raw)) {
    lowerToVal[String(k).toLowerCase()] = v;
  }
  const out = {};
  for (const canon of SESSION_EXTRAS_CANONICAL_KEYS) {
    const v = lowerToVal[canon.toLowerCase()];
    if (v !== undefined) out[canon] = v;
  }
  return out;
}

/** 从 SQLite 读出分工相关列（与 generate 后的 Client 无关，避免缺列导致 Prisma update 失败） */
async function fetchSessionRoleExtras(sessionId) {
  try {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT "rolePickUserA", "rolePickUserB", "partnerConfirmExpiresAt", "partnerConfirmInitiatorId", "pairRecipeCart", "cookInviteExpiresAt", "cookInviteInitiatorId", "cookInviteNoResponse", "pairShoppingList", "pairGrocerySkipped", "pairGroceryDone", "pairPrepCookHandoff", "pairInShowcase", "pairShowcaseIntimacyDone", "pairShowcaseComment", "pairShowcasePhotoUrl" FROM "CookingSession" WHERE "sessionId" = ?`,
      sessionId
    );
    return rows && rows[0] ? normalizeSessionExtrasRow(rows[0]) : {};
  } catch (e) {
    console.error('fetchSessionRoleExtras', sessionId, e.message);
    return {};
  }
}

async function loadSessionMerged(sessionId) {
  const base = await prisma.cookingSession.findUnique({ where: { sessionId } });
  if (!base) return null;
  const extras = await fetchSessionRoleExtras(sessionId);
  return { ...base, ...extras };
}

function parsePairRecipeCart(raw) {
  try {
    const s = typeof raw === 'string' ? raw : '';
    const a = JSON.parse(s || '[]');
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

function parsePairShoppingList(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const s = typeof raw === 'string' ? raw : '';
    const a = JSON.parse(s || '[]');
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

function parsePairImmersiveSync(raw) {
  const empty = { prep: { checks: [], manual: [] }, cook: { checks: [] } };
  if (!raw || typeof raw !== 'string' || !String(raw).trim()) return empty;
  try {
    const o = JSON.parse(raw);
    return {
      prep: {
        checks: Array.isArray(o.prep?.checks) ? o.prep.checks.map((x) => Boolean(x)) : [],
        manual: Array.isArray(o.prep?.manual)
          ? o.prep.manual.map((x) => String(x || '').trim().slice(0, 120)).filter(Boolean)
          : []
      },
      cook: {
        checks: Array.isArray(o.cook?.checks) ? o.cook.checks.map((x) => Boolean(x)) : []
      }
    };
  } catch {
    return empty;
  }
}

function sanitizePrepImmersivePayload(p) {
  const manual = Array.isArray(p?.manual)
    ? p.manual.slice(0, 40).map((x) => String(x || '').trim().slice(0, 120)).filter(Boolean)
    : [];
  const checks = Array.isArray(p?.checks) ? p.checks.slice(0, 220).map((x) => Boolean(x)) : [];
  return { checks, manual };
}

function sanitizeCookImmersivePayload(p) {
  const checks = Array.isArray(p?.checks) ? p.checks.slice(0, 220).map((x) => Boolean(x)) : [];
  return { checks };
}

function canUserWritePrepImmersive(session, pair, userId) {
  const ra = String(session.rolePickUserA || '');
  const rb = String(session.rolePickUserB || '');
  const uid = Number(userId);
  if (ra === 'collab' && rb === 'collab') return true;
  const isA = Number(pair.userAId) === uid;
  const mine = isA ? ra : rb;
  return mine === 'prep';
}

function canUserWriteCookImmersive(session, pair, userId) {
  const ra = String(session.rolePickUserA || '');
  const rb = String(session.rolePickUserB || '');
  const uid = Number(userId);
  if (ra === 'collab' && rb === 'collab') return true;
  const isA = Number(pair.userAId) === uid;
  const mine = isA ? ra : rb;
  return mine === 'cook';
}

function shoppingListFullyChecked(items) {
  if (!items.length) return true;
  return items.every((x) => x && x.checked);
}

function sanitizeShowcaseText(s, maxLen) {
  let t = String(s || '')
    .trim()
    .slice(0, maxLen);
  t = t.replace(/</g, '').replace(/javascript:/gi, '').replace(/on\w+=/gi, '');
  return t;
}

async function buildSessionView(sessionId) {
  const session = await loadSessionMerged(sessionId);
  if (!session) return null;
  const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
  const steps = await prisma.sessionStepProgress.findMany({
    where: { sessionId },
    orderBy: { stepNo: 'asc' }
  });
  const events = await prisma.interactionEvent.findMany({
    where: { sessionId },
    orderBy: { ts: 'asc' }
  });
  const pairRecipeCart = parsePairRecipeCart(session.pairRecipeCart);
  const pairShoppingListItems = parsePairShoppingList(session.pairShoppingList);
  let partnerUserAName = null;
  let partnerUserBName = null;
  if (pair) {
    const [userA, userB] = await Promise.all([
      prisma.user.findUnique({ where: { id: pair.userAId }, select: { username: true } }),
      prisma.user.findUnique({ where: { id: pair.userBId }, select: { username: true } })
    ]);
    partnerUserAName = userA?.username || null;
    partnerUserBName = userB?.username || null;
  }
  const pairImmersiveSyncParsed = parsePairImmersiveSync(session.pairImmersiveSync);
  return {
    ...session,
    pairRecipeCart,
    pairShoppingList: pairShoppingListItems,
    pairImmersiveSync: pairImmersiveSyncParsed,
    pairIntimacyExp: pair ? pair.intimacyExp : null,
    pairIntimacyLevel: pair ? pair.intimacyLevel : null,
    userAId: pair ? pair.userAId : null,
    userBId: pair ? pair.userBId : null,
    displayNoteFromUserA: pair ? pair.displayNoteFromUserA : null,
    displayNoteFromUserB: pair ? pair.displayNoteFromUserB : null,
    partnerUserAName,
    partnerUserBName,
    steps,
    events
  };
}

router.post('/pair/invite', authMiddleware, async (req, res) => {
  try {
    const { inviteeId = null, relationType = null, remark = '' } = req.body || {};
    if (inviteeId && Number(inviteeId) === Number(req.user.id)) {
      return res.status(400).json({ error: '不能邀请自己' });
    }
    const inviteCode = `INV-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const invite = await prisma.pairInvite.create({
      data: {
        inviteCode,
        inviterId: req.user.id,
        inviteeId: inviteeId ? Number(inviteeId) : null,
        relationType: relationType ? String(relationType) : null,
        remark: remark ? String(remark) : '',
        status: 'pending'
      }
    });
    return res.status(201).json(invite);
  } catch (error) {
    return res.status(500).json({ error: '创建邀请失败' });
  }
});

router.post('/pair/bind', authMiddleware, async (req, res) => {
  try {
    const { inviteCode, relationType = '情侣', customRelationType = '', partnerNote = '' } = req.body;
    const invite = await prisma.pairInvite.findUnique({ where: { inviteCode } });
    if (!invite) return res.status(404).json({ error: '邀请码不存在或已失效' });
    if (invite.status !== 'pending') return res.status(400).json({ error: '该邀请已处理' });
    if (invite.inviterId === req.user.id) return res.status(400).json({ error: '不能和自己绑定' });
    if (invite.inviteeId && invite.inviteeId !== req.user.id) return res.status(403).json({ error: '该邀请不属于你' });

    const existsA = await ensureUserPair(invite.inviterId);
    const existsB = await ensureUserPair(req.user.id);
    if (existsA || existsB) return res.status(400).json({ error: '任一用户已绑定，请先解绑' });

    const noteB = String(partnerNote || '').trim().slice(0, 120);
    const relation = await prisma.pairRelation.create({
      data: {
        userAId: invite.inviterId,
        userBId: req.user.id,
        relationType: normalizeRelationType(relationType),
        customRelationType: relationType === '自定义' ? String(customRelationType || '') : '',
        ...(noteB ? { displayNoteFromUserB: noteB } : {})
      }
    });
    await prisma.pairInvite.update({
      where: { inviteCode },
      data: { status: 'accepted', respondedAt: new Date() }
    });
    trackAnalyticsSafe('pair_bind_success', req.user.id, { pairId: relation.pairId });
    return res.status(201).json(relation);
  } catch (error) {
    return res.status(500).json({ error: '绑定失败' });
  }
});

router.get('/pair/cards', authMiddleware, async (req, res) => {
  try {
    const groups = RELATION_CARD_LAYOUT.map((group) => ({
      relationType: group.relationType,
      cards: Array.from({ length: group.slots }).map((_, index) => ({
        slotId: `${group.relationType}-${index + 1}`,
        relationType: group.relationType,
        userId: null,
        username: '',
        remark: '',
        avatarUrl: null
      }))
    }));

    const pair = await ensureUserPair(req.user.id);
    if (pair) {
      const partnerId = pair.userAId === req.user.id ? pair.userBId : pair.userAId;
      const partner = await prisma.user.findUnique({
        where: { id: partnerId },
        select: { id: true, username: true }
      });
      const relationType = pair.relationType || '情侣';
      const targetGroup = groups.find((item) => item.relationType === relationType) || groups[0];
      targetGroup.cards[0] = {
        slotId: `${targetGroup.relationType}-1`,
        relationType: targetGroup.relationType,
        userId: partner?.id || partnerId,
        username: partner?.username || `用户${partnerId}`,
        remark: pair.customRelationType || '',
        avatarUrl: null,
        intimacyLevel: pair.intimacyLevel ?? 1,
        intimacyExp: pair.intimacyExp ?? 0
      };
    }

    return res.json({ groups });
  } catch (error) {
    return res.status(500).json({ error: '获取关系卡片失败' });
  }
});

router.get('/pair/invitations/inbox', authMiddleware, async (req, res) => {
  try {
    const invites = await prisma.pairInvite.findMany({
      where: {
        inviteeId: req.user.id,
        status: 'pending'
      },
      orderBy: { createdAt: 'desc' },
      take: 10
    });
    const inviterIds = [...new Set(invites.map((item) => item.inviterId))];
    const users = await prisma.user.findMany({
      where: { id: { in: inviterIds } },
      select: { id: true, username: true }
    });
    const nameMap = new Map(users.map((user) => [user.id, user.username]));
    const payload = invites.map((invite) => ({
      ...invite,
      inviterName: nameMap.get(invite.inviterId) || `用户${invite.inviterId}`
    }));
    return res.json({ invites: payload });
  } catch (error) {
    return res.status(500).json({ error: '获取邀请失败' });
  }
});

router.get('/pair/invitations/:inviteCode', authMiddleware, async (req, res) => {
  try {
    const invite = await prisma.pairInvite.findUnique({ where: { inviteCode: req.params.inviteCode } });
    if (!invite) return res.status(404).json({ error: '邀请不存在' });
    if (invite.inviterId !== req.user.id && invite.inviteeId !== req.user.id) {
      return res.status(403).json({ error: '无权限访问该邀请' });
    }
    return res.json(invite);
  } catch (error) {
    return res.status(500).json({ error: '获取邀请状态失败' });
  }
});

router.post('/pair/invitations/:inviteCode/respond', authMiddleware, async (req, res) => {
  try {
    const { action = 'reject', partnerNote = '' } = req.body || {};
    const invite = await prisma.pairInvite.findUnique({ where: { inviteCode: req.params.inviteCode } });
    if (!invite) return res.status(404).json({ error: '邀请不存在' });
    if (invite.status !== 'pending') return res.status(400).json({ error: '邀请已处理' });
    const uid = Number(req.user.id);
    const inviterId = Number(invite.inviterId);
    const inviteeId = invite.inviteeId != null ? Number(invite.inviteeId) : NaN;
    if (!Number.isFinite(inviteeId) || inviteeId !== uid) {
      return res.status(403).json({ error: '该邀请不属于你' });
    }
    if (!['accept', 'reject'].includes(action)) return res.status(400).json({ error: '无效响应动作' });

    if (action === 'reject') {
      const updated = await prisma.pairInvite.update({
        where: { inviteCode: invite.inviteCode },
        data: { status: 'rejected', respondedAt: new Date() }
      });
      return res.json(updated);
    }

    // 仅依据「当前用户」的绑定关系判断是否与邀请方已是同一对（避免 inviterId 类型/查询一侧为 null 导致误判）
    const pairSelf = await ensureUserPair(uid);
    if (pairSelf && pairCoversBothUsers(pairSelf, inviterId, uid)) {
      await prisma.pairInvite.update({
        where: { inviteCode: invite.inviteCode },
        data: { status: 'accepted', respondedAt: new Date() }
      });
      return res.json({ inviteCode: invite.inviteCode, status: 'accepted', relation: pairSelf });
    }

    const existsA = await ensureUserPair(inviterId);
    const existsB = await ensureUserPair(inviteeId);
    if (existsA || existsB) {
      await prisma.pairInvite.update({
        where: { inviteCode: invite.inviteCode },
        data: { status: 'expired', respondedAt: new Date() }
      });
      return res.status(400).json({ error: '任一用户已绑定，请先解绑' });
    }

    const relationType = normalizeRelationType(invite.relationType || '情侣');
    const noteB = String(partnerNote || '').trim().slice(0, 120);
    const relation = await prisma.pairRelation.create({
      data: {
        userAId: invite.inviterId,
        userBId: invite.inviteeId,
        relationType,
        customRelationType: relationType === '自定义' ? String(invite.remark || '') : '',
        ...(noteB ? { displayNoteFromUserB: noteB } : {})
      }
    });
    await prisma.pairInvite.update({
      where: { inviteCode: invite.inviteCode },
      data: { status: 'accepted', respondedAt: new Date() }
    });
    trackAnalyticsSafe('pair_bind_success', req.user.id, { pairId: relation.pairId });
    return res.json({ inviteCode: invite.inviteCode, status: 'accepted', relation });
  } catch (error) {
    return res.status(500).json({ error: '处理邀请失败' });
  }
});

router.post('/pair/unbind', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '当前未绑定双人关系' });
    await prisma.pairRelation.delete({ where: { pairId: pair.pairId } });
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: '解绑失败' });
  }
});

router.patch('/pair/relation-type', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '当前用户未绑定双人关系' });
    const { relationType = '情侣', customRelationType = '' } = req.body;
    const updated = await prisma.pairRelation.update({
      where: { pairId: pair.pairId },
      data: {
        relationType: normalizeRelationType(relationType),
        customRelationType: relationType === '自定义' ? String(customRelationType || '') : ''
      }
    });
    return res.json(updated);
  } catch (error) {
    return res.status(500).json({ error: '更新关系类型失败' });
  }
});

router.patch('/pair/partner-display-note', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '当前用户未绑定双人关系' });
    const note = String(req.body?.partnerNote ?? '').trim().slice(0, 120);
    const uid = Number(req.user.id);
    const isA = uid === Number(pair.userAId);
    const updated = await prisma.pairRelation.update({
      where: { pairId: pair.pairId },
      data:
        isA
          ? { displayNoteFromUserA: note === '' ? null : note }
          : { displayNoteFromUserB: note === '' ? null : note }
    });
    return res.json(updated);
  } catch (error) {
    console.error('partner-display-note', error);
    return res.status(500).json({ error: '更新给对方备注失败' });
  }
});

router.get('/dishes/recommend', authMiddleware, (req, res) => {
  const dishes = shuffleCopy(DISH_POOL).slice(0, 3);
  return res.json({ dishes, mode: 'random' });
});

router.post('/match/swipe', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '当前用户未绑定双人关系' });
    const { dishId, action } = req.body;
    if (!dishId || !['like', 'dislike'].includes(action)) {
      return res.status(400).json({ error: '参数错误' });
    }

    await prisma.dishSwipe.upsert({
      where: {
        pairId_dishId_actorId: {
          pairId: pair.pairId,
          dishId,
          actorId: req.user.id
        }
      },
      create: { pairId: pair.pairId, dishId, actorId: req.user.id, action },
      update: { action }
    });

    const swipes = await prisma.dishSwipe.findMany({
      where: { pairId: pair.pairId, dishId }
    });
    const a = swipes.find((item) => item.actorId === pair.userAId)?.action || null;
    const b = swipes.find((item) => item.actorId === pair.userBId)?.action || null;
    const consensus = a === 'like' && b === 'like';
    if (consensus) {
      trackAnalyticsSafe('dish_consensus_reached', req.user.id, {
        pairId: pair.pairId,
        meta: { dishId }
      });
    }
    return res.json({ consensus, a, b });
  } catch (error) {
    return res.status(500).json({ error: '提交匹配结果失败' });
  }
});

router.post('/dishes/blacklist', authMiddleware, async (req, res) => {
  try {
    const { dishId } = req.body;
    if (!dishId) return res.status(400).json({ error: 'dishId 必填' });
    const row = await prisma.dishPreferenceBlacklist.upsert({
      where: {
        userId_dishId: {
          userId: req.user.id,
          dishId
        }
      },
      create: { userId: req.user.id, dishId },
      update: {}
    });
    return res.status(201).json(row);
  } catch (error) {
    return res.status(500).json({ error: '新增黑名单失败' });
  }
});

router.get('/dishes/blacklist/check', authMiddleware, async (req, res) => {
  try {
    const { dishId } = req.query;
    if (!dishId) return res.status(400).json({ error: 'dishId 必填' });
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '当前用户未绑定双人关系' });

    const hits = await prisma.dishPreferenceBlacklist.findMany({
      where: {
        dishId: String(dishId),
        userId: { in: [pair.userAId, pair.userBId] }
      }
    });
    const aHit = hits.some((item) => item.userId === pair.userAId);
    const bHit = hits.some((item) => item.userId === pair.userBId);
    if (aHit || bHit) {
      trackAnalyticsSafe('dish_blacklist_hit', req.user.id, {
        pairId: pair.pairId,
        meta: { dishId: String(dishId), aHit, bHit, blocked: aHit && bHit }
      });
    }
    return res.json({
      dishId: String(dishId),
      hit: aHit || bHit,
      blocked: aHit && bHit,
      aHit,
      bHit
    });
  } catch (error) {
    return res.status(500).json({ error: '黑名单检查失败' });
  }
});

router.post('/cards/use', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '当前用户未绑定双人关系' });
    if (pair.listenToMeCardCount < 1) return res.status(400).json({ error: '卡片不足' });
    const updated = await prisma.pairRelation.update({
      where: { pairId: pair.pairId },
      data: { listenToMeCardCount: { decrement: 1 } }
    });
    trackAnalyticsSafe('card_listen_to_me_used', req.user.id, { pairId: updated.pairId });
    return res.json({
      pairId: updated.pairId,
      listenToMeCardCount: updated.listenToMeCardCount
    });
  } catch (error) {
    return res.status(500).json({ error: '使用卡片失败' });
  }
});

router.post('/sessions', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '当前用户未绑定双人关系' });
    const dishId = req.body?.dishId != null && String(req.body.dishId).trim()
      ? String(req.body.dishId).trim()
      : 'pair-default';
    const dishName = req.body?.dishName ? String(req.body.dishName) : '双人协作';

    const inFlight = await prisma.cookingSession.findFirst({
      where: {
        pairId: pair.pairId,
        status: { in: ['awaiting_roles', 'awaiting_partner_confirm'] }
      },
      orderBy: { createdAt: 'desc' }
    });
    if (inFlight) {
      await maybeExpirePartnerConfirmation(inFlight.sessionId);
      const refreshed = await prisma.cookingSession.findUnique({ where: { sessionId: inFlight.sessionId } });
      if (
        refreshed &&
        (refreshed.status === 'awaiting_roles' || refreshed.status === 'awaiting_partner_confirm')
      ) {
        /** 否则 GET /pair/active-session 仍返回旧 active，全局轮询会覆盖分工页的 awaiting 会话 */
        await prisma.cookingSession.updateMany({
          where: { pairId: pair.pairId, status: 'active' },
          data: { status: 'cancelled', endedAt: new Date() }
        });
        return res.status(200).json(await buildSessionView(refreshed.sessionId));
      }
    }

    await prisma.cookingSession.updateMany({
      where: { pairId: pair.pairId, status: 'active' },
      data: { status: 'cancelled', endedAt: new Date() }
    });

    const session = await prisma.cookingSession.create({
      data: {
        pairId: pair.pairId,
        dishId,
        dishName: dishName || '双人协作',
        status: 'awaiting_roles',
        currentStepNo: 1
      }
    });

    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'session_created',
        actorId: req.user.id
      }
    });
    trackAnalyticsSafe('session_created', req.user.id, {
      pairId: pair.pairId,
      sessionId: session.sessionId
    });

    return res.status(201).json(await buildSessionView(session.sessionId));
  } catch (error) {
    return res.status(500).json({ error: '创建会话失败' });
  }
});

router.get('/sessions/:id', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const view = await buildSessionView(req.params.id);
    if (!view) return res.status(404).json({ error: '会话不存在' });
    return res.json(view);
  } catch (error) {
    return res.status(500).json({ error: '获取会话失败' });
  }
});

router.post('/sessions/:id/recipe-cart', authMiddleware, async (req, res) => {
  try {
    const dishId = String(req.body?.dishId || '').trim();
    const dishName = String(req.body?.dishName || '').trim();
    const action = String(req.body?.action || 'add').toLowerCase();
    if (!dishId || !dishName) {
      return res.status(400).json({ error: '菜品信息不完整' });
    }
    if (action !== 'add' && action !== 'remove') {
      return res.status(400).json({ error: '无效操作' });
    }
    await maybeExpirePartnerConfirmation(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '当前阶段不可使用选菜栏' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    let cart = parsePairRecipeCart(session.pairRecipeCart);
    if (action === 'remove') {
      cart = cart.filter((item) => String(item.dishId) !== dishId);
    } else if (!cart.some((item) => String(item.dishId) === dishId)) {
      cart.push({
        dishId,
        dishName,
        userId: uid,
        ts: Date.now()
      });
    }
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "pairRecipeCart" = ?, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
      JSON.stringify(cart),
      session.sessionId
    );
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('recipe-cart', error);
    return res.status(500).json({ error: '更新选菜栏失败' });
  }
});

router.post('/sessions/:id/recipe-recommend', authMiddleware, async (req, res) => {
  try {
    const dishId = String(req.body?.dishId || '').trim();
    const dishName = String(req.body?.dishName || '').trim();
    if (!dishId || !dishName) {
      return res.status(400).json({ error: '菜品信息不完整' });
    }
    await maybeExpirePartnerConfirmation(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '当前阶段不可推荐菜品' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    const remarkRaw =
      uid === Number(pair.userAId)
        ? pair.displayNoteFromUserA
        : pair.displayNoteFromUserB;
    const remark = String(remarkRaw || '').trim().slice(0, 120);
    const recommender = await prisma.user.findUnique({
      where: { id: uid },
      select: { username: true }
    });
    const fromUsername = recommender && recommender.username ? String(recommender.username) : '队友';
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'pair_recipe_recommend',
        actorId: uid,
        meta: JSON.stringify({ dishId, dishName, remark, fromUsername })
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('recipe-recommend', error);
    return res.status(500).json({ error: '推荐发送失败' });
  }
});

async function handleSessionDishUpdate(req, res) {
  try {
    const dishId = String(req.body?.dishId || '').trim();
    let dishName = String(req.body?.dishName || '').trim();
    if (!dishId) {
      return res.status(400).json({ error: '请选择菜品' });
    }
    if (!dishName) dishName = '双人协作';
    await maybeExpirePartnerConfirmation(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '会话尚未进入做菜准备阶段' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    await prisma.cookingSession.update({
      where: { sessionId: session.sessionId },
      data: { dishId, dishName }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('session-dish', error);
    return res.status(500).json({ error: '更新本场菜品失败' });
  }
}

router.patch('/sessions/:id/dish', authMiddleware, handleSessionDishUpdate);
router.post('/sessions/:id/dish', authMiddleware, handleSessionDishUpdate);

router.get('/pair/active-session', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.json(null);
    /** 分工/确认中的会话优先于做菜中的会话，避免旧 active 覆盖前端 PairSelect 状态 */
    const setup = await prisma.cookingSession.findFirst({
      where: {
        pairId: pair.pairId,
        status: { in: ['awaiting_roles', 'awaiting_partner_confirm'] }
      },
      orderBy: { createdAt: 'desc' }
    });
    if (setup) {
      await maybeExpirePartnerConfirmation(setup.sessionId);
      return res.json(await buildSessionView(setup.sessionId));
    }
    const active = await prisma.cookingSession.findFirst({
      where: { pairId: pair.pairId, status: 'active' },
      orderBy: { createdAt: 'desc' }
    });
    if (!active) return res.json(null);
    await maybeExpirePartnerConfirmation(active.sessionId);
    await maybeExpireCookInvite(active.sessionId);
    return res.json(await buildSessionView(active.sessionId));
  } catch (error) {
    return res.status(500).json({ error: '获取当前会话失败' });
  }
});

router.post('/sessions/:id/announce-cook-entry', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '会话未处于做菜阶段' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    const expiresAt = new Date(Date.now() + COOK_INVITE_MS);
    const expiresIso = expiresAt.toISOString();
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "cookInviteExpiresAt" = ?, "cookInviteInitiatorId" = ?, "cookInviteNoResponse" = 0, "updatedAt" = datetime('now') WHERE "sessionId" = ? AND "status" = 'active'`,
      expiresIso,
      uid,
      session.sessionId
    );
    const initiatorRemark =
      uid === Number(pair.userAId)
        ? String(pair.displayNoteFromUserA || '').trim()
        : String(pair.displayNoteFromUserB || '').trim();
    const who = await prisma.user.findUnique({
      where: { id: uid },
      select: { username: true }
    });
    const fromUsername = who && who.username ? String(who.username) : '队友';
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'pair_cook_entry_invited',
        actorId: uid,
        meta: JSON.stringify({
          expiresAt: expiresIso,
          initiatorId: uid,
          fromUsername,
          remark: initiatorRemark.slice(0, 120)
        })
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('announce-cook-entry', error);
    return res.status(500).json({ error: '发起邀请失败' });
  }
});

router.post('/sessions/:id/cook-invite-ack', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '会话未处于做菜阶段' });
    }
    if (!session.cookInviteExpiresAt) {
      return res.status(400).json({ error: '邀请已超时或不存在' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    const ini = Number(session.cookInviteInitiatorId);
    if (!ini) return res.status(400).json({ error: '当前没有待响应的邀请' });
    if (uid === ini) return res.status(400).json({ error: '请由对方确认' });
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "cookInviteExpiresAt" = NULL, "cookInviteInitiatorId" = NULL, "cookInviteNoResponse" = 0, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
      session.sessionId
    );
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'pair_cook_entry_ack',
        actorId: uid,
        meta: JSON.stringify({})
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('cook-invite-ack', error);
    return res.status(500).json({ error: '确认失败' });
  }
});

router.post('/sessions/:id/cook-invite-remind', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ error: '会话未处于做菜阶段' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    const ini = Number(session.cookInviteInitiatorId);
    const noResp = Number(session.cookInviteNoResponse) || 0;
    if (uid !== ini) return res.status(403).json({ error: '仅发起邀请方可提醒' });
    if (noResp !== 1) return res.status(400).json({ error: '当前无需提醒' });
    const expiresAt = new Date(Date.now() + COOK_INVITE_MS);
    const expiresIso = expiresAt.toISOString();
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "cookInviteExpiresAt" = ?, "cookInviteInitiatorId" = ?, "cookInviteNoResponse" = 0, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
      expiresIso,
      ini,
      session.sessionId
    );
    const initiatorRemark =
      ini === Number(pair.userAId)
        ? String(pair.displayNoteFromUserA || '').trim()
        : String(pair.displayNoteFromUserB || '').trim();
    const who = await prisma.user.findUnique({
      where: { id: ini },
      select: { username: true }
    });
    const fromUsername = who && who.username ? String(who.username) : '队友';
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'pair_cook_entry_remind',
        actorId: uid,
        meta: JSON.stringify({
          expiresAt: expiresIso,
          remark: initiatorRemark.slice(0, 120),
          fromUsername
        })
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('cook-invite-remind', error);
    return res.status(500).json({ error: '提醒失败' });
  }
});

router.post('/sessions/:id/cook-invite-abort', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    const ini = Number(session.cookInviteInitiatorId);
    const noResp = Number(session.cookInviteNoResponse) || 0;
    if (uid !== ini) return res.status(403).json({ error: '仅发起邀请方可结束' });
    if (noResp !== 1) return res.status(400).json({ error: '当前不可结束' });
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "status" = 'cancelled', "endedAt" = datetime('now'), "cookInviteExpiresAt" = NULL, "cookInviteInitiatorId" = NULL, "cookInviteNoResponse" = 0, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
      session.sessionId
    );
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'pair_cook_entry_aborted',
        actorId: uid,
        meta: JSON.stringify({ reason: 'cook_invite_abort' })
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('cook-invite-abort', error);
    return res.status(500).json({ error: '结束失败' });
  }
});

/** 任意一方主动中断双人流程（分工 / 待确认 / 做菜中） */
router.post('/sessions/:id/abort-pair-flow', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    const aId = Number(pair.userAId);
    const bId = Number(pair.userBId);
    if (uid !== aId && uid !== bId) return res.status(403).json({ error: '无操作权限' });

    const st = String(session.status || '');
    const abortable = ['awaiting_roles', 'awaiting_partner_confirm', 'active'].includes(st);
    if (!abortable) {
      return res.status(400).json({ error: '当前会话已结束或无法中断' });
    }

    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "status" = 'cancelled', "endedAt" = datetime('now'), "partnerConfirmExpiresAt" = NULL, "partnerConfirmInitiatorId" = NULL, "cookInviteExpiresAt" = NULL, "cookInviteInitiatorId" = NULL, "cookInviteNoResponse" = 0, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
      session.sessionId
    );
    await prisma.interactionEvent
      .create({
        data: {
          sessionId: session.sessionId,
          eventType: 'pair_flow_aborted',
          actorId: uid,
          meta: JSON.stringify({ reason: 'user_exit', priorStatus: st })
        }
      })
      .catch(() => {});
    trackAnalyticsSafe('pair_flow_aborted', uid, { sessionId: session.sessionId, pairId: session.pairId });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('abort-pair-flow', error);
    return res.status(500).json({ error: '中断失败' });
  }
});

router.post('/sessions/:id/role-pick', authMiddleware, async (req, res) => {
  try {
    const role = String(req.body?.role || '').trim();
    if (!SESSION_ROLES.includes(role)) {
      return res.status(400).json({ error: '无效分工类型' });
    }
    await maybeExpirePartnerConfirmation(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'awaiting_roles') {
      return res.status(400).json({ error: '当前阶段不可修改分工' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    const aId = Number(pair.userAId);
    const bId = Number(pair.userBId);
    if (uid !== aId && uid !== bId) return res.status(403).json({ error: '无操作权限' });
    const isA = uid === aId;
    const otherPick = isA ? session.rolePickUserB : session.rolePickUserA;
    if (role === 'prep' && otherPick === 'prep') {
      return res.status(400).json({ error: '对方已选择备菜，该项不可再选' });
    }
    if (role === 'cook' && otherPick === 'cook') {
      return res.status(400).json({ error: '对方已选择做菜，该项不可再选' });
    }
    const col = isA ? 'rolePickUserA' : 'rolePickUserB';
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "${col}" = ?, "updatedAt" = datetime('now') WHERE "sessionId" = ? AND "status" = 'awaiting_roles'`,
      role,
      session.sessionId
    );
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'session_role_picked',
        actorId: uid,
        meta: JSON.stringify({ role })
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('role-pick', error);
    return res.status(500).json({ error: '提交分工失败' });
  }
});

router.post('/sessions/:id/roles-confirm', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    let session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    if (session.status === 'active') {
      return res.json(await buildSessionView(session.sessionId));
    }
    if (session.status === 'expired') {
      return res.status(410).json({ error: '会话已超时结束' });
    }

    if (!session.rolePickUserA || !session.rolePickUserB) {
      return res.status(400).json({ error: '请等待双方各选一种分工' });
    }
    if (rolePickConflict(session.rolePickUserA, session.rolePickUserB)) {
      return res.status(400).json({ error: '分工冲突：备菜与做菜不可由双方同时选择' });
    }

    if (session.status === 'awaiting_roles') {
      const expiresAt = new Date(Date.now() + PARTNER_CONFIRM_MS);
      const expiresIso = expiresAt.toISOString();
      await prisma.$executeRawUnsafe(
        `UPDATE "CookingSession" SET "status" = 'awaiting_partner_confirm', "partnerConfirmInitiatorId" = ?, "partnerConfirmExpiresAt" = ?, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
        uid,
        expiresIso,
        session.sessionId
      );
      await prisma.interactionEvent.create({
        data: {
          sessionId: session.sessionId,
          eventType: 'session_roles_confirm_requested',
          actorId: uid,
          meta: JSON.stringify({ expiresAt: expiresAt.toISOString() })
        }
      });
      return res.json(await buildSessionView(session.sessionId));
    }

    if (session.status === 'awaiting_partner_confirm') {
      const initiator = Number(session.partnerConfirmInitiatorId);
      if (uid === initiator) {
        return res.status(400).json({ error: '请等待对方在 60 秒内确认' });
      }
      if (!session.partnerConfirmExpiresAt || new Date() > new Date(session.partnerConfirmExpiresAt)) {
        await maybeExpirePartnerConfirmation(session.sessionId);
        session = await loadSessionMerged(session.sessionId);
        if (session.status === 'expired') {
          return res.status(410).json({ error: '确认已超时，请重新开始双人流程' });
        }
        return res.status(400).json({ error: '当前不可确认分工' });
      }

      let idempotentSecondConfirm = false;
      try {
        await prisma.$transaction(
          async (tx) => {
            const changed = await tx.$executeRawUnsafe(
              `UPDATE "CookingSession" SET "status" = 'active', "currentStepNo" = 1, "partnerConfirmExpiresAt" = NULL, "partnerConfirmInitiatorId" = NULL, "pairGroceryDone" = 0, "pairGrocerySkipped" = 0, "pairShoppingList" = '[]', "pairPrepCookHandoff" = 0, "pairInShowcase" = 0, "pairShowcaseIntimacyDone" = 0, "pairShowcaseComment" = NULL, "pairShowcasePhotoUrl" = NULL, "updatedAt" = datetime('now') WHERE "sessionId" = ? AND "status" = 'awaiting_partner_confirm'`,
              session.sessionId
            );
            if (!Number(changed)) {
              const cur = await tx.cookingSession.findUnique({
                where: { sessionId: session.sessionId }
              });
              if (cur && cur.status === 'active') {
                idempotentSecondConfirm = true;
                return;
              }
              if (cur && cur.status === 'expired') {
                throw Object.assign(new Error('expired'), { rolesConfirmCode: 'expired' });
              }
              throw Object.assign(new Error('not_awaiting'), { rolesConfirmCode: 'not_awaiting' });
            }
            const cnt = await tx.sessionStepProgress.count({
              where: { sessionId: session.sessionId }
            });
            if (cnt === 0) {
              for (let index = 0; index < DEFAULT_STEPS.length; index++) {
                const name = DEFAULT_STEPS[index];
                await tx.sessionStepProgress.create({
                  data: {
                    sessionId: session.sessionId,
                    stepNo: index + 1,
                    stepName: name
                  }
                });
              }
            }
            await tx.interactionEvent.create({
              data: {
                sessionId: session.sessionId,
                eventType: 'session_roles_confirmed',
                actorId: uid,
                meta: JSON.stringify({
                  rolePickUserA: String(session.rolePickUserA),
                  rolePickUserB: String(session.rolePickUserB)
                })
              }
            });
          },
          { timeout: 10000 }
        );
      } catch (e) {
        if (e && e.rolesConfirmCode === 'expired') {
          return res.status(410).json({ error: '确认已超时，请重新开始双人流程' });
        }
        if (e && e.rolesConfirmCode === 'not_awaiting') {
          return res.status(400).json({ error: '当前不可确认分工' });
        }
        throw e;
      }
      if (!idempotentSecondConfirm) {
        trackAnalyticsSafe('pair_roles_confirmed', req.user.id, {
          pairId: pair.pairId,
          sessionId: session.sessionId
        });
      }
      return res.json(await buildSessionView(session.sessionId));
    }

    return res.status(400).json({ error: '当前不可确认分工' });
  } catch (error) {
    console.error('roles-confirm', error?.message || error);
    return res.status(500).json({ error: '确认分工失败' });
  }
});

router.post('/sessions/:id/step-complete', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '会话尚未进入做菜环节' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });

    const stepNo = Number(req.body.stepNo || session.currentStepNo);
    const step = await prisma.sessionStepProgress.findUnique({
      where: {
        sessionId_stepNo: {
          sessionId: session.sessionId,
          stepNo
        }
      }
    });
    if (!step) return res.status(400).json({ error: '步骤不存在' });

    const gDone = Number(session.pairGroceryDone) || 0;
    if (stepNo === 1 && gDone !== 1) {
      return res.status(400).json({ error: '请先完成或跳过采购清单' });
    }

    const patch = {};
    if (req.user.id === pair.userAId) patch.aDone = true;
    if (req.user.id === pair.userBId) patch.bDone = true;
    if (!Object.keys(patch).length) return res.status(403).json({ error: '无操作权限' });
    const beforeDoneCount = (step.aDone ? 1 : 0) + (step.bDone ? 1 : 0);
    const updatedStep = await prisma.sessionStepProgress.update({
      where: { id: step.id },
      data: patch
    });
    const afterDoneCount = (updatedStep.aDone ? 1 : 0) + (updatedStep.bDone ? 1 : 0);
    const ra = String(session.rolePickUserA || '');
    const rb = String(session.rolePickUserB || '');
    if (ra === 'collab' && rb === 'collab' && beforeDoneCount === 0 && afterDoneCount === 1) {
      await prisma.interactionEvent.create({
        data: {
          sessionId: session.sessionId,
          eventType: 'pair_collab_step_first_done',
          actorId: Number(req.user.id),
          meta: JSON.stringify({ stepNo, stepName: String(step.stepName || '') })
        }
      });
    }

    let advanced = false;
    let prepHandoffStarted = false;
    if (updatedStep.aDone && updatedStep.bDone) {
      const prepCookSplit =
        (ra === 'prep' && rb === 'cook') || (ra === 'cook' && rb === 'prep');
      const handoffPending = Number(session.pairPrepCookHandoff) === 1;

      if (prepCookSplit && stepNo === 1 && session.currentStepNo === 1 && !handoffPending) {
        await prisma.$executeRawUnsafe(
          `UPDATE "CookingSession" SET "pairPrepCookHandoff" = 1, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
          session.sessionId
        );
        const cookUid = ra === 'cook' ? Number(pair.userAId) : Number(pair.userBId);
        const prepUid = ra === 'prep' ? Number(pair.userAId) : Number(pair.userBId);
        const prepUser = await prisma.user.findUnique({ where: { id: prepUid }, select: { username: true } });
        const prepRemark =
          prepUid === Number(pair.userAId)
            ? String(pair.displayNoteFromUserA || '').trim()
            : String(pair.displayNoteFromUserB || '').trim();
        await prisma.interactionEvent.create({
          data: {
            sessionId: session.sessionId,
            eventType: 'pair_prep_handoff',
            actorId: Number(req.user.id),
            meta: JSON.stringify({
              cookUserId: cookUid,
              prepUsername: prepUser?.username || '队友',
              prepRemark: prepRemark.slice(0, 120)
            })
          }
        });
        prepHandoffStarted = true;
      } else {
        const blockedAdvance =
          prepCookSplit && session.currentStepNo === 1 && stepNo === 1 && handoffPending;
        if (!blockedAdvance && session.currentStepNo === stepNo && stepNo < DEFAULT_STEPS.length) {
          await prisma.cookingSession.update({
            where: { sessionId: session.sessionId },
            data: { currentStepNo: stepNo + 1 }
          });
          advanced = true;
        }
      }
      if (!prepHandoffStarted) {
        await prisma.interactionEvent.create({
          data: {
            sessionId: session.sessionId,
            eventType: 'step_dual_confirm_passed',
            actorId: req.user.id,
            meta: JSON.stringify({ stepNo })
          }
        });
        trackAnalyticsSafe('step_dual_confirm_passed', req.user.id, {
          pairId: pair.pairId,
          sessionId: session.sessionId,
          meta: { stepNo }
        });
      }
    }
    const latest = await prisma.cookingSession.findUnique({ where: { sessionId: session.sessionId } });
    return res.json({
      sessionId: session.sessionId,
      step: updatedStep,
      currentStepNo: latest.currentStepNo,
      advanced,
      prepHandoff: prepHandoffStarted
    });
  } catch (error) {
    return res.status(500).json({ error: '更新步骤失败' });
  }
});

async function handleShoppingListUpdate(req, res) {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ error: '会话未处于做菜阶段' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    const gDone = Number(session.pairGroceryDone) || 0;
    if (gDone === 1) return res.status(400).json({ error: '采购阶段已结束' });
    const rawItems = req.body?.items;
    const items = Array.isArray(rawItems) ? rawItems : [];
    const normalized = items.slice(0, 80).map((it, i) => ({
      id: String(it?.id || `i-${i}`).slice(0, 40),
      text: String(it?.text || '').trim().slice(0, 120),
      checked: Boolean(it?.checked)
    }));
    await prisma.cookingSession.update({
      where: { sessionId: session.sessionId },
      data: { pairShoppingList: JSON.stringify(normalized) }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('shopping-list', error);
    return res.status(500).json({ error: '保存采购清单失败' });
  }
}

router.patch('/sessions/:id/shopping-list', authMiddleware, handleShoppingListUpdate);
router.post('/sessions/:id/shopping-list', authMiddleware, handleShoppingListUpdate);

router.post('/sessions/:id/grocery-skip', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ error: '会话未处于做菜阶段' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    const gDone = Number(session.pairGroceryDone) || 0;
    if (gDone === 1) return res.status(400).json({ error: '采购阶段已结束' });
    await prisma.cookingSession.update({
      where: { sessionId: session.sessionId },
      data: { pairGrocerySkipped: 1, pairGroceryDone: 1 }
    });
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'pair_grocery_skipped',
        actorId: uid,
        meta: JSON.stringify({})
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('grocery-skip', error);
    return res.status(500).json({ error: '跳过失败' });
  }
});

router.post('/sessions/:id/grocery-complete', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ error: '会话未处于做菜阶段' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    const gDone = Number(session.pairGroceryDone) || 0;
    if (gDone === 1) return res.status(400).json({ error: '采购阶段已结束' });
    const items = parsePairShoppingList(session.pairShoppingList);
    if (!shoppingListFullyChecked(items)) {
      return res.status(400).json({ error: '请勾选全部采购项或清空清单后再完成' });
    }
    await prisma.cookingSession.update({
      where: { sessionId: session.sessionId },
      data: { pairGroceryDone: 1 }
    });
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'pair_grocery_done',
        actorId: uid,
        meta: JSON.stringify({})
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('grocery-complete', error);
    return res.status(500).json({ error: '提交失败' });
  }
});

router.post('/sessions/:id/immersive-sync', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ error: '会话未处于做菜阶段' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }

    const curStep = await prisma.sessionStepProgress.findUnique({
      where: {
        sessionId_stepNo: {
          sessionId: session.sessionId,
          stepNo: Number(session.currentStepNo) || 1
        }
      }
    });
    const stepName = String(curStep?.stepName || '');
    const merged = parsePairImmersiveSync(session.pairImmersiveSync);
    let wrote = false;

    if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'prep')) {
      if (stepName !== '备菜') {
        return res.status(400).json({ error: '当前不是备菜大步骤' });
      }
      if (!canUserWritePrepImmersive(session, pair, uid)) {
        return res.status(403).json({ error: '仅备菜方可更新备菜进度' });
      }
      merged.prep = sanitizePrepImmersivePayload(req.body.prep);
      wrote = true;
    }
    if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'cook')) {
      if (stepName !== '烹饪') {
        return res.status(400).json({ error: '当前不是烹饪大步骤' });
      }
      if (!canUserWriteCookImmersive(session, pair, uid)) {
        return res.status(403).json({ error: '仅做菜方可更新烹饪进度' });
      }
      merged.cook = sanitizeCookImmersivePayload(req.body.cook);
      wrote = true;
    }

    if (!wrote) return res.status(400).json({ error: '请在 body 中提供 prep 或 cook' });

    try {
      await prisma.cookingSession.update({
        where: { sessionId: session.sessionId },
        data: { pairImmersiveSync: JSON.stringify(merged) }
      });
    } catch (updErr) {
      const um = String(updErr?.message || '');
      if (/pairImmersiveSync|Unknown column|does not exist|no such column/i.test(um)) {
        return res.status(503).json({
          error:
            '数据库尚未添加进度同步列：请在 backend 目录执行 npx prisma migrate deploy（或执行 migrations 中的 pair_immersive_sync SQL）后重启服务'
        });
      }
      throw updErr;
    }
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('immersive-sync', error);
    return res.status(500).json({ error: '同步失败' });
  }
});

router.post('/sessions/:id/prep-handoff-ack', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ error: '会话未处于做菜阶段' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    const ra = String(session.rolePickUserA || '');
    const rb = String(session.rolePickUserB || '');
    let cookUid = null;
    if (ra === 'prep' && rb === 'cook') cookUid = Number(pair.userBId);
    else if (ra === 'cook' && rb === 'prep') cookUid = Number(pair.userAId);
    if (cookUid == null || uid !== cookUid) {
      return res.status(403).json({ error: '仅做菜方可确认开始烹饪步骤' });
    }
    if (Number(session.pairPrepCookHandoff) !== 1) {
      return res.status(400).json({ error: '当前无需确认' });
    }
    await prisma.$executeRawUnsafe(
      `UPDATE "CookingSession" SET "pairPrepCookHandoff" = 0, "currentStepNo" = 2, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
      session.sessionId
    );
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'pair_prep_handoff_ack',
        actorId: uid,
        meta: JSON.stringify({})
      }
    });
    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('prep-handoff-ack', error);
    return res.status(500).json({ error: '确认失败' });
  }
});

router.post('/sessions/:id/showcase-enter', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ error: '会话未处于做菜阶段' });
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }
    const steps = await prisma.sessionStepProgress.findMany({
      where: { sessionId: session.sessionId },
      orderBy: { stepNo: 'asc' }
    });
    const allDone = steps.length > 0 && steps.every((s) => s.aDone && s.bDone);
    if (!allDone) return res.status(400).json({ error: '请先完成全部步骤' });
    const comment = sanitizeShowcaseText(req.body?.comment, 500);
    const photoUrl = sanitizeShowcaseText(req.body?.photoUrl, 2000);

    const intimacyDone = Number(session.pairShowcaseIntimacyDone) === 1;
    if (!intimacyDone) {
      await prisma.$transaction(async (tx) => {
        const pRow = await tx.pairRelation.findUnique({ where: { pairId: pair.pairId } });
        const prevCoop = Math.max(0, Number(pRow?.pairCoopDishCount) || 0);
        const coopTotalAfter = prevCoop + 1;
        const listenMilestone = coopTotalAfter > 0 && coopTotalAfter % 10 === 0;
        await tx.pairRelation.update({
          where: { pairId: pair.pairId },
          data: {
            intimacyExp: { increment: 10 },
            pairCoopDishCount: coopTotalAfter,
            ...(listenMilestone ? { listenToMeCardCount: { increment: 2 } } : {})
          }
        });
        await tx.interactionEvent.create({
          data: {
            sessionId: session.sessionId,
            eventType: 'pair_showcase_entered',
            actorId: uid,
            meta: JSON.stringify({
              gainedIntimacy: 10,
              pairCoopDishCount: coopTotalAfter,
              listenToMeMilestone: listenMilestone
            })
          }
        });
        if (listenMilestone) {
          await tx.interactionEvent.create({
            data: {
              sessionId: session.sessionId,
              eventType: 'pair_listen_to_me_milestone',
              actorId: uid,
              meta: JSON.stringify({
                pairCoopDishCount: coopTotalAfter,
                cardsAdded: 2
              })
            }
          });
          trackAnalyticsSafe('pair_listen_to_me_milestone', req.user.id, {
            pairId: pair.pairId,
            sessionId: session.sessionId,
            meta: { pairCoopDishCount: coopTotalAfter, cardsAdded: 2 }
          });
        }
      });
      await prisma.$executeRawUnsafe(
        `UPDATE "CookingSession" SET "pairShowcaseIntimacyDone" = 1, "pairInShowcase" = 1, "pairShowcaseComment" = ?, "pairShowcasePhotoUrl" = ?, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
        comment || null,
        photoUrl || null,
        session.sessionId
      );
      const updatedPair = await prisma.pairRelation.findUnique({ where: { pairId: pair.pairId } });
      const intimacyLevel = Math.max(1, Math.floor(updatedPair.intimacyExp / 100) + 1);
      await prisma.pairRelation.update({
        where: { pairId: pair.pairId },
        data: { intimacyLevel }
      });
    } else if (comment || photoUrl) {
      await prisma.$executeRawUnsafe(
        `UPDATE "CookingSession" SET "pairShowcaseComment" = ?, "pairShowcasePhotoUrl" = ?, "pairInShowcase" = 1, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
        comment || null,
        photoUrl || null,
        session.sessionId
      );
    } else {
      await prisma.$executeRawUnsafe(
        `UPDATE "CookingSession" SET "pairInShowcase" = 1, "updatedAt" = datetime('now') WHERE "sessionId" = ?`,
        session.sessionId
      );
    }

    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('showcase-enter', error);
    return res.status(500).json({ error: '进入展示失败' });
  }
});

router.post('/sessions/:id/remind', authMiddleware, async (req, res) => {
  try {
    const session = await prisma.cookingSession.findUnique({ where: { sessionId: req.params.id } });
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '会话尚未进入做菜环节' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });

    const now = new Date();
    const lastRemindAt = req.user.id === pair.userAId ? session.lastRemindAtA : session.lastRemindAtB;
    if (lastRemindAt && now.getTime() - new Date(lastRemindAt).getTime() < SESSION_REMIND_COOLDOWN_MS) {
      return res.status(429).json({ error: '提醒过于频繁，请稍后再试' });
    }
    const message = req.body?.message || '等等我';
    await prisma.cookingSession.update({
      where: { sessionId: session.sessionId },
      data: req.user.id === pair.userAId
        ? { lastRemindAtA: now, remindVersion: { increment: 1 } }
        : { lastRemindAtB: now, remindVersion: { increment: 1 } }
    });
    await prisma.interactionEvent.create({
      data: {
        sessionId: session.sessionId,
        eventType: 'session_remind_sent',
        actorId: req.user.id,
        message
      }
    });
    trackAnalyticsSafe('session_remind_sent', req.user.id, {
      pairId: pair.pairId,
      sessionId: session.sessionId,
      meta: { message }
    });
    return res.status(201).json({ ok: true, message });
  } catch (error) {
    return res.status(500).json({ error: '发送提醒失败' });
  }
});

/** 展示阶段结束后：选菜栏仍有下一道时切换菜品并重置大步骤 / 沉浸式；采购仅在整场第一道菜出现，此处保持 pairGroceryDone=1 */
router.post('/sessions/:id/next-dish', authMiddleware, async (req, res) => {
  try {
    await maybeExpirePartnerConfirmation(req.params.id);
    await maybeExpireCookInvite(req.params.id);
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '会话未处于做菜阶段' });
    }
    if (Number(session.pairInShowcase) !== 1) {
      return res.status(400).json({ error: '请先进入展示阶段后再开始下一道菜' });
    }
    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });
    const uid = Number(req.user.id);
    if (uid !== Number(pair.userAId) && uid !== Number(pair.userBId)) {
      return res.status(403).json({ error: '无操作权限' });
    }

    const cart = parsePairRecipeCart(session.pairRecipeCart);
    if (cart.length < 2) {
      return res.status(400).json({ error: '选菜栏中没有下一道菜' });
    }
    const curId = String(session.dishId || '').trim();
    const headId = String(cart[0]?.dishId || '').trim();
    if (curId && headId && curId !== headId) {
      return res.status(400).json({ error: '当前菜品与选菜栏不一致，请刷新页面后重试' });
    }

    const newCart = cart.slice(1);
    const next = newCart[0];
    const nextDishId = String(next?.dishId || '').trim();
    let nextDishName = String(next?.dishName || '').trim();
    if (!nextDishId) {
      return res.status(400).json({ error: '下一道菜信息无效' });
    }
    if (!nextDishName) nextDishName = '双人协作';

    await prisma.$transaction(async (tx) => {
      await tx.sessionStepProgress.deleteMany({ where: { sessionId: session.sessionId } });
      for (let index = 0; index < DEFAULT_STEPS.length; index++) {
        const name = DEFAULT_STEPS[index];
        await tx.sessionStepProgress.create({
          data: {
            sessionId: session.sessionId,
            stepNo: index + 1,
            stepName: name
          }
        });
      }
      await tx.cookingSession.update({
        where: { sessionId: session.sessionId },
        data: {
          dishId: nextDishId,
          dishName: nextDishName,
          pairRecipeCart: JSON.stringify(newCart),
          currentStepNo: 1,
          pairShoppingList: '[]',
          pairGrocerySkipped: 0,
          pairGroceryDone: 1,
          pairPrepCookHandoff: 0,
          pairInShowcase: 0,
          pairShowcaseIntimacyDone: 0,
          pairShowcaseComment: null,
          pairShowcasePhotoUrl: null,
          pairImmersiveSync: null,
          cookInviteExpiresAt: null,
          cookInviteInitiatorId: null,
          cookInviteNoResponse: 0
        }
      });
      await tx.interactionEvent.create({
        data: {
          sessionId: session.sessionId,
          eventType: 'pair_next_dish',
          actorId: uid,
          meta: JSON.stringify({
            previousDishId: curId || headId,
            nextDishId,
            remainingInCart: newCart.length
          })
        }
      });
    });

    trackAnalyticsSafe('pair_next_dish', req.user.id, {
      pairId: pair.pairId,
      sessionId: session.sessionId,
      nextDishId
    });

    return res.json(await buildSessionView(session.sessionId));
  } catch (error) {
    console.error('next-dish', error);
    return res.status(500).json({ error: '切换下一道菜失败' });
  }
});

router.post('/sessions/:id/finish', authMiddleware, async (req, res) => {
  try {
    const session = await loadSessionMerged(req.params.id);
    if (!session) return res.status(404).json({ error: '会话不存在' });
    if (session.status === 'finished') return res.status(400).json({ error: '会话已结束' });
    if (session.status !== 'active') {
      return res.status(400).json({ error: '会话尚未进入做菜环节' });
    }
    if (Number(session.pairInShowcase) !== 1) {
      return res.status(400).json({ error: '请先进入展示阶段后再结束本次会话' });
    }

    const pair = await prisma.pairRelation.findUnique({ where: { pairId: session.pairId } });
    if (!pair) return res.status(404).json({ error: '关系不存在' });

    await prisma.$transaction([
      prisma.cookingSession.update({
        where: { sessionId: session.sessionId },
        data: { status: 'finished', endedAt: new Date() }
      }),
      prisma.interactionEvent.create({
        data: {
          sessionId: session.sessionId,
          eventType: 'session_finished',
          actorId: req.user.id
        }
      })
    ]);

    const updatedPair = await prisma.pairRelation.findUnique({ where: { pairId: pair.pairId } });
    trackAnalyticsSafe('session_finished', req.user.id, {
      pairId: pair.pairId,
      sessionId: session.sessionId
    });

    return res.json({
      sessionId: session.sessionId,
      intimacyExp: updatedPair.intimacyExp,
      intimacyLevel: updatedPair.intimacyLevel,
      listenToMeCardCount: updatedPair.listenToMeCardCount
    });
  } catch (error) {
    return res.status(500).json({ error: '完成会话失败' });
  }
});

router.post('/records', authMiddleware, async (req, res) => {
  try {
    const { sessionId, summary = '', photoUrl = '' } = req.body;
    const session = await prisma.cookingSession.findUnique({ where: { sessionId } });
    if (!session) return res.status(404).json({ error: '会话不存在' });

    const record = await prisma.cookingRecord.upsert({
      where: { sessionId },
      create: {
        sessionId,
        summary,
        photoUrl: photoUrl || null,
        dishId: session.dishId,
        dishName: session.dishName || null
      },
      update: {
        summary,
        photoUrl: photoUrl || null
      }
    });
    await prisma.interactionEvent.create({
      data: {
        sessionId,
        eventType: 'record_generated',
        actorId: req.user.id
      }
    });
    trackAnalyticsSafe('record_generated', req.user.id, {
      sessionId,
      meta: { recordId: record.recordId }
    });
    return res.status(201).json(record);
  } catch (error) {
    return res.status(500).json({ error: '生成记录失败' });
  }
});

router.post('/analytics/events', authMiddleware, async (req, res) => {
  try {
    const {
      eventType,
      pairId = null,
      sessionId = null,
      meta = null,
      idempotencyKey = null
    } = req.body || {};
    if (!eventType) return res.status(400).json({ error: 'eventType 必填' });
    const event = await trackAnalytics(String(eventType), req.user.id, {
      pairId,
      sessionId,
      meta,
      source: 'client',
      idempotencyKey: idempotencyKey ? String(idempotencyKey) : null
    });
    return res.status(201).json(event);
  } catch (error) {
    return res.status(500).json({ error: '事件上报失败' });
  }
});

router.post('/analytics/pair-enter', authMiddleware, async (req, res) => {
  try {
    const { clientTs = Date.now(), timezoneOffsetMinutes = 0 } = req.body || {};
    const actorLocalDate = resolveLocalDate(clientTs, timezoneOffsetMinutes);
    const previousEnter = await prisma.analyticsEvent.findFirst({
      where: {
        actorId: req.user.id,
        eventType: 'pair_mode_entered'
      },
      orderBy: { ts: 'desc' }
    });

    const enteredEvent = await trackAnalytics('pair_mode_entered', req.user.id, {
      source: 'client',
      actorLocalDate,
      idempotencyKey: `pair-enter:${req.user.id}:${actorLocalDate}`,
      meta: { timezoneOffsetMinutes }
    });

    if (previousEnter?.actorLocalDate && previousEnter.actorLocalDate < actorLocalDate) {
      await trackAnalytics('next_day_return_pair_mode', req.user.id, {
        source: 'client',
        actorLocalDate,
        idempotencyKey: `pair-next-day:${req.user.id}:${actorLocalDate}`,
        meta: {
          previousLocalDate: previousEnter.actorLocalDate,
          timezoneOffsetMinutes
        }
      });
    }

    return res.status(201).json({ ok: true, actorLocalDate, enteredEventId: enteredEvent.id });
  } catch (error) {
    return res.status(500).json({ error: '进入双人模式事件上报失败' });
  }
});

router.get('/analytics/summary', authMiddleware, async (req, res) => {
  try {
    const {
      from = '',
      to = '',
      pairId = '',
      groupBy = 'eventTypeDate'
    } = req.query || {};

    const where = {};
    if (pairId) {
      where.pairId = String(pairId);
    }
    if (from || to) {
      where.ts = {};
      if (from) where.ts.gte = new Date(String(from));
      if (to) where.ts.lte = new Date(String(to));
    }

    const rows = await prisma.analyticsEvent.findMany({
      where,
      select: {
        eventType: true,
        actorLocalDate: true,
        ts: true
      },
      orderBy: { ts: 'asc' }
    });

    const bucket = new Map();
    rows.forEach((row) => {
      const localDate = row.actorLocalDate || row.ts.toISOString().slice(0, 10);
      let key = '';
      if (groupBy === 'eventType') {
        key = row.eventType;
      } else if (groupBy === 'date') {
        key = localDate;
      } else {
        key = `${row.eventType}__${localDate}`;
      }
      bucket.set(key, (bucket.get(key) || 0) + 1);
    });

    const summary = [...bucket.entries()].map(([key, count]) => {
      if (groupBy === 'eventType') {
        return { eventType: key, count };
      }
      if (groupBy === 'date') {
        return { date: key, count };
      }
      const [eventType, date] = key.split('__');
      return { eventType, date, count };
    });

    return res.json({
      groupBy,
      from: from || null,
      to: to || null,
      pairId: pairId || null,
      total: rows.length,
      summary
    });
  } catch (error) {
    return res.status(500).json({ error: '获取埋点汇总失败' });
  }
});

/** 卡券背包：双人关系内可收集/持有的卡券（如「这次听我的」） */
router.get('/pair/card-wallet', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) {
      return res.json({
        paired: false,
        pairId: null,
        partnerUsername: '',
        partnerRemark: '',
        listenToMeCardCount: 0,
        items: [
          {
            id: 'listen_to_me',
            kind: 'listen_to_me',
            title: '这次听我的',
            description:
              '有亲密关系的双方每共同完成 10 道菜（每次双人流程首次进入展示环节计 1 道），背包内增加 2 张（双方各 1 张）。选菜或需单方主导决策时使用，每次消耗 1 张。',
            quantity: 0
          }
        ]
      });
    }

    const uid = Number(req.user.id);
    const isA = uid === Number(pair.userAId);
    const partnerId = isA ? pair.userBId : pair.userAId;
    const partner = await prisma.user.findUnique({
      where: { id: partnerId },
      select: { username: true }
    });
    /** 对方希望展示给「我」的称呼（与亲密空间动态页一致） */
    const partnerRemark = isA
      ? String(pair.displayNoteFromUserB || '')
      : String(pair.displayNoteFromUserA || '');
    const n = Math.max(0, Number(pair.listenToMeCardCount) || 0);

    return res.json({
      paired: true,
      pairId: pair.pairId,
      partnerUsername: partner?.username || '',
      partnerRemark,
      listenToMeCardCount: n,
      items: [
        {
          id: 'listen_to_me',
          kind: 'listen_to_me',
          title: '这次听我的',
          description:
            '有亲密关系的双方每共同完成 10 道菜（每次双人流程首次进入展示环节计 1 道），背包内增加 2 张（双方各 1 张）。选菜或需单方主导决策时使用，每次消耗 1 张。',
          quantity: n
        }
      ]
    });
  } catch (error) {
    console.error('pair-card-wallet', error);
    return res.status(500).json({ error: '加载卡券背包失败' });
  }
});

/** 「不想自己做」双人：白名单菜名多选，双方确认后求交集 */
router.get('/pair/takeout-match', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '请先绑定双人关系' });
    const uid = Number(req.user.id);
    const isA = uid === Number(pair.userAId);
    const picksA = parseJsonStringArray(pair.takeoutMatchPicksA);
    const picksB = parseJsonStringArray(pair.takeoutMatchPicksB);
    let result = null;
    if (pair.takeoutMatchResultJson) {
      try {
        result = JSON.parse(pair.takeoutMatchResultJson);
      } catch {
        result = null;
      }
    }
    return res.json({
      names: [...TAKEOUT_PAIR_DISH_NAMES],
      isUserA: isA,
      myPicks: isA ? picksA : picksB,
      myConfirmed: isA ? Number(pair.takeoutMatchConfirmedA) === 1 : Number(pair.takeoutMatchConfirmedB) === 1,
      partnerConfirmed: isA ? Number(pair.takeoutMatchConfirmedB) === 1 : Number(pair.takeoutMatchConfirmedA) === 1,
      result
    });
  } catch (error) {
    console.error('pair-takeout-match-get', error);
    return res.status(500).json({ error: '加载失败' });
  }
});

router.post('/pair/takeout-match/picks', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '请先绑定双人关系' });
    if (pair.takeoutMatchResultJson) {
      return res.status(400).json({ error: '本轮已出结果，请先「清空本轮」后再选' });
    }
    const v = validateTakeoutPicksInput(req.body?.picks);
    if (v.error) return res.status(400).json({ error: v.error });
    const names = v.names;
    const uid = Number(req.user.id);
    const isA = uid === Number(pair.userAId);

    await prisma.$transaction(async (tx) => {
      const data = isA
        ? {
            takeoutMatchPicksA: JSON.stringify(names),
            takeoutMatchConfirmedA: 1
          }
        : {
            takeoutMatchPicksB: JSON.stringify(names),
            takeoutMatchConfirmedB: 1
          };
      await tx.pairRelation.update({ where: { pairId: pair.pairId }, data });
      const next = await tx.pairRelation.findUnique({ where: { pairId: pair.pairId } });
      const ca = Number(next.takeoutMatchConfirmedA) === 1;
      const cb = Number(next.takeoutMatchConfirmedB) === 1;
      if (ca && cb) {
        const pa = parseJsonStringArray(next.takeoutMatchPicksA);
        const pb = parseJsonStringArray(next.takeoutMatchPicksB);
        const matched = pa.filter((x) => pb.includes(x));
        const payload = {
          done: true,
          ok: matched.length > 0,
          matched,
          picksA: pa,
          picksB: pb
        };
        await tx.pairRelation.update({
          where: { pairId: pair.pairId },
          data: { takeoutMatchResultJson: JSON.stringify(payload) }
        });
      }
    });

    const fresh = await prisma.pairRelation.findUnique({ where: { pairId: pair.pairId } });
    let result = null;
    if (fresh.takeoutMatchResultJson) {
      try {
        result = JSON.parse(fresh.takeoutMatchResultJson);
      } catch {
        result = null;
      }
    }
    return res.json({
      ok: true,
      myPicks: names,
      myConfirmed: true,
      partnerConfirmed: isA ? Number(fresh.takeoutMatchConfirmedB) === 1 : Number(fresh.takeoutMatchConfirmedA) === 1,
      result
    });
  } catch (error) {
    console.error('pair-takeout-match-picks', error);
    const isProd = process.env.NODE_ENV === 'production';
    const msg = isProd ? '提交失败' : `提交失败：${String(error?.message || error).slice(0, 240)}`;
    return res.status(500).json({ error: msg });
  }
});

router.post('/pair/takeout-match/reset', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '请先绑定双人关系' });
    await prisma.pairRelation.update({
      where: { pairId: pair.pairId },
      data: {
        takeoutMatchPicksA: null,
        takeoutMatchPicksB: null,
        takeoutMatchConfirmedA: 0,
        takeoutMatchConfirmedB: 0,
        takeoutMatchResultJson: null
      }
    });
    return res.json({ ok: true });
  } catch (error) {
    console.error('pair-takeout-match-reset', error);
    return res.status(500).json({ error: '重置失败' });
  }
});

router.get('/pair/space', authMiddleware, async (req, res) => {
  try {
    const pair = await ensureUserPair(req.user.id);
    if (!pair) return res.status(404).json({ error: '当前用户未绑定双人关系' });

    const sessions = await prisma.cookingSession.findMany({
      where: { pairId: pair.pairId },
      select: { sessionId: true }
    });
    const sessionIds = sessions.map((item) => item.sessionId);
    const records = await prisma.cookingRecord.findMany({
      where: { sessionId: { in: sessionIds } },
      orderBy: { createdAt: 'desc' },
      take: 20
    });

    const showcaseMoments = await buildShowcaseMomentsForPair(pair.pairId);

    const uid = Number(req.user.id);
    const isA = uid === Number(pair.userAId);
    const partnerId = isA ? pair.userBId : pair.userAId;
    const partner = await prisma.user.findUnique({
      where: { id: partnerId },
      select: { username: true }
    });
    const myPartnerDisplayNote = isA
      ? String(pair.displayNoteFromUserA || '')
      : String(pair.displayNoteFromUserB || '');

    return res.json({
      pairId: pair.pairId,
      relationType: pair.relationType,
      customRelationType: pair.customRelationType,
      intimacyExp: pair.intimacyExp,
      intimacyLevel: pair.intimacyLevel,
      listenToMeCardCount: pair.listenToMeCardCount,
      partnerUsername: partner?.username || '',
      partnerUserId: partnerId,
      myPartnerDisplayNote,
      records,
      showcaseMoments
    });
  } catch (error) {
    return res.status(500).json({ error: '获取关系空间失败' });
  }
});

/** 某张关系卡片的「朋友圈式」展示动态（展示环节图文） */
router.get('/pair/intimacy/feed', authMiddleware, async (req, res) => {
  try {
    let slotId = String(req.query.slot || '').trim();
    try {
      slotId = decodeURIComponent(slotId);
    } catch (_) {
      /* ignore */
    }
    const parsed = parseRelationSlotId(slotId);
    if (!parsed) {
      return res.status(400).json({ error: '无效的关系卡片' });
    }
    const layout = RELATION_CARD_LAYOUT.find((g) => g.relationType === parsed.relationType);
    if (!layout || parsed.slotIndex < 1 || parsed.slotIndex > layout.slots) {
      return res.status(400).json({ error: '无效的关系槽位' });
    }

    const pair = await ensureUserPair(req.user.id);
    if (!pair) {
      return res.json({
        slotId,
        bound: false,
        partnerUsername: '',
        partnerRemark: '',
        showcaseMoments: []
      });
    }

    const showcaseMoments = await buildShowcaseMomentsForPair(pair.pairId);
    const uid = Number(req.user.id);
    const isA = uid === Number(pair.userAId);
    const partnerId = isA ? pair.userBId : pair.userAId;
    const partner = await prisma.user.findUnique({
      where: { id: partnerId },
      select: { username: true }
    });
    const myNote = isA
      ? String(pair.displayNoteFromUserA || '')
      : String(pair.displayNoteFromUserB || '');

    return res.json({
      slotId,
      bound: true,
      partnerUsername: partner?.username || '',
      partnerRemark: myNote,
      relationType: pair.relationType,
      customRelationType: pair.customRelationType || '',
      showcaseMoments
    });
  } catch (error) {
    console.error('pair-intimacy-feed', error);
    return res.status(500).json({ error: '加载失败' });
  }
});

module.exports = router;
