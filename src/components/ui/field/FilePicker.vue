<script setup lang="ts">
import { ref } from 'vue'
import { ImagePlus, X } from 'lucide-vue-next'

/**
 * Image file picker for create forms: a styled trigger plus the chosen file's name. The real
 * <input type="file"> stays in the DOM (visually hidden) so the label and keyboard still work.
 */
defineProps<{ id: string; accept: string; describedBy?: string }>()
const model = defineModel<File | null>({ default: null })
const input = ref<HTMLInputElement | null>(null)

function onChange(e: Event) {
  model.value = (e.target as HTMLInputElement).files?.[0] ?? null
}

function clear() {
  model.value = null
  if (input.value) input.value.value = ''
}
</script>

<template>
  <div class="flex min-h-11 flex-wrap items-center gap-3">
    <label
      :for="id"
      class="inline-flex h-10 cursor-pointer items-center gap-2 bg-background px-4 text-sm font-semibold text-foreground shadow-xs ring-1 ring-inset ring-primary/85 transition-colors hover:bg-muted has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[3px] has-[:focus-visible]:outline-ring"
    >
      <ImagePlus class="h-4 w-4" aria-hidden="true" />
      {{ model ? 'Change image' : 'Choose image' }}
      <input
        :id="id"
        ref="input"
        type="file"
        :accept="accept"
        :aria-describedby="describedBy"
        class="sr-only"
        @change="onChange"
      />
    </label>
    <span v-if="model" class="flex min-w-0 items-center gap-1 text-[13px] text-body">
      <span class="truncate">{{ model.name }}</span>
      <button
        type="button"
        class="p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        :aria-label="`Remove ${model.name}`"
        @click="clear"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    </span>
    <span v-else class="text-[13px] text-muted-foreground">No file chosen</span>
  </div>
</template>
