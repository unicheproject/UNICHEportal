<script setup lang="ts">
import type { Component } from 'vue'

/**
 * Empty state (styleguide §13): name what is missing, say why or what happens next, and offer at
 * most one action (the `action` slot).
 */
defineProps<{ icon: Component; title: string; text: string }>()
</script>

<template>
  <div class="panel flex flex-col items-center px-6 py-12 text-center">
    <span class="flex h-12 w-12 items-center justify-center bg-muted text-primary ring-1 ring-inset ring-black/5" aria-hidden="true">
      <component :is="icon" class="h-5 w-5" />
    </span>
    <h3 class="mt-4 text-[15px] font-bold">{{ title }}</h3>
    <p class="mt-1 max-w-sm text-[13px] text-muted-foreground">{{ text }}</p>
    <div v-if="$slots.action" class="mt-5">
      <slot name="action" />
    </div>
  </div>
</template>
