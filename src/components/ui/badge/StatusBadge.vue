<script setup lang="ts">
import { computed } from 'vue'
import Badge from './Badge.vue'
import type { BadgeVariants } from '.'

/**
 * Badge for a Catalogue status string (invitation, project or organisation). Unknown values fall
 * back to a neutral badge showing the raw status, so a new backend status never renders blank.
 */
const props = defineProps<{ status: string }>()

const MAP: Record<string, { label: string; variant: BadgeVariants['variant'] }> = {
  PENDING: { label: 'Pending', variant: 'purple' },
  ACCEPTED: { label: 'Accepted', variant: 'success' },
  EXPIRED: { label: 'Expired', variant: 'neutral' },
  REVOKED: { label: 'Revoked', variant: 'error' },
  ACTIVE: { label: 'Active', variant: 'success' },
  ARCHIVED: { label: 'Archived', variant: 'neutral' },
  DELETED: { label: 'Deleted', variant: 'error' },
}

const entry = computed(
  () => MAP[props.status.toUpperCase()] ?? { label: props.status.toLowerCase(), variant: 'neutral' as const },
)
</script>

<template>
  <Badge :variant="entry.variant" dot>{{ entry.label }}</Badge>
</template>
