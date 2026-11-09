<script setup lang="ts">
import { TabsList } from 'reka-ui'
</script>

<template>
  <!--
    Underline tab bar; scrolls sideways on narrow screens. The base line is an inset shadow (not a
    border the triggers overlap) so nothing overflows vertically: an overflowing scroller would grow
    a vertical scrollbar, which Windows draws with arrow buttons.
  -->
  <TabsList class="flex overflow-x-auto overflow-y-hidden shadow-[inset_0_-2px_0_rgb(var(--border))]">
    <slot />
  </TabsList>
</template>
