import { pairModeService } from '../services/pairMode'

export const RELATION_LAYOUT = [
  { relationType: '情侣', slots: 1 },
  { relationType: '家人', slots: 3 },
  { relationType: '闺蜜', slots: 3 },
  { relationType: '朋友/同学', slots: 5 }
]

export function createDefaultGroups() {
  return RELATION_LAYOUT.map((group) => ({
    relationType: group.relationType,
    cards: Array.from({ length: group.slots }).map((_, index) => ({
      slotId: `${group.relationType}-${index + 1}`,
      relationType: group.relationType,
      userId: null,
      username: '',
      remark: '',
      avatarUrl: null,
      intimacyLevel: null,
      intimacyExp: null
    }))
  }))
}

export async function fetchPairCardGroups() {
  const fallback = createDefaultGroups()
  try {
    const data = await pairModeService.getPairCards()
    const incoming = data.groups || []
    return fallback.map((baseGroup) => {
      const matched = incoming.find((item) => item.relationType === baseGroup.relationType)
      if (!matched?.cards?.length) return baseGroup
      const mergedCards = baseGroup.cards.map((baseCard, idx) => ({
        ...baseCard,
        ...(matched.cards[idx] || {})
      }))
      return { relationType: baseGroup.relationType, cards: mergedCards }
    })
  } catch (error) {
    try {
      const space = await pairModeService.getPairSpace()
      const relationType = space?.relationType || '情侣'
      const targetGroup = fallback.find((item) => item.relationType === relationType) || fallback[0]
      const pid = space?.partnerUserId != null ? Number(space.partnerUserId) : null
      targetGroup.cards[0] = {
        ...targetGroup.cards[0],
        userId: Number.isFinite(pid) && pid > 0 ? pid : null,
        username: space?.partnerUsername || '已绑定对象',
        remark: space?.customRelationType || relationType,
        intimacyLevel: space?.intimacyLevel ?? null,
        intimacyExp: space?.intimacyExp ?? null
      }
      return fallback
    } catch {
      return fallback
    }
  }
}
