import { onUnmounted, ref, watch, type Ref } from 'vue'

/**
 * Loads a bearer-authenticated image as an object URL. Tokens live in memory (never in storage),
 * so an authed endpoint cannot be used directly as an `<img src>`; we fetch the bytes via axios and
 * expose a blob: URL instead. Call `reload()` after the image changes (upload/remove).
 */
export function useAuthedImage(fetcher: () => Promise<Blob>, enabled: Ref<boolean>) {
  const url = ref<string | null>(null)

  function revoke() {
    if (url.value) {
      URL.revokeObjectURL(url.value)
      url.value = null
    }
  }

  async function load() {
    revoke()
    if (!enabled.value) return
    try {
      url.value = URL.createObjectURL(await fetcher())
    } catch {
      url.value = null
    }
  }

  watch(enabled, load, { immediate: true })
  onUnmounted(revoke)

  return { url, reload: load }
}
