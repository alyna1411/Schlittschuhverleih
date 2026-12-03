<script setup>
import { computed, ref } from 'vue'
import RentalList from '../features/rentals/RentalList.vue'
import { useRentalSystem } from '../composables/useRentalSystem'

const system = useRentalSystem()

// Suchzustand für aktive Ausleihen verwalten
const rentalSearch = ref('')

// Prüfen, ob ein Suchbegriff eingegeben wurde
const isFiltered = computed(() => rentalSearch.value.trim() !== '')

// Aktive Ausleihen nach Ausleih-ID oder Bestands-ID filtern
const filteredRentals = computed(() => {
  const query = rentalSearch.value.trim()

  if (!query) return system.rentals.value
  if (!/^[1-9]\d*$/.test(query)) return []

  const id = Number(query)

  if (!Number.isSafeInteger(id)) return []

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
</script>

<template>
  <header class="page-header">
    <h1>Ausleihe</h1>
    <p>Aktive Ausleihen und zugehörige Rückgabecodes einsehen</p>
  </header>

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
</template>