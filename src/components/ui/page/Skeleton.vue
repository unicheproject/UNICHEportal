<script setup lang="ts">
import { cn } from '@/lib/utils'

/** Loading placeholder block. Pass sizing classes; screen readers get the parent's aria-busy. */
const props = defineProps<{ class?: string }>()
</script>

<template>
  <div aria-hidden="true" :class="cn('animate-pulse rounded-lg bg-muted', props.class)" />
</template>
