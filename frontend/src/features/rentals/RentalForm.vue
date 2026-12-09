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
  'print-receipt',
  'close',
])

// Ausleihe nur bei verfügbarem Bestand und ohne laufende Anfrage auslösen
function submitForm() {
  if (
    props.isSubmitting ||
    props.returnCode ||
    props.skate.availableQuantity <= 0
  ) {
    return
  }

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
        class="btn btn-secondary btn-full"
        @click="emit('print-receipt')"
      >
        <span aria-hidden="true">🖨</span>
        Beleg drucken
      </button>

      <button
        type="button"
        class="btn btn-primary btn-full"
        @click="emit('close')"
      >
        Verstanden
      </button>
    </div>

    <!-- Ausleihbeleg ausschließlich für die Druckausgabe bereitstellen -->
    <Teleport to="body">
      <article v-if="returnCode" class="rental-print-receipt">
        <h1>Schlittschuhverleih</h1>
        <h2>Ausleihbeleg</h2>

        <div class="receipt-skate-details">
          <p>Bestand: #{{ skate.id }}</p>
          <p>Typ: {{ skate.type }}</p>
          <p>Kategorie: {{ skate.category }}</p>
          <p>Farbe: {{ skate.color }}</p>
          <p>Größe: {{ skate.size }}</p>
        </div>

        <div class="receipt-return-code">
          <span>Rückgabecode</span>
          <strong>{{ returnCode }}</strong>
        </div>

        <p class="receipt-note">
          Bitte diesen Beleg bei der Rückgabe der Schlittschuhe vorzeigen.
        </p>

        <p class="receipt-note">
          Vielen Dank für Ihren Besuch!
        </p>
      </article>
    </Teleport>
  </div>
</template>