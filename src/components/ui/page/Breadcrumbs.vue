<script setup lang="ts">
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'

/** A step in the trail; the last step is the current page and is not a link. */
export interface Crumb {
  label: string
  to?: RouteLocationRaw
}

const props = defineProps<{ items: Crumb[] }>()

/** On phones only the parent step is shown ("‹ Parent"); the page's H1 already names the page. */
function phoneClass(i: number): string {
  return i === props.items.length - 2 ? '' : 'hidden sm:flex'
}
</script>

<template>
  <nav aria-label="Breadcrumb">
    <ol class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
      <li v-for="(item, i) in items" :key="i" :class="['flex min-w-0 items-center gap-1.5', phoneClass(i)]">
        <ChevronLeft v-if="i === items.length - 2" class="h-3.5 w-3.5 shrink-0 text-muted-foreground sm:hidden" aria-hidden="true" />
        <ChevronRight v-if="i > 0" class="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
        <RouterLink
          v-if="item.to && i < items.length - 1"
          :to="item.to"
          class="truncate font-medium text-body underline-offset-4 hover:text-primary hover:underline"
        >
          {{ item.label }}
        </RouterLink>
        <span v-else aria-current="page" class="truncate font-semibold text-foreground">{{ item.label }}</span>
      </li>
    </ol>
  </nav>
</template>
