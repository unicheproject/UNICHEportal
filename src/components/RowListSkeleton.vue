<script setup lang="ts">
import { Skeleton } from '@/components/ui/page'

/** Loading placeholder shaped like a ProjectRow/OrgRow list. */
withDefaults(defineProps<{ rows?: number }>(), { rows: 3 })
</script>

<template>
  <ul class="panel divide-y" aria-hidden="true">
    <li v-for="n in rows" :key="n" class="flex items-center gap-4 px-5 py-3.5">
      <Skeleton class="h-11 w-11" />
      <div class="flex-1 space-y-2">
        <Skeleton class="h-3.5 w-1/3" />
        <Skeleton class="h-3 w-1/5" />
      </div>
    </li>
  </ul>
</template>
