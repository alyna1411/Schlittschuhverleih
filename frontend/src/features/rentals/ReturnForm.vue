<script setup>
import { ref, computed } from 'vue'

// Zustand des Rückgabevorgangs übernehmen
const props = defineProps({
  isSubmitting: {
    type: Boolean,
    default: false,
  },
})

// Rückgabeaktion an die übergeordnete Ansicht weitergeben
const emit = defineEmits(['return-rental'])

// Rückgabecode und Referenz zum Eingabefeld verwalten
const returnCode = ref('')
const returnInput = ref(null)

// Rückgabecode automatisch bereinigen und formatieren
function formatCode(event) {
  const cleaned = event.target.value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8)

  returnCode.value = cleaned.length > 4
    ? `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`
    : cleaned

  event.target.value = returnCode.value
}

// Rückgabecode auf Vollständigkeit und gültiges Format prüfen
const isValid = computed(() =>
  /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(returnCode.value),
)

// Gültigen Rückgabecode übermitteln und mehrfache Anfragen verhindern
function submitForm() {
  if (!isValid.value || props.isSubmitting) {
    return
  }

  emit('return-rental', returnCode.value)
}

// Eingabefeld nach erfolgreicher Rückgabe zurücksetzen
function resetForm() {
  returnCode.value = ''
}

// Eingabefeld für die nächste Rückgabe fokussieren
function focusInput() {
  returnInput.value?.focus()
}

// Formularsteuerung für die übergeordnete Ansicht bereitstellen
defineExpose({ resetForm, focusInput })
</script>

<template>
  <form class="return-form" @submit.prevent="submitForm">
    <label for="return-code" class="return-label">
      Rückgabecode
    </label>

    <input
      ref="returnInput"
      id="return-code"
      class="return-input"
      :value="returnCode"
      @input="formatCode"
      type="text"
      placeholder="XXXX-XXXX"
      maxlength="9"
      autocomplete="off"
      autocapitalize="characters"
      spellcheck="false"
      :disabled="isSubmitting"
      required
    />

    <button
      type="submit"
      class="btn btn-primary btn-full"
      :disabled="!isValid || isSubmitting"
    >
      {{ isSubmitting ? 'Wird zurückgegeben …' : 'Zurückgeben' }}
    </button>
  </form>
</template>