<script setup lang="ts">
import { computed } from 'vue'
import type { ToolDto } from '@/api/catalogue'
import { toolColour } from '@/lib/tools'

/** The authoring tool that owns a project: its identity colour as a square mark, then its name. */
const props = defineProps<{ tool: Pick<ToolDto, 'slug' | 'name'> }>()
const colour = computed(() => toolColour(props.tool.slug))
</script>

<template>
  <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-foreground">
    <span class="h-2.5 w-2.5 shrink-0" :style="{ backgroundColor: colour }" aria-hidden="true" />
    {{ tool.name }}
  </span>
</template>
