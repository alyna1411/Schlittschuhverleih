<script setup>
import { computed, nextTick, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import RentalList from '../features/rentals/RentalList.vue'
import ReturnForm from '../features/rentals/ReturnForm.vue'
import ReturnSuccessModal from '../features/rentals/ReturnSuccessModal.vue'
import { useRentalSystem } from '../composables/useRentalSystem'

// Zugriff auf den zentralen Anwendungszustand
const system = useRentalSystem()

// Formular, Rückgabedialog und laufende Rückgabe verwalten
const returnForm = ref(null)
const returnSuccessModal = ref(null)
const isSubmitting = ref(false)

// Seitenwechsel während einer laufenden Rückgabe verhindern
onBeforeRouteLeave(() => {
  return !isSubmitting.value
})

// Suchzustand für aktive Ausleihen verwalten
const rentalSearch = ref('')

// Prüfen, ob ein Suchbegriff eingegeben wurde
const isFiltered = computed(() => rentalSearch.value.trim() !== '')

// Aktive Ausleihen nach Ausleih-ID oder Bestands-ID filtern
const filteredRentals = computed(() => {
  const query = rentalSearch.value.trim()

  if (!query) {
    return system.rentals.value
  }

  if (!/^[1-9]\d*$/.test(query)) {
    return []
  }

  const id = Number(query)

  if (!Number.isSafeInteger(id)) {
    return []
  }

  return system.rentals.value.filter(
    rental => rental.id === id || rental.skateId === id,
  )
})

// Eingabe der Ausleihsuche auf Ziffern beschränken
function filterInput(event) {
  const digits = event.target.value.replace(/[^0-9]/g, '')

  rentalSearch.value = digits
  event.target.value = digits
}

// Suchbegriff zurücksetzen und alle aktiven Ausleihen anzeigen
function resetSearch() {
  rentalSearch.value = ''
}

// Rückgabe durchführen und mehrfache Anfragen verhindern
async function returnRental(code) {
  if (isSubmitting.value || system.completedReturn.value) {
    return
  }

  isSubmitting.value = true

  try {
    const returned = await system.returnRental(code)

    // Formular nur nach erfolgreicher Rückgabe zurücksetzen
    if (returned) {
      returnForm.value?.resetForm()

      // Aktualisierte Rückgabeinformationen vor dem Öffnen darstellen
      await nextTick()

      returnSuccessModal.value?.open()
    }
  } finally {
    isSubmitting.value = false
  }
}

// Rückgabebestätigung abschließen und nächste Eingabe vorbereiten
async function closeReturnConfirmation() {
  system.closeCompletedReturn()

  await nextTick()

  returnForm.value?.focusInput()
}
</script>

<template>
  <header class="page-header">
    <h1>Ausleihe &amp; Rückgabe</h1>
    <p>Aktive Ausleihen einsehen und Schlittschuhe zurückgeben</p>
  </header>

  <div class="rental-content-grid">
    <!-- Schlittschuhe anhand eines gültigen Rückgabecodes zurückgeben -->
    <section class="panel">
      <div class="panel-header">
        <h2>Schlittschuhe zurückgeben</h2>
      </div>

      <div class="panel-body">
        <p class="panel-description">
          Gib den Rückgabecode des ausgeliehenen Schlittschuhpaars ein.
        </p>

        <ReturnForm
          ref="returnForm"
          :is-submitting="isSubmitting"
          @return-rental="returnRental"
        />
      </div>
    </section>

    <!-- Aktive Ausleihen nach Ausleih-ID oder Bestands-ID suchen -->
    <section class="panel">
      <div class="panel-header">
        <h2>Ausleihe suchen</h2>
      </div>

      <div class="panel-body">
        <label class="search-label" for="rental-search">
          Ausleih-ID oder Bestands-ID
        </label>

        <input
          id="rental-search"
          :value="rentalSearch"
          @input="filterInput"
          class="rental-search-input"
          type="text"
          inputmode="numeric"
          pattern="[0-9]*"
          autocomplete="off"
          placeholder="z. B. 12"
        />

        <p class="panel-description">
          Die aktive Ausleihtabelle wird direkt gefiltert.
        </p>

        <p class="search-result-count" aria-live="polite">
          {{ filteredRentals.length }} von {{ system.rentals.value.length }}
          aktiven Ausleihen
        </p>

        <button
          type="button"
          class="btn btn-secondary"
          :disabled="!isFiltered"
          @click="resetSearch"
        >
          Zurücksetzen
        </button>
      </div>
    </section>
  </div>

  <!-- Gefilterte Ausleihen in der Ausleihtabelle darstellen -->
  <section id="ausleihen" class="panel">
    <div class="panel-header">
      <h2>Aktive Ausleihen</h2>
    </div>

    <div class="panel-body">
      <RentalList
        :rentals="filteredRentals"
        :is-filtered="isFiltered"
      />
    </div>
  </section>

  <!-- Erfolgreiche Rückgabe mit aktuellem Regalfach bestätigen -->
  <ReturnSuccessModal
    ref="returnSuccessModal"
    :details="system.completedReturn.value"
    :error="system.error.value"
    @close="closeReturnConfirmation"
  />
</template>