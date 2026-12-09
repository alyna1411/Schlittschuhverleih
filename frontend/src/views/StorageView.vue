<script setup>
import { computed, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import StorageOverview from '../features/storage/StorageOverview.vue'
import { useRentalSystem } from '../composables/useRentalSystem'

// Zugriff auf den zentralen Anwendungszustand und die Navigation
const system = useRentalSystem()
const router = useRouter()

// Laufenden Speichervorgang bei einem Lagerortwechsel verfolgen
const isUpdating = ref(false)

// Seitenwechsel während eines laufenden Lagerortwechsels verhindern
onBeforeRouteLeave(() => {
  return !isUpdating.value
})

// Zu verschiebenden Bestand und dessen bisherigen Lagerort ermitteln
const selectedSkate = computed(() =>
  system.skates.value.find(
    skate => skate.id === system.storageSelectionSkateId.value,
  )
)

const currentStorageLocation = computed(() =>
  selectedSkate.value?.storageLocation ?? ''
)

// Geeignetes Regalfach auswählen und gegebenenfalls Lagerort ändern
async function chooseLocation(code) {
  if (isUpdating.value)
  {
    return
  }

  // Auswahlzustand vor der Bestätigung sichern
  const skateId = system.storageSelectionSkateId.value
  const originalLocation = currentStorageLocation.value

  if (!system.chooseStorageLocation(code))
  {
    return
  }

  // Lagerortwechsel nur bei einem tatsächlich anderen Regalfach speichern
  if (skateId !== null && code !== originalLocation) {
    isUpdating.value = true

    try {
      const result = await system.updateStorageLocation(skateId, code)

      // Bei einem Konflikt die Auswahl eines anderen Regalfachs ermöglichen
      if (!result.ok) {
        const skate = system.skates.value.find(item => item.id === skateId)

        if (router.currentRoute.value.path === '/storage' && skate) {
          system.beginStorageSelection(skate.totalQuantity, skateId)
        } else {
          system.cancelStorageSelection()
        }

        return
      }
    } finally {
      isUpdating.value = false
    }
  }

  // Auswahlzustand zurücksetzen, ohne das Erfassungsformular zu verändern
  system.cancelStorageSelection()

  // Nur bei weiterhin geöffneter Regalübersicht zum Bestand zurückkehren
  if (router.currentRoute.value.path === '/storage') {
    await router.push('/skates')
  }
}

// Regalfachauswahl abbrechen und zur Bestandserfassung zurückkehren
async function cancelSelection() {
  if (isUpdating.value)
  {
    return
  }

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
    v-if="system.selectingStorageLocation.value || isUpdating"
    class="panel"
  >
    <div class="panel-body storage-selection-guide">
      <!-- Status während eines laufenden Lagerortwechsels -->
      <p v-if="isUpdating" role="status">
        Lagerort wird aktualisiert …
      </p>

      <!-- Hinweise zum Lagerortwechsel eines vorhandenen Bestands -->
      <p v-else-if="selectedSkate">
        Wähle für Bestand
        <strong>#{{ selectedSkate.id }}</strong>
        ein Regalfach mit mindestens
        <strong>{{ system.requiredStorageCapacity.value }}</strong>
        freien Slot(s).
      </p>

      <!-- Hinweise zur Regalfachauswahl bei einer Neuanlage -->
      <p v-else>
        Wähle ein Regalfach mit mindestens
        <strong>{{ system.requiredStorageCapacity.value }}</strong>
        freien Slot(s).
      </p>

      <button
        type="button"
        class="btn btn-secondary"
        :disabled="isUpdating"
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

      <!-- Auf reservierte Lagerkapazitäten bei aktiven Ausleihen hinweisen -->
      <p class="panel-description">
        Ausgeliehene Paare belegen weiterhin ihre reservierten Regalslots.
      </p>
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
        :skates="system.skates.value"
        :selection-mode="system.selectingStorageLocation.value && !isUpdating"
        :required-capacity="system.requiredStorageCapacity.value"
        :current-location="currentStorageLocation"
        @choose-location="chooseLocation"
      />
    </div>
  </section>
</template>