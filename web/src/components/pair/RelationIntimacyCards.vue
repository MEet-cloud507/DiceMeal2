<template>
  <div class="relation-cards-root">
    <div v-for="group in groups" :key="group.relationType" class="group">
      <h3 class="group-title">{{ group.relationType }}</h3>
      <div class="cards">
        <template v-for="card in group.cards" :key="card.slotId">
          <div v-if="!card.userId" class="card-cell">
            <button class="relation-card empty" type="button" @click="$emit('card-click', card)">
              <el-avatar :size="56">+</el-avatar>
              <span class="name">邀请</span>
            </button>
          </div>
          <div v-else class="card-cell">
            <button class="relation-card filled" type="button" @click="$emit('card-click', card)">
              <el-avatar :size="56" :src="card.avatarUrl || undefined">
                {{ (card.username || '?').slice(0, 1) }}
              </el-avatar>
              <span class="name">{{ card.remark || card.username }}</span>
              <span v-if="card.intimacyLevel != null" class="meta">亲密关系等级 Lv.{{ card.intimacyLevel }}</span>
              <span v-if="card.intimacyExp != null" class="meta muted">亲密度 {{ card.intimacyExp }} EXP</span>
            </button>
            <el-button
              v-if="showInviteAction"
              class="invite-link"
              text
              type="primary"
              size="small"
              @click.stop="$emit('invite', card)"
            >
              邀请 Ta
            </el-button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  groups: {
    type: Array,
    required: true
  },
  showInviteAction: {
    type: Boolean,
    default: false
  }
})

defineEmits(['card-click', 'invite'])
</script>

<style scoped>
.relation-cards-root {
  width: 100%;
}
.group + .group {
  margin-top: 14px;
}
.group-title {
  margin: 0 0 8px;
  font-size: 15px;
  color: #7b6c7b;
}
.cards {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.card-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.relation-card {
  width: 128px;
  min-height: 148px;
  border-radius: 14px;
  border: 1px solid #f2d7e2;
  background: #fff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 8px 12px;
  cursor: pointer;
  box-sizing: border-box;
}
.relation-card:hover {
  border-color: #ff9fc1;
  box-shadow: 0 4px 14px rgba(255, 159, 193, 0.25);
}
.relation-card.empty {
  border-style: dashed;
  min-height: 128px;
}
.relation-card.filled {
  text-align: center;
}
.name {
  font-size: 13px;
  font-weight: 600;
  color: #4a3d4a;
  line-height: 1.3;
  max-width: 112px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.meta {
  font-size: 11px;
  color: #e85a8c;
  line-height: 1.25;
}
.meta.muted {
  color: #909399;
  font-weight: 500;
}
.invite-link {
  padding: 0 4px;
}
</style>
