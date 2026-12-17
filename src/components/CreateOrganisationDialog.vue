<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createOrganisation, uploadOrganisationImage, describeError } from '@/api/catalogue'
import { isValidSlug, slugify } from '@/lib/slug'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FilePicker } from '@/components/ui/field'
import { FormDialog } from '@/components/ui/dialog'

/** "New organisation" form in a dialog (platform admins). On success opens the org's Managers tab. */
const open = defineModel<boolean>('open', { required: true })
const router = useRouter()

const name = ref('')
const slug = ref('')
const slugEdited = ref(false)
const imageFile = ref<File | null>(null)
const submitting = ref(false)
const error = ref<string | null>(null)
const slugServerError = ref<string | null>(null)

// Start from a clean form every time the dialog opens.
watch(open, (isOpen) => {
  if (!isOpen) return
  name.value = ''
  slug.value = ''
  slugEdited.value = false
  imageFile.value = null
  error.value = null
  slugServerError.value = null
})

// Keep the slug in sync with the name until the user takes it over.
watch(name, (value) => {
  if (!slugEdited.value) slug.value = slugify(value)
})
// A slug the Catalogue rejected (e.g. already taken) is cleared as soon as the user edits it.
watch(slug, () => (slugServerError.value = null))

// Only complain about the slug once there is something to judge.
const slugError = computed(() =>
  slug.value && !isValidSlug(slug.value)
    ? 'Use 2–63 lowercase letters, numbers or dashes, starting with a letter or number.'
    : slugServerError.value,
)

/** Route slug conflicts to the slug field; everything else goes to the form-level alert. */
function showError(e: unknown) {
  const message = describeError(e)
  if (/slug/i.test(message)) slugServerError.value = 'Already in use. Choose a different slug.'
  else error.value = message
}

async function submit() {
  submitting.value = true
  error.value = null
  try {
    const org = await createOrganisation({ name: name.value.trim(), slug: slug.value.trim() })
    // Optional image: the org already exists, so an upload failure shouldn't block the flow; the
    // org's Settings tab lets the user retry.
    if (imageFile.value) {
      try {
        await uploadOrganisationImage(org.id, imageFile.value)
      } catch {
        /* retried from Settings */
      }
    }
    open.value = false
    // Hand the new organisation to a manager next: open its Managers tab with a one-off hint.
    router.push({ path: `/orgs/${org.id}`, query: { tab: 'managers', created: '1' } })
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
    title="New organisation"
    description="An institution, such as a museum or site. It holds projects and their managers."
  >
    <form class="space-y-5" novalidate @submit.prevent="submit">
      <Field id="org-name" label="Name">
        <Input id="org-name" v-model="name" autocomplete="organization" placeholder="National Archaeological Museum" required />
      </Field>

      <Field
        id="org-slug"
        label="Slug"
        hint="Lowercase letters, numbers and dashes. Used in links and can't be changed later."
        :error="slugError"
        v-slot="{ describedBy, invalid }"
      >
        <Input
          id="org-slug"
          v-model="slug"
          placeholder="national-archaeological-museum"
          :aria-describedby="describedBy"
          :aria-invalid="invalid"
          required
          @input="slugEdited = true"
        />
      </Field>

      <Field id="org-image" label="Branding image" optional hint="PNG, JPEG or WebP, up to 2 MB." v-slot="{ describedBy }">
        <FilePicker id="org-image" v-model="imageFile" accept="image/png,image/jpeg,image/webp" :described-by="describedBy" />
      </Field>

      <Alert v-if="error" variant="error">{{ error }}</Alert>

      <div class="flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-end">
        <Button type="button" variant="ghost" @click="open = false">Cancel</Button>
        <Button type="submit" variant="primary" :disabled="submitting || !name.trim() || !slug || !!slugError">
          {{ submitting ? 'Creating…' : 'Create organisation' }}
        </Button>
      </div>
    </form>
  </FormDialog>
</template>
