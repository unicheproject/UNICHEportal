<script setup lang="ts">
import { cn } from '@/lib/utils'
const props = defineProps<{ class?: string }>()
</script>

<template>
  <h2 :class="cn('text-[15px] font-bold leading-snug text-foreground', props.class)">
    <slot />
  </h2>
</template>
