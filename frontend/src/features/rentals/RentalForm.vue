<script setup>
// Ausgewählten Bestand und Zustand des Ausleihvorgangs übernehmen
const props = defineProps({
  skate: {
    type: Object,
    required: true,
  },
  isSubmitting: {
    type: Boolean,
    default: false,
  },
  returnCode: {
    type: String,
    default: '',
  },
})

// Benutzeraktionen an die übergeordnete Ansicht weitergeben
const emit = defineEmits([
  'rent-skate',
  'cancel',
  'copy-code',
  'close',
])

// Ausleihe nur bei verfügbarem Bestand und ohne laufende Anfrage auslösen
function submitForm() {
  if (
    props.isSubmitting ||
    props.returnCode ||
    props.skate.availableQuantity <= 0
  ) return

  emit('rent-skate', props.skate.id)
}
</script>

<template>
  <div class="rental-form-container">
    <!-- Ausgewählten Schlittschuhbestand anzeigen -->
    <div class="rental-skate-details">
      <strong>Bestand #{{ skate.id }}</strong>
      <p>{{ skate.type }} · {{ skate.category }} · {{ skate.color }}</p>
      <p>Größe {{ skate.size }} · Regalfach {{ skate.storageLocation }}</p>
    </div>

    <!-- Ausleihe eines verfügbaren Schlittschuhpaars bestätigen -->
    <form
      v-if="!returnCode"
      class="rental-form"
      @submit.prevent="submitForm"
    >
      <div class="rental-form-details">
        <span>Verfügbare Paare</span>
        <strong>{{ skate.availableQuantity }}</strong>
      </div>

      <p v-if="skate.availableQuantity <= 0" class="empty-message">
        Aktuell ist kein Schlittschuhpaar verfügbar.
      </p>

      <button
        type="submit"
        class="btn btn-primary btn-full"
        :disabled="isSubmitting || skate.availableQuantity <= 0"
      >
        {{ isSubmitting ? 'Wird ausgeliehen …' : 'Ausleihe bestätigen' }}
      </button>

      <button
        type="button"
        class="btn btn-secondary btn-full"
        :disabled="isSubmitting"
        @click="emit('cancel')"
      >
        Abbrechen
      </button>
    </form>

    <!-- Rückgabecode nach erfolgreicher Ausleihe dauerhaft anzeigen -->
    <div v-else class="rental-success">
      <p role="status">Ein Schlittschuhpaar wurde erfolgreich ausgeliehen.</p>

      <div class="rental-code-display">
        <span>Rückgabecode</span>
        <strong class="return-code">{{ returnCode }}</strong>
      </div>

      <button
        type="button"
        class="btn btn-secondary btn-full"
        @click="emit('copy-code')"
      >
        Rückgabecode kopieren
      </button>

      <button
        type="button"
        class="btn btn-primary btn-full"
        @click="emit('close')"
      >
        Verstanden
      </button>
    </div>
  </div>
</template>