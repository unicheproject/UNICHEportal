<script setup lang="ts">
import Breadcrumbs, { type Crumb } from './Breadcrumbs.vue'

/** Page title row: optional breadcrumb trail, H1, one supporting line, and actions on the right. */
defineProps<{
  title: string
  description?: string
  crumbs?: Crumb[]
}>()
</script>

<template>
  <header class="space-y-4">
    <Breadcrumbs v-if="crumbs?.length" :items="crumbs" />
    <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div class="flex min-w-0 items-start gap-4 sm:items-center">
        <slot name="media" />
        <div class="min-w-0">
          <h1 class="text-2xl font-bold leading-tight tracking-[-0.01em] sm:text-[28px]">{{ title }}</h1>
          <p v-if="description || $slots.description" class="mt-1 text-sm text-muted-foreground">
            <slot name="description">{{ description }}</slot>
          </p>
        </div>
      </div>
      <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
        <slot name="actions" />
      </div>
    </div>
  </header>
</template>
