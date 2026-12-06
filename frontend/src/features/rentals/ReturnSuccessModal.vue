<script setup>
import { ref } from 'vue'

// Rückgabeinformationen und mögliche Aktualisierungsfehler übernehmen
defineProps({
  details: {
    type: Object,
    default: null,
  },
  error: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['close'])

const returnDialog = ref(null)

// Rückgabebestätigung als modalen Dialog öffnen
function open() {
  if (returnDialog.value && !returnDialog.value.open) {
    returnDialog.value.showModal()
  }
}

// Rückgabebestätigung schließen
function close() {
  returnDialog.value?.close()
}

defineExpose({ open })
</script>

<template>
  <dialog
    ref="returnDialog"
    class="rental-dialog return-success-dialog"
    aria-labelledby="return-success-title"
    aria-describedby="return-success-description"
    @close="emit('close')"
  >
    <template v-if="details">
      <h2 id="return-success-title">
        <span aria-hidden="true">✓</span>
        Rückgabe erfolgreich!
      </h2>

      <p id="return-success-description">
        Bitte die Schlittschuhe in folgendes Fach zurücklegen:
      </p>

      <!-- Aktuellen Lagerort aus der API-Antwort hervorheben -->
      <div class="return-location-display">
        <span>Regalfach</span>
        <strong>{{ details.storageLocation }}</strong>
      </div>

      <!-- Zurückgegebenes Schlittschuhpaar eindeutig beschreiben -->
      <div class="return-skate-details">
        <strong>Bestand #{{ details.skateId }}</strong>

        <p>
          {{ details.type }} · {{ details.category }} · {{ details.color }}
        </p>

        <p>Größe {{ details.size }}</p>
      </div>

      <!-- Erfolgreiche Rückgabe auch bei fehlgeschlagener Datenaktualisierung bestätigen -->
      <p
        v-if="error"
        class="rental-dialog-error"
        role="alert"
      >
        {{ error }}
      </p>

      <button
        type="button"
        class="btn btn-primary btn-full"
        autofocus
        @click="close"
      >
        Verstanden
      </button>
    </template>
  </dialog>
</template>