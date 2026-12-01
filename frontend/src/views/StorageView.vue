<script setup>
import { useRouter } from 'vue-router'
import StorageOverview from '../features/storage/StorageOverview.vue'
import { useRentalSystem } from '../composables/useRentalSystem'

// Zugriff auf den zentralen Anwendungszustand und die Navigation
const system = useRentalSystem()
const router = useRouter()

// Geeignetes Regalfach auswählen und zur Bestandserfassung zurückkehren
async function chooseLocation(code) {
  if (!system.chooseStorageLocation(code)) return

  await router.push('/skates')
}

// Regalfachauswahl abbrechen und zur Bestandserfassung zurückkehren
async function cancelSelection() {
  system.cancelStorageSelection()

  await router.push('/skates')
}
</script>

<template>
  <!-- Seitenüberschrift -->
  <header class="page-header">
    <h1>Regalübersicht</h1>
    <p>Regalkapazitäten und einzelne Fächer im Überblick</p>
  </header>

  <!-- Hinweise und Abbruchmöglichkeit während der Regalfachauswahl -->
  <section
    v-if="system.selectingStorageLocation.value"
    class="panel"
  >
    <div class="panel-body storage-selection-guide">
      <p>
        Wähle ein Regalfach mit mindestens
        <strong>{{ system.requiredStorageCapacity.value }}</strong>
        freien Slot(s).
      </p>

      <button
        type="button"
        class="btn btn-secondary"
        @click="cancelSelection"
      >
        Auswahl abbrechen
      </button>
    </div>
  </section>

  <!-- Übersicht der Gesamtkapazitäten je Regal -->
  <section class="panel storage-capacity-panel">
    <div class="panel-header">
      <h2>Regalkapazität</h2>
    </div>

    <div class="panel-body">
      <div class="shelf-capacity-grid">
        <div
          v-for="shelf in system.shelfCapacity.value"
          :key="shelf.shelf"
          class="shelf-capacity-item"
        >
          <!-- Regalbezeichnung und aktuelle Belegung -->
          <div class="shelf-capacity-label">
            <strong>Regal {{ shelf.shelf }}</strong>
            <span>{{ shelf.occupied }}/{{ shelf.maximum }}</span>
          </div>

          <!-- Visuelle Darstellung der Regalauslastung -->
          <div class="storage-progress" aria-hidden="true">
            <div
              class="storage-progress-fill"
              :style="{
                width: shelf.maximum
                  ? `${Math.min(100, shelf.occupied / shelf.maximum * 100)}%`
                  : '0%'
              }"
            ></div>
          </div>

          <!-- Verbleibende freie Lagerkapazität -->
          <small>
            {{ shelf.maximum - shelf.occupied }} Slot(s) frei
          </small>
        </div>
      </div>
    </div>
  </section>

  <!-- Detaillierte Regalübersicht mit optionaler Regalfachauswahl -->
  <section id="regale" class="panel">
    <div class="panel-header">
      <h2>Regalübersicht</h2>
    </div>

    <div class="panel-body">
      <StorageOverview
        :locations="system.storageLocations.value"
        :selection-mode="system.selectingStorageLocation.value"
        :required-capacity="system.requiredStorageCapacity.value"
        @choose-location="chooseLocation"
      />
    </div>
  </section>
</template>