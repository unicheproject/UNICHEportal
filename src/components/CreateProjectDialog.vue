<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createProject, uploadProjectImage, listTools, describeError, type ToolDto } from '@/api/catalogue'
import { isValidSlug, slugify } from '@/lib/slug'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FilePicker, NativeSelect } from '@/components/ui/field'
import { FormDialog } from '@/components/ui/dialog'

/** "New project" form in a dialog (managers of the org, admins). On success opens the project. */
const props = defineProps<{ orgId: string; orgName?: string }>()
const open = defineModel<boolean>('open', { required: true })
const router = useRouter()

const tools = ref<ToolDto[]>([])
const name = ref('')
const slug = ref('')
const toolSlug = ref('')
const slugEdited = ref(false)
const imageFile = ref<File | null>(null)
const submitting = ref(false)
const error = ref<string | null>(null)
const slugServerError = ref<string | null>(null)

// Start from a clean form every time the dialog opens; load the tool registry once.
watch(open, async (isOpen) => {
  if (!isOpen) return
  name.value = ''
  slug.value = ''
  toolSlug.value = ''
  slugEdited.value = false
  imageFile.value = null
  error.value = null
  slugServerError.value = null
  if (tools.value.length) return
  try {
    // Every project must be bound to one authoring tool.
    tools.value = await listTools()
  } catch (e) {
    error.value = describeError(e)
  }
}, { immediate: true })

watch(name, (value) => {
  if (!slugEdited.value) slug.value = slugify(value)
})
watch(slug, () => (slugServerError.value = null))

const slugError = computed(() =>
  slug.value && !isValidSlug(slug.value)
    ? 'Use 2–63 lowercase letters, numbers or dashes, starting with a letter or number.'
    : slugServerError.value,
)

function showError(e: unknown) {
  const message = describeError(e)
  if (/slug/i.test(message)) slugServerError.value = 'Already in use. Choose a different slug.'
  else error.value = message
}

async function submit() {
  submitting.value = true
  error.value = null
  try {
    const project = await createProject(props.orgId, {
      name: name.value.trim(),
      slug: slug.value.trim(),
      toolSlug: toolSlug.value,
    })
    // Optional image: the project already exists, so an upload failure shouldn't block the flow.
    if (imageFile.value) {
      try {
        await uploadProjectImage(project.id, imageFile.value)
      } catch {
        /* retried from the project's Settings */
      }
    }
    open.value = false
    router.push(`/orgs/${props.orgId}/projects/${project.id}`)
  } catch (e) {
    showError(e)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    title="New project"
    :description="orgName ? `A visitor experience in ${orgName}, built with one authoring tool.` : 'A visitor experience, built with one authoring tool.'"
  >
    <form class="space-y-5" novalidate @submit.prevent="submit">
      <Field id="project-name" label="Name">
        <Input id="project-name" v-model="name" placeholder="Bronze Age Collection" required />
      </Field>

      <Field
        id="project-tool"
        label="Authoring tool"
        hint="Where the project's content is created. This can't be changed later."
        v-slot="{ describedBy }"
      >
        <NativeSelect id="project-tool" v-model="toolSlug" :aria-describedby="describedBy" required>
          <option value="" disabled>Choose a tool…</option>
          <option v-for="tool in tools" :key="tool.slug" :value="tool.slug">{{ tool.name }}</option>
        </NativeSelect>
      </Field>

      <Field
        id="project-slug"
        label="Slug"
        hint="Lowercase letters, numbers and dashes. Used in links and can't be changed later."
        :error="slugError"
        v-slot="{ describedBy, invalid }"
      >
        <Input
          id="project-slug"
          v-model="slug"
          placeholder="bronze-age-collection"
          :aria-describedby="describedBy"
          :aria-invalid="invalid"
          required
          @input="slugEdited = true"
        />
      </Field>

      <Field id="project-image" label="Branding image" optional hint="PNG, JPEG or WebP, up to 2 MB." v-slot="{ describedBy }">
        <FilePicker id="project-image" v-model="imageFile" accept="image/png,image/jpeg,image/webp" :described-by="describedBy" />
      </Field>

      <Alert v-if="error" variant="error">{{ error }}</Alert>

      <div class="flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" @click="open = false">Cancel</Button>
        <Button type="submit" variant="primary" :disabled="submitting || !name.trim() || !slug || !!slugError || !toolSlug">
          {{ submitting ? 'Creating…' : 'Create project' }}
        </Button>
      </div>
    </form>
  </FormDialog>
</template>
