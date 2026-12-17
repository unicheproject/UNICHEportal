<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

// Native <select> styled as a styleguide field; the browser keeps its accessible picker.
// Attributes (id, aria-*, required) belong on the <select>, not the wrapper.
defineOptions({ inheritAttrs: false })
defineProps<{ class?: string }>()
const model = defineModel<string>()
</script>

<template>
  <div class="relative">
    <select
      v-bind="$attrs"
      v-model="model"
      :class="
        cn(
          'h-11 w-full cursor-pointer appearance-none rounded-lg border-[1.5px] border-input bg-background pl-3.5 pr-10 text-sm text-foreground transition-[border-color,box-shadow] duration-150',
          'focus:border-primary focus:shadow-focus focus:outline-none focus-visible:outline-none',
          'aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:bg-muted',
          $props.class,
        )
      "
    >
      <slot />
    </select>
    <ChevronDown class="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
  </div>
</template>
