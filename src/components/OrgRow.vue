<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'
import { fetchOrganisationImage, type OrganisationDto } from '@/api/catalogue'
import { Thumb } from '@/components/ui/page'

/** One organisation in a list; the whole row links to the organisation page. */
defineProps<{
  org: OrganisationDto
  /** Supporting line, e.g. "3 projects". Defaults to the slug. */
  meta?: string
}>()
</script>

<template>
  <li class="group relative flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-muted/60 sm:px-5">
    <Thumb :name="org.name" :has-image="org.hasImage" :loader="() => fetchOrganisationImage(org.id)" />
    <div class="min-w-0 flex-1">
      <RouterLink
        :to="`/orgs/${org.id}`"
        class="block truncate text-sm font-bold text-foreground after:absolute after:inset-0 after:content-[''] group-hover:text-primary"
      >
        {{ org.name }}
      </RouterLink>
      <p class="mt-0.5 truncate text-xs text-muted-foreground">{{ meta ?? org.slug }}</p>
    </div>
    <slot />
    <ChevronRight
      class="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
      aria-hidden="true"
    />
  </li>
</template>
