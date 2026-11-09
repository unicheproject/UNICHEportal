<script setup lang="ts">
import { cn } from '@/lib/utils'

defineProps<{ class?: string }>()
const model = defineModel<string>()
</script>

<template>
  <input
    v-model="model"
    :class="
      cn(
        'flex h-11 w-full rounded-lg border-[1.5px] border-input bg-background px-3.5 text-sm text-foreground transition-[border-color,box-shadow] duration-150',
        'placeholder:font-light placeholder:text-muted-foreground',
        'focus:border-primary focus:shadow-focus focus:outline-none focus-visible:outline-none',
        'aria-[invalid=true]:border-destructive aria-[invalid=true]:shadow-focus-error',
        'disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground',
        $props.class,
      )
    "
  />
</template>
