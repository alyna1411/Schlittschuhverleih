<script setup>
import { computed, ref } from 'vue'

// Lagerorte, Schlittschuhbestände und Einstellungen für die Regalfachauswahl
const props = defineProps({
  locations: { type: Array, default: () => [] },
  skates: { type: Array, default: () => [] },
  selectionMode: { type: Boolean, default: false },
  requiredCapacity: { type: Number, default: 1 },
  currentLocation: { type: String, default: '' },
})

// Ausgewähltes Regalfach an die übergeordnete Komponente weitergeben
const emit = defineEmits(['choose-location'])

// Aktuell angezeigtes Regal und verfügbare Regale
const selectedShelf = ref('A')
const shelves = ['A', 'B', 'C']

// Regalfächer des ausgewählten Regals filtern und sortieren
const visibleLocations = computed(() =>
  props.locations
    .filter(location => location.code.startsWith(selectedShelf.value))
    .sort((a, b) => a.code.localeCompare(b.code))
)

// Belegte Kapazität des ausgewählten Regals berechnen
const occupiedTotal = computed(() =>
  visibleLocations.value.reduce(
    (sum, location) => sum + location.occupiedPairs,
    0
  )
)

// Maximale Kapazität des ausgewählten Regals berechnen
const capacityTotal = computed(() =>
  visibleLocations.value.reduce(
    (sum, location) => sum + location.maxCapacity,
    0
  )
)

// Anzahl ausgeliehener Schlittschuhpaare je Regalfach berechnen
const rentedPairsByLocation = computed(() => {
  const counts = new Map()

  for (const skate of props.skates) {
    const rented = skate.totalQuantity - skate.availableQuantity
    const previous = counts.get(skate.storageLocation) ?? 0

    counts.set(skate.storageLocation, previous + rented)
  }

  return counts
})

// Anzahl ausgeliehener Paare für ein bestimmtes Regalfach ermitteln
function rentedPairs(code) {
  return rentedPairsByLocation.value.get(code) ?? 0
}

// Prüfen, ob ein Regalfach für die Neuanlage oder den Lagerortwechsel geeignet ist
function canSelect(location) {
  return props.selectionMode &&
    Number.isInteger(props.requiredCapacity) &&
    props.requiredCapacity >= 1 &&
    (
      location.code === props.currentLocation ||
      location.freeCapacity >= props.requiredCapacity
    )
}

// Geeignetes Regalfach an die übergeordnete Komponente weitergeben
function chooseLocation(location) {
  if (canSelect(location)) {
    emit('choose-location', location.code)
  }
}

// Belegungsstatus eines Regalfachs bestimmen
function status(location) {
  if (location.occupiedPairs >= location.maxCapacity) {
    return 'full'
  }

  if (location.occupiedPairs === 0) {
    return 'empty'
  }

  return 'partial'
}

// Prozentuale Belegung eines Regalfachs für den Kapazitätsbalken berechnen
function getOccupancyPercentage(location) {
  return Math.min(
    100,
    location.maxCapacity
      ? location.occupiedPairs / location.maxCapacity * 100
      : 0
  )
}
</script>

<template>
  <div class="storage-overview">
    <!-- Navigation zwischen den Regalen -->
    <div
      class="storage-tabs"
      role="group"
      aria-label="Regal auswählen"
    >
      <button
        v-for="shelf in shelves"
        :key="shelf"
        type="button"
        :aria-pressed="selectedShelf === shelf"
        :class="{ active: selectedShelf === shelf }"
        @click="selectedShelf = shelf"
      >
        Regal {{ shelf }}
      </button>
    </div>

    <!-- Zusammenfassung der Kapazität des ausgewählten Regals -->
    <div class="storage-summary">
      <strong>Regal {{ selectedShelf }}</strong>
      <span>
        {{ occupiedTotal }} / {{ capacityTotal }} Slot(s) belegt
      </span>
    </div>

    <!-- Regalfächer des ausgewählten Regals -->
    <div class="storage-grid">
      <component
        :is="selectionMode ? 'button' : 'div'"
        v-for="location in visibleLocations"
        :key="location.id"
        :type="selectionMode ? 'button' : undefined"
        :disabled="selectionMode ? !canSelect(location) : undefined"
        class="storage-slot"
        :class="[
          `storage-slot--${status(location)}`,
          {
            'storage-slot--selectable': canSelect(location),
            'storage-slot--unavailable':
              selectionMode && !canSelect(location),
          },
        ]"
        @click="chooseLocation(location)"
      >

        <!-- Regalfachcode und visuellen Belegungsindikator anzeigen -->
        <span class="storage-slot-header">
          <strong>{{ location.code }}</strong>
          <span
            class="storage-indicator"
            :class="`storage-indicator--${status(location)}`"
            aria-hidden="true"
          ></span>
        </span>

        <!-- Aktuelle Belegung und maximale Kapazität -->
        <span class="storage-count">
          {{ location.occupiedPairs }}/{{ location.maxCapacity }}
        </span>

        <!-- Visuelle Darstellung der Regalfachbelegung -->
        <span class="storage-progress" aria-hidden="true">
          <span
            class="storage-progress-fill"
            :style="{ width: `${getOccupancyPercentage(location)}%` }"
          ></span>
        </span>

        <!-- Freie Lagerkapazität anzeigen -->
        <span class="storage-free">
          {{
            location.freeCapacity <= 0
              ? 'Voll'
              : location.occupiedPairs === 0
                ? `Leer · ${location.freeCapacity} Slot(s) frei`
                : `${location.freeCapacity} Slot(s) frei`
          }}
        </span>

        <!-- Ausgeliehene Paare innerhalb der reservierten Lagerkapazität anzeigen -->
        <span
          v-if="rentedPairs(location.code) > 0"
          class="storage-rented"
        >
          davon {{ rentedPairs(location.code) }} Paar(e) aktuell ausgeliehen
        </span>

        <!-- Eignung des Regalfachs im Auswahlmodus anzeigen -->
        <span
          v-if="selectionMode"
          class="storage-slot-choice"
        >
          {{
            location.code === currentLocation
              ? 'Aktuelles Regalfach'
              : canSelect(location)
                ? 'Dieses Regalfach wählen'
                : 'Nicht genügend freie Slots'
          }}
        </span>
      </component>
    </div>
  </div>
</template>