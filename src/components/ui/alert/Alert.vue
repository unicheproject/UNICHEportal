<script setup lang="ts">
import { computed } from 'vue'
import { CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

/**
 * Inline message (styleguide §07). `error` and `warning` announce themselves (role="alert");
 * `info` and `success` are polite status messages.
 */
const props = withDefaults(
  defineProps<{
    variant?: 'info' | 'success' | 'warning' | 'error'
    title?: string
    class?: string
  }>(),
  { variant: 'info' },
)

const STYLES = {
  info: { box: 'bg-info/[0.07] border-info', icon: Info, tone: 'text-info' },
  success: { box: 'bg-success/[0.07] border-success', icon: CircleCheck, tone: 'text-success' },
  warning: { box: 'bg-warning/[0.07] border-warning', icon: TriangleAlert, tone: 'text-warning' },
  error: { box: 'bg-destructive/[0.07] border-destructive', icon: CircleAlert, tone: 'text-destructive' },
} as const

const style = computed(() => STYLES[props.variant])
const role = computed(() => (props.variant === 'error' || props.variant === 'warning' ? 'alert' : 'status'))
</script>

<template>
  <div :role="role" :class="cn('flex items-start gap-3 rounded-lg border-l-[3px] px-[18px] py-[15px] text-[13px]', style.box, props.class)">
    <component :is="style.icon" :class="cn('mt-0.5 h-4 w-4 shrink-0', style.tone)" aria-hidden="true" />
    <div class="min-w-0 flex-1 text-body">
      <strong v-if="title" class="block font-bold text-foreground">{{ title }}</strong>
      <slot />
    </div>
    <slot name="action" />
  </div>
</template>
