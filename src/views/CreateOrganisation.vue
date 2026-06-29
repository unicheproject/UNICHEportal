<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createOrganisation, describeError } from '@/api/catalogue'
import { slugify } from '@/lib/slug'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const router = useRouter()

const name = ref('')
const slug = ref('')
const slugEdited = ref(false)
const submitting = ref(false)
const error = ref<string | null>(null)

// Keep the slug in sync with the name until the user takes it over.
watch(name, (value) => {
  if (!slugEdited.value) slug.value = slugify(value)
})

async function submit() {
  submitting.value = true
  error.value = null
  try {
    const org = await createOrganisation({ name: name.value.trim(), slug: slug.value.trim() })
    router.push(`/orgs/${org.id}`)
  } catch (e) {
    error.value = describeError(e)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-lg space-y-6">
    <RouterLink to="/orgs" class="text-sm text-muted-foreground hover:underline">
      ← Organisations
    </RouterLink>

    <Card>
      <CardHeader><CardTitle>New organisation</CardTitle></CardHeader>
      <CardContent>
        <form class="space-y-4" @submit.prevent="submit">
          <div class="space-y-1.5">
            <label for="org-name" class="text-sm font-medium">Name</label>
            <Input id="org-name" v-model="name" placeholder="National Museum of Antiquities" />
          </div>

          <div class="space-y-1.5">
            <label for="org-slug" class="text-sm font-medium">Slug</label>
            <Input
              id="org-slug"
              v-model="slug"
              placeholder="national-museum"
              @input="slugEdited = true"
            />
            <p class="text-xs text-muted-foreground">
              Lowercase letters, numbers and dashes. Used in URLs and identifiers.
            </p>
          </div>

          <p v-if="error" class="text-sm text-destructive">{{ error }}</p>

          <div class="flex justify-end gap-2">
            <RouterLink to="/orgs" :class="buttonVariants({ variant: 'outline' })">Cancel</RouterLink>
            <Button type="submit" :disabled="submitting || !name || !slug">
              {{ submitting ? 'Creating…' : 'Create' }}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  </div>
</template>
