<script setup>
import { computed } from 'vue'

// Meldung und Typ übernehmen
const props = defineProps({
  message: { type: String, default: '' },
  type: {
    type: String,
    default: 'error',
    validator: value => ['error', 'success'].includes(value),
  },
})

const emit = defineEmits(['close'])

// Überschrift nach Meldungstyp auswählen
const title = computed(() => props.type === 'error' ? 'Hinweis' : 'Erfolgreich')
</script>

<template>
  <!-- Benachrichtigung entsprechend dem Meldungstyp anzeigen -->
  <div
    v-if="message"
    class="toast-notification"
    :class="type === 'error' ? 'toast-error' : 'toast-success'"
    :role="type === 'error' ? 'alert' : 'status'"
  >
    <!-- Visueller Indikator für Erfolg oder Fehler -->
    <span class="toast-icon" aria-hidden="true">
      {{ type === 'error' ? '!' : '✓' }}
    </span>

    <!-- Überschrift und Meldungsinhalt -->
    <div class="toast-content">
      <strong>{{ title }}</strong>
      <p>{{ message }}</p>
    </div>

    <!-- Benachrichtigung manuell schließen -->
    <button
      type="button"
      class="toast-close"
      aria-label="Benachrichtigung schließen"
      @click="emit('close')"
    >×</button>
  </div>
</template>