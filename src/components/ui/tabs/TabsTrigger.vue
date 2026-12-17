<script setup lang="ts">
import { TabsTrigger } from 'reka-ui'

defineProps<{ value: string }>()
</script>

<template>
  <TabsTrigger
    :value="value"
    class="flex shrink-0 items-center gap-2 border-b-2 border-transparent px-4 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-body focus-visible:-outline-offset-2 data-[state=active]:border-primary data-[state=active]:text-primary"
  >
    <slot />
  </TabsTrigger>
</template>
