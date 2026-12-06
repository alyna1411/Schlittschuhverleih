<script setup>
import { ref, computed } from 'vue'

import skatesWhite from '../../assets/skates/eiskunstschuhe-damen-weiss.png'
import skatesBlack from '../../assets/skates/eiskunstschuhe-herren-schwarz.png'
import skatesRed from '../../assets/skates/eishockeyschuhe-rot.png'
import skatesBlue from '../../assets/skates/freizeitschuhe-blau.png'

const props = defineProps({
  skates: {
    type: Array,
    required: true,
  },
  isUpdating: {
    type: Boolean,
    default: false,
  },
})

// Ereignisse für Bestandsänderungen, Lagerortwechsel, Ausleihe und Löschung weitergeben
const emit = defineEmits([
  'update-quantity',
  'choose-storage-for-skate',
  'choose-skate-for-rental',
  'choose-skate-for-deletion',
])

// Filterbereich
const showFilters = ref(false)
const filterType = ref('')
const filterCategory = ref('')
const filterSize = ref('')

// Sortierung
const sortColumn = ref('size')
const sortDirection = ref('asc')

// Sortierspalte und Sortierrichtung festlegen
function sortBy(column) {
  if (sortColumn.value === column) {
    sortDirection.value =
      sortDirection.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortColumn.value = column
    sortDirection.value = 'asc'
  }
}

// Schlittschuhbestände anhand der gewählten Filter eingrenzen
const filteredSkates = computed(() => {
  return props.skates.filter(skate => {
    const matchesType =
      !filterType.value || skate.type === filterType.value

    const matchesCategory =
      !filterCategory.value ||
      skate.category === filterCategory.value

    const matchesSize =
      !filterSize.value ||
      skate.size === Number(filterSize.value)

    return matchesType && matchesCategory && matchesSize
  })
})

// Gefilterte Schlittschuhbestände sortieren
const sortedSkates = computed(() => {
  return [...filteredSkates.value].sort((a, b) => {
    let comparison = 0

    if (sortColumn.value === 'size') {
      comparison = a.size - b.size
    } else {
      comparison = String(a[sortColumn.value] ?? '')
        .localeCompare(
          String(b[sortColumn.value] ?? ''),
          'de',
          { sensitivity: 'base' }
        )
    }

    return sortDirection.value === 'asc'
      ? comparison
      : -comparison
  })
})

// Filter auf Ausgangszustand zurücksetzen
function resetFilters() {
  filterType.value = ''
  filterCategory.value = ''
  filterSize.value = ''
}

// Bildvorschau
const previewImage = ref(null)
const previewDescription = ref('')
const previewDialog = ref(null)

// Passendes Schlittschuhbild anhand von Typ und Farbe bestimmen
function getSkateImage(skate) {
  const type = skate.type?.trim().toLowerCase()
  const color = skate.color?.trim().toLowerCase()

  if (type === 'eiskunstlauf') {
    if (color === 'weiß' || color === 'weiss') {
      return skatesWhite
    }

    if (color === 'schwarz') {
      return skatesBlack
    }
  }

  if (type === 'eishockey') {
    return skatesRed
  }

  if (type === 'freizeit') {
    return skatesBlue
  }

  return null
}

// Beschreibung anhand der tatsächlichen Bestandsdaten erzeugen
function getSkateDescription(skate) {
  return `${skate.type} – ${skate.category} – ${skate.color}`
}

// Vergrößerte Bildansicht öffnen
function openSkatePreview(skate) {
  const image = getSkateImage(skate)

  if (!image) return

  previewImage.value = image
  previewDescription.value = getSkateDescription(skate)
  previewDialog.value?.showModal()
}

// Vergrößerte Bildansicht schließen
function closeSkatePreview() {
  previewDialog.value?.close()
}
</script>

<template>
  <p v-if="skates.length === 0" class="empty-message">
    Keine Schlittschuhe vorhanden.
  </p>

  <!-- Filterfunktion -->
  <div v-if="skates.length > 0" class="inventory-filters">
    <div class="inventory-filter-header">
      <button
        type="button"
        class="btn btn-secondary"
        :aria-expanded="showFilters"
        aria-controls="inventory-filter-fields"
        @click="showFilters = !showFilters"
      >
        ⚑ Filter {{ showFilters ? '▲' : '▼' }}
      </button>

      <span class="inventory-filter-count">
        {{ filteredSkates.length }} von {{ skates.length }} Einträgen
      </span>
    </div>

    <div
      v-show="showFilters"
      id="inventory-filter-fields"
      class="inventory-filter-fields"
    >
      <div class="inventory-filter-group">
        <label for="filter-type">Typ</label>
        <select id="filter-type" v-model="filterType">
          <option value="">Alle Typen</option>
          <option value="Eiskunstlauf">Eiskunstlauf</option>
          <option value="Eishockey">Eishockey</option>
          <option value="Freizeit">Freizeit</option>
        </select>
      </div>

      <div class="inventory-filter-group">
        <label for="filter-category">Kategorie</label>
        <select id="filter-category" v-model="filterCategory">
          <option value="">Alle Kategorien</option>
          <option value="Damen">Damen</option>
          <option value="Herren">Herren</option>
          <option value="Kinder">Kinder</option>
          <option value="Unisex">Unisex</option>
        </select>
      </div>

      <div class="inventory-filter-group">
        <label for="filter-size">Größe</label>
        <select id="filter-size" v-model="filterSize">
          <option value="">Alle Größen</option>
          <option
            v-for="size in 36"
            :key="size"
            :value="String(size + 19)"
          >
            {{ size + 19 }}
          </option>
        </select>
      </div>

      <button
        type="button"
        class="btn btn-secondary"
        @click="resetFilters"
      >
        Zurücksetzen
      </button>
    </div>
  </div>

  <!-- Bestandstabelle -->
  <div v-if="skates.length > 0" class="table-wrapper">
    <table class="data-table">
      <thead>
        <tr>
          <th scope="col">Bild</th>
          <th scope="col">Bestand #</th>

          <th
            scope="col"
            :aria-sort="sortColumn === 'type'
              ? (sortDirection === 'asc' ? 'ascending' : 'descending')
              : 'none'"
          >
            <button
              type="button"
              class="sort-button"
              @click="sortBy('type')"
            >
              Typ
              <span aria-hidden="true">
                {{ sortColumn === 'type'
                  ? (sortDirection === 'asc' ? '▲' : '▼')
                  : '⇅' }}
              </span>
            </button>
          </th>

          <th
            scope="col"
            :aria-sort="sortColumn === 'category'
              ? (sortDirection === 'asc' ? 'ascending' : 'descending')
              : 'none'"
          >
            <button
              type="button"
              class="sort-button"
              @click="sortBy('category')"
            >
              Kategorie
              <span aria-hidden="true">
                {{ sortColumn === 'category'
                  ? (sortDirection === 'asc' ? '▲' : '▼')
                  : '⇅' }}
              </span>
            </button>
          </th>

          <th
            scope="col"
            :aria-sort="sortColumn === 'size'
              ? (sortDirection === 'asc' ? 'ascending' : 'descending')
              : 'none'"
          >
            <button
              type="button"
              class="sort-button"
              @click="sortBy('size')"
            >
              Größe
              <span aria-hidden="true">
                {{ sortColumn === 'size'
                  ? (sortDirection === 'asc' ? '▲' : '▼')
                  : '⇅' }}
              </span>
            </button>
          </th>

          <th scope="col">Farbe</th>
          <th scope="col">Gesamt</th>
          <th scope="col">Verfügbar</th>
          <th scope="col">Regalfach</th>
          <th scope="col">Aktionen</th>
        </tr>
      </thead>

      <tbody>
        <tr
          v-for="skate in sortedSkates"
          :key="skate.id"
        >
          <td>
            <button
              v-if="getSkateImage(skate)"
              type="button"
              class="skate-thumbnail-button"
              title="Bild vergrößern"
              :aria-label="`Bild vergrößern: ${getSkateDescription(skate)}`"
              @click="openSkatePreview(skate)"
            >
              <img
                :src="getSkateImage(skate)"
                :alt="getSkateDescription(skate)"
                class="skate-thumbnail"
              />
            </button>

            <span v-else>–</span>
          </td>

          <td>#{{ skate.id }}</td>
          <td>{{ skate.type }}</td>
          <td>{{ skate.category }}</td>
          <td>{{ skate.size }}</td>
          <td>{{ skate.color }}</td>
          <td>{{ skate.totalQuantity }}</td>

          <td>
            <span
              class="availability"
              :class="{
                empty: skate.availableQuantity === 0
              }"
            >
              {{ skate.availableQuantity }}
            </span>
          </td>

          <!-- Zugeordnetes Regalfach anzeigen und Lagerortwechsel ermöglichen -->
          <td>
            <div class="table-actions">
              <span>{{ skate.storageLocation || '–' }}</span>

              <!-- Regalfachauswahl für vorhandenen Bestand öffnen -->
              <button
                type="button"
                class="btn btn-secondary btn-icon"
                title="Regalfach bearbeiten"
                :aria-label="`Regalfach für Bestand #${skate.id} bearbeiten`"
                :disabled="isUpdating"
                @click="emit('choose-storage-for-skate', skate)"
              >
                ✎
              </button>
            </div>
          </td>

          <!-- Aktionen zur Bestandsänderung, Ausleihe und Löschung -->
          <td>
            <div class="table-actions">
              <!-- Bestand erhöhen -->
              <button
                type="button"
                class="btn btn-primary btn-icon"
                title="Bestand erhöhen"
                :aria-label="`Bestand #${skate.id} erhöhen`"
                :disabled="isUpdating"
                @click="emit('update-quantity', skate.id, 1)"
              >
                +
              </button>

              <!-- Bestand reduzieren -->
              <button
                type="button"
                class="btn btn-secondary btn-icon"
                title="Bestand reduzieren"
                :aria-label="`Bestand #${skate.id} reduzieren`"
                :disabled="
                  isUpdating ||
                  skate.availableQuantity <= 0 ||
                  skate.totalQuantity <= 1
                "
                @click="emit('update-quantity', skate.id, -1)"
              >
                −
              </button>

              <!-- Ausleihformular für den ausgewählten Bestand öffnen -->
              <button
                type="button"
                class="btn btn-primary btn-small"
                title="Schlittschuhe ausleihen"
                :aria-label="`Schlittschuhe aus Bestand #${skate.id} ausleihen`"
                :disabled="isUpdating || skate.availableQuantity <= 0"
                @click="emit('choose-skate-for-rental', skate.id)"
              >
                Ausleihen
              </button>

              <!-- Löschung nur bei vollständig verfügbarem Bestand anbieten -->
              <button
                type="button"
                class="btn btn-danger btn-small"
                :title="skate.availableQuantity !== skate.totalQuantity
                  ? 'Löschung nur bei vollständig verfügbarem Bestand möglich'
                  : 'Schlittschuhbestand löschen'"
                :aria-label="`Bestand #${skate.id} löschen`"
                :disabled="
                  isUpdating ||
                  skate.availableQuantity !== skate.totalQuantity
                "
                @click="emit('choose-skate-for-deletion', skate.id)"
              >
                Löschen
              </button>
            </div>
          </td>
        </tr>
      </tbody>
    </table>

    <p
      v-if="filteredSkates.length === 0"
      class="empty-message"
    >
      Keine Schlittschuhe gefunden.
    </p>
  </div>

  <!-- Vergrößerte Schlittschuhansicht -->
  <dialog
    ref="previewDialog"
    class="skate-preview-dialog"
    aria-label="Vergrößerte Schlittschuhansicht"
    @click.self="closeSkatePreview"
  >
    <div class="skate-preview">
      <button
        type="button"
        class="btn btn-secondary btn-small"
        @click="closeSkatePreview"
      >
        Schließen
      </button>

      <img
        v-if="previewImage"
        :src="previewImage"
        :alt="previewDescription"
      />

      <p>{{ previewDescription }}</p>
    </div>
  </dialog>
</template>