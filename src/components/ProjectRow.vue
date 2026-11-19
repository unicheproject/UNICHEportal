<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, ChevronRight } from 'lucide-vue-next'
import { fetchProjectImage, type ProjectDto } from '@/api/catalogue'
import { Badge } from '@/components/ui/badge'
import { Thumb } from '@/components/ui/page'
import { buttonVariants } from '@/components/ui/button'
import ToolChip from '@/components/ToolChip.vue'
import { toolColour, toolUrl } from '@/lib/tools'

/**
 * One project in a list. The owning authoring tool is its identity: the tile is painted in the
 * tool's colour and the tool is named beside the project. When the Portal's runtime config has an address for the tool, the
 * row offers "Open <tool>" at every width. The row itself links to the project page through a
 * stretched link; the tool link sits above it.
 */
const props = defineProps<{
  project: ProjectDto
  orgName?: string
  role?: string
}>()

const to = computed(() => `/orgs/${props.project.orgId}/projects/${props.project.id}`)
const colour = computed(() => toolColour(props.project.tool.slug))
const openUrl = computed(() => toolUrl(props.project.tool.slug))
/** Badge text in the terms of the user stories; 'ADMIN' is the Dashboard's marker for a platform admin. */
const roleLabel = computed(() => {
  if (!props.role) return null
  if (props.role === 'ADMIN') return 'Platform admin'
  return props.role.charAt(0).toUpperCase() + props.role.slice(1).toLowerCase()
})
</script>

<template>
  <li class="group relative flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 transition-colors hover:bg-muted/60 sm:flex-nowrap sm:px-5">
    <Thumb
      :name="project.name"
      :colour="colour"
      :has-image="project.hasImage"
      :loader="() => fetchProjectImage(project.id)"
    />
    <div class="min-w-0 flex-1">
      <RouterLink
        :to="to"
        class="block truncate text-sm font-bold text-foreground after:absolute after:inset-0 after:content-[''] group-hover:text-primary"
      >
        {{ project.name }}
      </RouterLink>
      <p class="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
        <ToolChip :tool="project.tool" />
        <template v-if="orgName">
          <span aria-hidden="true">·</span>
          <span class="truncate">{{ orgName }}</span>
        </template>
      </p>
    </div>
    <Badge v-if="roleLabel" :variant="role === 'MANAGER' || role === 'ADMIN' ? 'purple' : 'neutral'" class="hidden md:inline-flex">
      {{ roleLabel }}
    </Badge>
    <a
      v-if="openUrl"
      :href="openUrl"
      target="_blank"
      rel="noopener"
      :class="buttonVariants({ variant: 'outline', size: 'sm', class: 'relative z-10 w-full sm:w-auto' })"
    >
      Open {{ project.tool.name }}
      <ArrowUpRight aria-hidden="true" />
      <span class="sr-only">(opens in a new tab)</span>
    </a>
    <ChevronRight
      v-else
      class="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
      aria-hidden="true"
    />
  </li>
</template>
