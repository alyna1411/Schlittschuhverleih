<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import SkateForm from '../features/skates/SkateForm.vue'
import SkateList from '../features/skates/SkateList.vue'
import { useRentalSystem } from '../composables/useRentalSystem'

// Zugriff auf den zentralen Anwendungszustand und die Navigation
const system = useRentalSystem()
const router = useRouter()

// Referenzen auf Formular und Bestandstabelle
const skateForm = ref(null)
const inventory = ref(null)

// Gemeinsamer Zustand für laufende Speichervorgänge
const isSubmitting = ref(false)

// Neue Schlittschuhe erfassen und Formular nach Erfolg zurücksetzen
async function addSkate(data) {
  if (isSubmitting.value) return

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
    <p>Schlittschuhe hinzufügen, Bestandsmengen ändern und Lagerorte wechseln</p>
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
      />
    </div>
  </section>
</template>