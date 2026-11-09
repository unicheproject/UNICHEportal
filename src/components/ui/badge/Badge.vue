<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/lib/utils'
import { badgeVariants, type BadgeVariants } from '.'

const props = defineProps<{
  variant?: BadgeVariants['variant']
  dot?: boolean
  class?: string
}>()

const classes = computed(() => cn(badgeVariants({ variant: props.variant, dot: props.dot }), props.class))
</script>

<template>
  <span :class="classes"><slot /></span>
</template>
