<script setup>
import { computed, nextTick, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import SkateForm from '../features/skates/SkateForm.vue'
import SkateList from '../features/skates/SkateList.vue'
import RentalForm from '../features/rentals/RentalForm.vue'
import { useRentalSystem } from '../composables/useRentalSystem'

// Zugriff auf den zentralen Anwendungszustand und die Navigation
const system = useRentalSystem()
const router = useRouter()

// Referenzen auf Formular, Bestandstabelle und modale Dialoge
const skateForm = ref(null)
const inventory = ref(null)
const rentalDialog = ref(null)
const deleteDialog = ref(null)

// Gemeinsamer Zustand für laufende Speichervorgänge
const isSubmitting = ref(false)

// Seitenwechsel während laufender Speichervorgänge verhindern
onBeforeRouteLeave(() => {
  return !isSubmitting.value
})

// Lokaler Auswahlzustand für die Bestandslöschung
const selectedDeleteSkateId = ref(null)

// Aktuell zur Ausleihe ausgewählten Bestand ermitteln
const selectedRentalSkate = computed(() =>
  system.skates.value.find(
    skate => skate.id === system.selectedSkateId.value,
  )
)

// Aktuell zur Löschung ausgewählten Bestand ermitteln
const selectedDeleteSkate = computed(() =>
  system.skates.value.find(
    skate => skate.id === selectedDeleteSkateId.value,
  )
)

// Neue Schlittschuhe erfassen und Formular nach Erfolg zurücksetzen
async function addSkate(data) {
  if (isSubmitting.value)
  {
    return
  }

  isSubmitting.value = true

  try {
    const result = await system.addSkate(data)

    if (result.ok) {
      skateForm.value?.resetForm()
      system.clearSelectedStorageLocation()
    }
  } finally {
    isSubmitting.value = false
  }
}

// Vorhandenen Bestand erhöhen oder reduzieren
async function updateQuantity(id, change) {
  if (isSubmitting.value) return

  isSubmitting.value = true

  try {
    await system.updateQuantity(id, change)
  } finally {
    isSubmitting.value = false
  }
}

// Regalfachauswahl mit benötigter Lagerkapazität öffnen
async function openStoragePicker(quantity) {
  if (isSubmitting.value) return

  system.beginStorageSelection(quantity)
  await router.push('/storage')
}

// Regalfachauswahl für den Lagerortwechsel eines vorhandenen Bestands öffnen
async function openInventoryStoragePicker(skate) {
  if (isSubmitting.value) return

  system.beginStorageSelection(skate.totalQuantity, skate.id)
  await router.push('/storage')
}

// Verfügbaren Bestand auswählen und Ausleihformular öffnen
async function openRentalForm(id) {
  if (
    isSubmitting.value ||
    rentalDialog.value?.open ||
    deleteDialog.value?.open
  ) return

  const skate = system.skates.value.find(item => item.id === id)

  if (!skate || skate.availableQuantity <= 0) return

  // Vorherigen Ausleihzustand und bestehende Meldungen zurücksetzen
  system.closeToast()
  system.lastRentalCode.value = ''
  system.lastRentalSkateId.value = null
  system.selectedSkateId.value = id

  // Dialog erst nach Aktualisierung der Formulardaten öffnen
  await nextTick()
  rentalDialog.value?.showModal()
}

// Bestätigte Ausleihe durchführen und mehrfache Anfragen verhindern
async function rentSkate(id) {
  if (
    isSubmitting.value ||
    system.lastRentalCode.value ||
    !rentalDialog.value?.open ||
    selectedRentalSkate.value?.id !== id ||
    selectedRentalSkate.value.availableQuantity <= 0
  ) {
    return
  }

  isSubmitting.value = true

  try {
    await system.rentSkate(id)
  } finally {
    isSubmitting.value = false
  }
}

// Ausleihbeleg nach erfolgreicher Ausleihe drucken
function printReceipt() {
  if (
    isSubmitting.value ||
    !rentalDialog.value?.open ||
    !system.lastRentalCode.value ||
    !selectedRentalSkate.value
  ) return

  window.print()
}

// Ausleihdialog schließen, sofern keine Anfrage läuft
function closeRentalForm() {
  if (isSubmitting.value) return

  rentalDialog.value?.close()
}

// Auswahlzustand nach dem Schließen des Dialogs zurücksetzen
function resetRentalSelection() {
  system.selectedSkateId.value = null
}

// Vollständig verfügbaren Bestand auswählen und Löschdialog öffnen
async function openDeleteDialog(id) {
  if (
    isSubmitting.value ||
    deleteDialog.value?.open ||
    rentalDialog.value?.open
  ) return

  const skate = system.skates.value.find(item => item.id === id)

  if (
    !skate ||
    skate.availableQuantity !== skate.totalQuantity
  ) return

  // Bestehende Meldungen zurücksetzen und Bestand auswählen
  system.closeToast()
  selectedDeleteSkateId.value = id

  // Dialog erst nach Aktualisierung der Bestandsinformationen öffnen
  await nextTick()
  deleteDialog.value?.showModal()
}

// Bestätigte Bestandslöschung durchführen
async function deleteSkate() {
  const skate = selectedDeleteSkate.value

  if (
    isSubmitting.value ||
    !deleteDialog.value?.open ||
    !skate ||
    skate.availableQuantity !== skate.totalQuantity
  ) return

  isSubmitting.value = true

  try {
    const result = await system.deleteSkate(skate.id)

    // Dialog nur nach erfolgreicher Löschung schließen
    if (result.ok) {
      deleteDialog.value?.close()

      // Fokus nach Entfernung des Tabellenbuttons zur Bestandsübersicht zurückführen
      await nextTick()
      inventory.value?.focus()
    }
  } finally {
    isSubmitting.value = false
  }
}

// Löschdialog schließen, sofern keine Anfrage läuft
function closeDeleteDialog() {
  if (isSubmitting.value) return

  deleteDialog.value?.close()
}

// Auswahlzustand nach dem Schließen des Löschdialogs zurücksetzen
function resetDeleteSelection() {
  selectedDeleteSkateId.value = null
}

// Schließen über die Escape-Taste während eines Speichervorgangs verhindern
function handleDialogCancel(event) {
  if (isSubmitting.value) {
    event.preventDefault()
  }
}

// Zur Bestandstabelle scrollen
function showInventory() {
  inventory.value?.scrollIntoView({
    behavior: 'smooth',
    block: 'start',
  })
}
</script>

<template>
  <!-- Seitenüberschrift -->
  <header class="page-header">
    <h1>Schlittschuhbestand</h1>
    <p>
      Schlittschuhe hinzufügen, Bestandsmengen ändern,
      Lagerorte wechseln, Schlittschuhe ausleihen und Bestände löschen
    </p>
  </header>

  <!-- Übersicht der aktuellen Bestandsmengen -->
  <div class="stats-grid">
    <button
      type="button"
      class="stat-card"
      @click="showInventory"
    >
      <span>Gesamtbestand</span>
      <strong>{{ system.totalPairs.value }}</strong>
    </button>

    <button
      type="button"
      class="stat-card"
      @click="showInventory"
    >
      <span>Verfügbar</span>
      <strong>{{ system.availablePairs.value }}</strong>
    </button>

    <button
      type="button"
      class="stat-card"
      :disabled="isSubmitting"
      @click="router.push('/rentals')"
    >
      <span>Ausgeliehen</span>
      <strong>{{ system.rentedPairs.value }}</strong>
    </button>
  </div>

  <!-- Formular zur Erfassung neuer Schlittschuhbestände -->
  <section class="panel">
    <div class="panel-header">
      <h2>Neue Schlittschuhe hinzufügen</h2>
    </div>

    <div class="panel-body">
      <SkateForm
        ref="skateForm"
        :selected-storage-location="system.selectedStorageLocation.value"
        :is-submitting="isSubmitting"
        @add-skate="addSkate"
        @choose-storage="openStoragePicker"
      />
    </div>
  </section>

  <!-- Tabelle der vorhandenen Schlittschuhbestände -->
  <section
    id="bestand"
    ref="inventory"
    class="panel"
    tabindex="-1"
  >
    <div class="panel-header">
      <h2>Schlittschuhbestand</h2>
    </div>

    <div class="panel-body">
      <SkateList
        :skates="system.skates.value"
        :is-updating="isSubmitting"
        @update-quantity="updateQuantity"
        @choose-storage-for-skate="openInventoryStoragePicker"
        @choose-skate-for-rental="openRentalForm"
        @choose-skate-for-deletion="openDeleteDialog"
      />
    </div>
  </section>

  <!-- Dialog zur Bestätigung einer Ausleihe und Anzeige des Rückgabecodes -->
  <dialog
    ref="rentalDialog"
    class="rental-dialog"
    aria-labelledby="rental-dialog-title"
    @cancel="handleDialogCancel"
    @close="resetRentalSelection"
  >
    <h2 id="rental-dialog-title">
      {{
        system.lastRentalCode.value
          ? 'Ausleihe erfolgreich'
          : 'Schlittschuhe ausleihen'
      }}
    </h2>

    <RentalForm
      v-if="selectedRentalSkate"
      :skate="selectedRentalSkate"
      :is-submitting="isSubmitting"
      :return-code="system.lastRentalCode.value"
      @rent-skate="rentSkate"
      @cancel="closeRentalForm"
      @copy-code="system.copyRentalCode"
      @print-receipt="printReceipt"
      @close="closeRentalForm"
    />

    <!-- Fehlermeldungen innerhalb des geöffneten Dialogs anzeigen -->
    <p
      v-if="system.error.value"
      class="rental-dialog-error"
      role="alert"
    >
      {{ system.error.value }}
    </p>
  </dialog>

  <!-- Dialog zur Bestätigung einer vollständigen Bestandslöschung -->
  <dialog
    ref="deleteDialog"
    class="delete-dialog"
    aria-labelledby="delete-dialog-title"
    aria-describedby="delete-dialog-description"
    @cancel="handleDialogCancel"
    @close="resetDeleteSelection"
  >
    <h2 id="delete-dialog-title">
      Schlittschuhe löschen?
    </h2>

    <div class="delete-dialog-content">
      <!-- Informationen zum ausgewählten Schlittschuhbestand -->
      <div
        v-if="selectedDeleteSkate"
        class="delete-skate-details"
      >
        <strong>Bestand #{{ selectedDeleteSkate.id }}</strong>

        <p>
          {{ selectedDeleteSkate.type }} ·
          {{ selectedDeleteSkate.category }} ·
          {{ selectedDeleteSkate.color }}
        </p>

        <p>Größe: {{ selectedDeleteSkate.size }}</p>
        <p>Regalfach: {{ selectedDeleteSkate.storageLocation }}</p>
        <p>
          Gesamtbestand: {{ selectedDeleteSkate.totalQuantity }}
          {{ selectedDeleteSkate.totalQuantity === 1 ? 'Paar' : 'Paare' }}
        </p>
      </div>

      <!-- Auf die Folgen der vollständigen Löschung hinweisen -->
      <p id="delete-dialog-description" class="delete-dialog-warning">
        Dieser Bestand wird vollständig gelöscht.
        Die belegte Lagerkapazität wird wieder freigegeben.
        Die Löschung kann nicht rückgängig gemacht werden.
      </p>

      <button
        type="button"
        class="btn btn-danger btn-full"
        :disabled="
          isSubmitting ||
          !selectedDeleteSkate ||
          selectedDeleteSkate.availableQuantity !== selectedDeleteSkate.totalQuantity
        "
        @click="deleteSkate"
      >
        {{ isSubmitting ? 'Wird gelöscht …' : 'Bestand löschen' }}
      </button>

      <button
        type="button"
        class="btn btn-secondary btn-full"
        :disabled="isSubmitting"
        autofocus
        @click="closeDeleteDialog"
      >
        Abbrechen
      </button>
    </div>

    <!-- Fehlgeschlagene Löschvorgänge innerhalb des Dialogs anzeigen -->
    <p
      v-if="system.error.value"
      class="delete-dialog-error"
      role="alert"
    >
      {{ system.error.value }}
    </p>
  </dialog>
</template>