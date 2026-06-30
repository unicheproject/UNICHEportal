<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createOrganisation, uploadOrganisationImage, describeError } from '@/api/catalogue'
import { slugify } from '@/lib/slug'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const router = useRouter()

const name = ref('')
const slug = ref('')
const slugEdited = ref(false)
const imageFile = ref<File | null>(null)
const submitting = ref(false)
const error = ref<string | null>(null)

// Keep the slug in sync with the name until the user takes it over.
watch(name, (value) => {
  if (!slugEdited.value) slug.value = slugify(value)
})

function onImageSelected(e: Event) {
  imageFile.value = (e.target as HTMLInputElement).files?.[0] ?? null
}

async function submit() {
  submitting.value = true
  error.value = null
  try {
    const org = await createOrganisation({ name: name.value.trim(), slug: slug.value.trim() })
    // Optional image: the org already exists, so an upload failure shouldn't block the flow —
    // the org page lets the user retry. Land there either way.
    if (imageFile.value) {
      try {
        await uploadOrganisationImage(org.id, imageFile.value)
      } catch (e) {
        error.value = describeError(e)
      }
    }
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

          <div class="space-y-1.5">
            <label for="org-image" class="text-sm font-medium">Image (optional)</label>
            <input
              id="org-image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              class="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-sm hover:file:bg-secondary"
              @change="onImageSelected"
            />
            <p class="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 2&nbsp;MB.</p>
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
