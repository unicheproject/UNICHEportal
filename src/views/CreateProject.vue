<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  createProject,
  uploadProjectImage,
  getOrganisation,
  listTools,
  describeError,
  type OrganisationDto,
  type ToolDto,
} from '@/api/catalogue'
import { slugify } from '@/lib/slug'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const route = useRoute()
const router = useRouter()
const orgId = route.params.orgId as string

const org = ref<OrganisationDto | null>(null)
const tools = ref<ToolDto[]>([])
const name = ref('')
const slug = ref('')
const toolSlug = ref('')
const slugEdited = ref(false)
const imageFile = ref<File | null>(null)
const submitting = ref(false)
const error = ref<string | null>(null)

watch(name, (value) => {
  if (!slugEdited.value) slug.value = slugify(value)
})

function onImageSelected(e: Event) {
  imageFile.value = (e.target as HTMLInputElement).files?.[0] ?? null
}

onMounted(async () => {
  // Show which org we are creating in; failure here is non-fatal to the form.
  try {
    org.value = await getOrganisation(orgId)
  } catch {
    /* heading just falls back to the id */
  }
  // Every project must be bound to one authoring tool — load the registry to choose from.
  try {
    tools.value = await listTools()
  } catch (e) {
    error.value = describeError(e)
  }
})

async function submit() {
  submitting.value = true
  error.value = null
  try {
    const project = await createProject(orgId, {
      name: name.value.trim(),
      slug: slug.value.trim(),
      toolSlug: toolSlug.value,
    })
    // Optional image: the project already exists, so an upload failure shouldn't block the flow.
    if (imageFile.value) {
      try {
        await uploadProjectImage(project.id, imageFile.value)
      } catch (e) {
        error.value = describeError(e)
      }
    }
    router.push(`/orgs/${orgId}/projects/${project.id}`)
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

          <div class="space-y-1.5">
            <label for="project-tool" class="text-sm font-medium">Authoring tool</label>
            <select
              id="project-tool"
              v-model="toolSlug"
              class="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="" disabled>Select a tool…</option>
              <option v-for="tool in tools" :key="tool.slug" :value="tool.slug">
                {{ tool.name }}
              </option>
            </select>
            <p class="text-xs text-muted-foreground">
              Each project is built with exactly one authoring tool. This cannot be changed later.
            </p>
          </div>

          <div class="space-y-1.5">
            <label for="project-image" class="text-sm font-medium">Image (optional)</label>
            <input
              id="project-image"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              class="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-sm hover:file:bg-secondary"
              @change="onImageSelected"
            />
            <p class="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 2&nbsp;MB.</p>
          </div>

          <p v-if="error" class="text-sm text-destructive">{{ error }}</p>

          <div class="flex justify-end gap-2">
            <RouterLink :to="`/orgs/${orgId}`" :class="buttonVariants({ variant: 'outline' })">
              Cancel
            </RouterLink>
            <Button type="submit" :disabled="submitting || !name || !slug || !toolSlug">
              {{ submitting ? 'Creating…' : 'Create' }}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  </div>
</template>
