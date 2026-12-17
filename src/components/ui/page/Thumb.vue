<script setup lang="ts">
import { computed } from 'vue'
import { AuthedImage } from '@/components/ui/image'
import { cn } from '@/lib/utils'
import { monogram } from '@/lib/tools'

/**
 * Square tile for an organisation or project: the bearer-fetched branding image when one is set,
 * otherwise a two-letter monogram. Pass `colour` (a tool's identity colour) to paint the tile in it,
 * so a project's tool is recognisable at a glance. Decorative: the name is always printed beside it.
 */
const props = withDefaults(
  defineProps<{
    name: string
    hasImage?: boolean
    loader: () => Promise<Blob>
    colour?: string
    size?: 'sm' | 'md' | 'lg'
    class?: string
  }>(),
  { hasImage: false, size: 'md' },
)

const SIZES = { sm: 'h-9 w-9 text-[11px]', md: 'h-11 w-11 text-xs', lg: 'h-16 w-16 text-lg' } as const
const letters = computed(() => monogram(props.name))
</script>

<template>
  <span
    :class="
      cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden font-extrabold tracking-[0.02em]',
        colour ? 'text-white' : 'bg-muted text-primary ring-1 ring-inset ring-black/5',
        SIZES[size],
        props.class,
      )
    "
    :style="colour ? { backgroundColor: colour } : undefined"
    aria-hidden="true"
  >
    {{ letters }}
    <AuthedImage v-if="hasImage" :loader="loader" class="absolute inset-0 h-full w-full" />
  </span>
</template>
