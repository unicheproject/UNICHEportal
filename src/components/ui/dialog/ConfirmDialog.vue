<script setup lang="ts">
import {
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
} from 'reka-ui'
import { CircleAlert } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import type { ButtonVariants } from '@/components/ui/button'

/**
 * Confirmation step for destructive actions (styleguide §11, 400px confirmation width).
 * Built on reka-ui's AlertDialog: focus is trapped, Escape cancels, and an outside click does NOT
 * dismiss (destructive dialogs only close through an explicit choice).
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    description?: string
    confirmLabel?: string
    cancelLabel?: string
    variant?: ButtonVariants['variant']
    busy?: boolean
    error?: string | null
  }>(),
  {
    confirmLabel: 'Delete',
    cancelLabel: 'Cancel',
    variant: 'destructive',
    busy: false,
  },
)

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'confirm'): void
  (e: 'cancel'): void
}>()

function cancel() {
  if (props.busy) return
  emit('update:open', false)
  emit('cancel')
}

function confirm() {
  emit('confirm')
}

// reka-ui requests a close on Escape; route it through the same busy-aware cancel.
function onOpenChange(value: boolean) {
  if (!value) cancel()
}
</script>

<template>
  <AlertDialogRoot :open="open" @update:open="onOpenChange">
    <AlertDialogPortal>
      <AlertDialogOverlay class="fixed inset-0 z-50 bg-[rgba(3,7,18,0.45)]" />
      <AlertDialogContent
        class="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-[400px] -translate-x-1/2 -translate-y-1/2 bg-background p-6 shadow-lg ring-1 ring-black/5 focus:outline-none"
      >
        <div class="flex items-start gap-3">
          <span
            class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center bg-destructive/10 text-destructive"
            aria-hidden="true"
          >
            <CircleAlert class="h-4 w-4" />
          </span>
          <div class="min-w-0">
            <AlertDialogTitle class="text-base font-bold text-foreground">{{ title }}</AlertDialogTitle>
            <AlertDialogDescription v-if="description" class="mt-1 text-sm text-body">
              {{ description }}
            </AlertDialogDescription>
          </div>
        </div>
        <p v-if="error" role="alert" class="mt-4 text-xs font-semibold text-destructive">{{ error }}</p>
        <div class="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" :disabled="busy" @click="cancel">{{ cancelLabel }}</Button>
          <Button :variant="variant" size="sm" :disabled="busy" @click="confirm">
            {{ busy ? 'Working…' : confirmLabel }}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
