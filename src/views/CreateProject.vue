<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  createProject,
  getOrganisation,
  describeError,
  type OrganisationDto,
} from '@/api/catalogue'
import { slugify } from '@/lib/slug'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const route = useRoute()
const router = useRouter()
const orgId = route.params.orgId as string

const org = ref<OrganisationDto | null>(null)
const name = ref('')
const slug = ref('')
const slugEdited = ref(false)
const submitting = ref(false)
const error = ref<string | null>(null)

watch(name, (value) => {
  if (!slugEdited.value) slug.value = slugify(value)
})

onMounted(async () => {
  // Show which org we are creating in; failure here is non-fatal to the form.
  try {
    org.value = await getOrganisation(orgId)
  } catch {
    /* heading just falls back to the id */
  }
})

async function submit() {
  submitting.value = true
  error.value = null
  try {
    await createProject(orgId, { name: name.value.trim(), slug: slug.value.trim() })
    router.push(`/orgs/${orgId}`)
  } catch (e) {
    error.value = describeError(e)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-lg space-y-6">
    <RouterLink :to="`/orgs/${orgId}`" class="text-sm text-muted-foreground hover:underline">
      ← {{ org?.name ?? 'Organisation' }}
    </RouterLink>

    <Card>
      <CardHeader>
        <CardTitle>New project</CardTitle>
        <p v-if="org" class="text-sm text-muted-foreground">in {{ org.name }}</p>
      </CardHeader>
      <CardContent>
        <form class="space-y-4" @submit.prevent="submit">
          <div class="space-y-1.5">
            <label for="project-name" class="text-sm font-medium">Name</label>
            <Input id="project-name" v-model="name" placeholder="Bronze Age Collection" />
          </div>

          <div class="space-y-1.5">
            <label for="project-slug" class="text-sm font-medium">Slug</label>
            <Input
              id="project-slug"
              v-model="slug"
              placeholder="bronze-age"
              @input="slugEdited = true"
            />
            <p class="text-xs text-muted-foreground">
              Lowercase letters, numbers and dashes. Used in URLs and identifiers.
            </p>
          </div>

          <p v-if="error" class="text-sm text-destructive">{{ error }}</p>

          <div class="flex justify-end gap-2">
            <RouterLink :to="`/orgs/${orgId}`" :class="buttonVariants({ variant: 'outline' })">
              Cancel
            </RouterLink>
            <Button type="submit" :disabled="submitting || !name || !slug">
              {{ submitting ? 'Creating…' : 'Create' }}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  </div>
</template>
