<script setup lang="ts">
import { toRef } from 'vue'
import { useAuthedImage } from '@/lib/useAuthedImage'
import { cn } from '@/lib/utils'

// Renders a bearer-authenticated image (fetched as a blob) once `enabled` is true. Renders nothing
// when disabled or while loading, so callers can lay it out alongside a title or in a card.
const props = withDefaults(
  defineProps<{
    loader: () => Promise<Blob>
    enabled?: boolean
    alt?: string
    class?: string
  }>(),
  { enabled: true, alt: '' },
)

const { url } = useAuthedImage(() => props.loader(), toRef(props, 'enabled'))
</script>

<template>
  <img v-if="url" :src="url" :alt="alt" :class="cn('object-cover', props.class)" />
</template>
