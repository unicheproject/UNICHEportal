<script setup lang="ts">
import { cn } from '@/lib/utils'
const props = defineProps<{ class?: string }>()
</script>

<template>
  <div :class="cn('px-[22px] pb-[22px]', props.class)">
    <slot />
  </div>
</template>
