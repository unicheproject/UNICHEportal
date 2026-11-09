<script setup lang="ts">
import { computed } from 'vue'

/**
 * Labelled form field: sentence-case label, the control (default slot), then either an
 * error or a hint. The slot receives the ids to wire onto the control:
 *   <Field id="name" label="Name" v-slot="{ describedBy, invalid }">
 *     <Input id="name" :aria-describedby="describedBy" :aria-invalid="invalid" />
 *   </Field>
 */
const props = defineProps<{
  id: string
  label: string
  hint?: string
  error?: string | null
  optional?: boolean
}>()

const hintId = computed(() => `${props.id}-hint`)
const errorId = computed(() => `${props.id}-error`)
const describedBy = computed(() => (props.error ? errorId.value : props.hint ? hintId.value : undefined))
</script>

<template>
  <div class="flex flex-col gap-[7px]">
    <label :for="id" class="field-label">
      {{ label }}
      <span v-if="optional" class="ml-1 font-normal text-muted-foreground">(optional)</span>
    </label>
    <slot :describedBy="describedBy" :invalid="error ? true : undefined" />
    <p v-if="error" :id="errorId" class="text-xs font-semibold text-destructive">{{ error }}</p>
    <p v-else-if="hint" :id="hintId" class="text-xs text-muted-foreground">{{ hint }}</p>
  </div>
</template>
