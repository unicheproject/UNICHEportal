<script setup lang="ts">
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from 'reka-ui'
import { X } from 'lucide-vue-next'

/**
 * Dialog for a short form (styleguide §11: form modal, 480px). Focus is trapped and Escape or the
 * close button dismisses it. A click outside does not, so typed input is never lost by accident.
 */
defineProps<{ open: boolean; title: string; description?: string }>()
const emit = defineEmits<{ (e: 'update:open', value: boolean): void }>()

/** Start in the first field rather than on the close button, so typing can begin at once. */
function focusFirstField(event: Event) {
  const content = event.target instanceof HTMLElement ? event.target : null
  const field = content?.querySelector<HTMLElement>('input:not([type=file]), select, textarea')
  if (!field) return
  event.preventDefault()
  field.focus()
}
</script>

<template>
  <DialogRoot :open="open" @update:open="(v) => emit('update:open', v)">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-50 bg-[rgba(3,7,18,0.45)]" />
      <DialogContent
        class="fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 flex-col bg-background shadow-lg ring-1 ring-black/5 focus:outline-none"
        @pointer-down-outside.prevent
        @open-auto-focus="focusFirstField"
      >
        <header class="flex items-start gap-4 border-b px-6 pb-4 pt-5">
          <div class="min-w-0 flex-1">
            <DialogTitle class="text-lg font-bold text-foreground">{{ title }}</DialogTitle>
            <DialogDescription v-if="description" class="mt-1 text-sm text-body">{{ description }}</DialogDescription>
          </div>
          <DialogClose
            class="-mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close"
          >
            <X class="h-5 w-5" aria-hidden="true" />
          </DialogClose>
        </header>
        <div class="overflow-y-auto px-6 py-5">
          <slot />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
