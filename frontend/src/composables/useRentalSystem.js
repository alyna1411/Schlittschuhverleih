import { computed, inject, ref, watch } from 'vue'
import {
  getAllSkates, createSkate, updateSkateQuantity,
  updateSkateStorage,
} from '../services/skateApi'
import { getAllStorageLocations } from '../services/storageApi'

export const rentalSystemKey = Symbol('rental-system')

export function useRentalSystem() {
  const system = inject(rentalSystemKey)
  if (!system) throw new Error('RentalSystemProvider fehlt.')
  return system
}

export function createRentalSystem() {
  const skates = ref([])
  const storageLocations = ref([])
  const error = ref('')
  const success = ref('')

  // Auswahlzustand über den Wechsel zwischen Bestand und Regalübersicht erhalten
  const selectedStorageLocation = ref('')
  const selectingStorageLocation = ref(false)
  const requiredStorageCapacity = ref(1)
  const storageSelectionSkateId = ref(null)

  // Regalfachauswahl für Neuanlage oder Lagerortwechsel starten
  function beginStorageSelection(quantity, skateId = null) {
    requiredStorageCapacity.value = Number(quantity)
    storageSelectionSkateId.value = skateId
    selectingStorageLocation.value = true
  }

  // Zielregalfach unter Berücksichtigung des Auswahlmodus prüfen
  function chooseStorageLocation(location) {
    if (!selectingStorageLocation.value) return false

    // Vorhandenes Regalfach und gegebenenfalls zu verschiebenden Bestand ermitteln
    const slot = storageLocations.value.find(item => item.code === location)
    const currentSkate = skates.value.find(
      skate => skate.id === storageSelectionSkateId.value,
    )

    // Lagerortwechsel eines nicht vorhandenen Bestands verhindern
    if (storageSelectionSkateId.value !== null && !currentSkate) return false

    // Beim bisherigen Regalfach ist keine zusätzliche Kapazität erforderlich
    const unchangedLocation = currentSkate?.storageLocation === location

    // Nur vorhandene, ausreichend freie Fächer können ausgewählt werden.
    if (!slot || !Number.isInteger(requiredStorageCapacity.value) ||
        requiredStorageCapacity.value < 1 ||
        (!unchangedLocation &&
         slot.freeCapacity < requiredStorageCapacity.value)) return false

    // Beim Verschieben die Regalfachauswahl des Neuanlageformulars erhalten
    if (storageSelectionSkateId.value === null) {
      selectedStorageLocation.value = location
    }

    selectingStorageLocation.value = false
    return true
  }

  // Regalfachauswahl abbrechen und Verschiebezuordnung zurücksetzen
  function cancelStorageSelection() {
    selectingStorageLocation.value = false
    storageSelectionSkateId.value = null
  }

  // Ausgewähltes Regalfach zurücksetzen
  function clearSelectedStorageLocation() {
    selectedStorageLocation.value = ''
    cancelStorageSelection()
  }

  // Gesamtbestand und verfügbare Schlittschuhpaare berechnen
  const totalPairs = computed(() => skates.value.reduce((sum, s) => sum + s.totalQuantity, 0))
  const availablePairs = computed(() => skates.value.reduce((sum, s) => sum + s.availableQuantity, 0))

  // Belegung und maximale Kapazität je Regal berechnen
  const shelfCapacity = computed(() => ['A', 'B', 'C'].map(shelf => {
    const locations = storageLocations.value.filter(l => l.code.startsWith(shelf))
    return {
      shelf,
      occupied: locations.reduce((sum, l) => sum + l.occupiedPairs, 0),
      maximum: locations.reduce((sum, l) => sum + l.maxCapacity, 0),
    }
  }))

  // Erfolgsmeldungen nach sechs Sekunden automatisch ausblenden
  watch(success, (message, _old, onCleanup) => {
    if (!message) return
    const timer = setTimeout(() => { success.value = '' }, 6000)
    onCleanup(() => clearTimeout(timer))
  })

  function closeToast() {
    error.value = ''
    success.value = ''
  }

  // Schlittschuhbestände und Lagerorte vom Backend abrufen
  async function loadSkates() {
    skates.value = await getAllSkates()
  }

  async function loadStorage() {
    storageLocations.value = await getAllStorageLocations()
  }

  // Anwendungsdaten unabhängig voneinander laden
  async function loadAll() {
    const results = await Promise.allSettled([loadSkates(), loadStorage()])
    const failure = results.find(result => result.status === 'rejected')

    if (failure) {
      error.value = failure.reason?.message ?? 'Daten konnten nicht geladen werden.'
    }
  }

  // API-Aktion ausführen und betroffene Anwendungsdaten aktualisieren
  async function runAction(action, reload, message) {
    closeToast()

    let result

    try {
      result = await action()
    } catch (err) {
      error.value = err.message
      return { ok: false, result: null }
    }

    // Erfolgreiche API-Aktion nicht durch einen nachfolgenden Ladefehler entwerten
    success.value = message

    try {
      await Promise.all(reload.map(loader => loader()))
    } catch (err) {
      error.value = `Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: ${err.message}`
    }

    return { ok: true, result }
  }

  // Neue Schlittschuhe erfassen und Bestands- sowie Lagerdaten aktualisieren
  function addSkate(data) {
    return runAction(
      () => createSkate(data),
      [loadSkates, loadStorage],
      'Schlittschuhe erfolgreich hinzugefügt!',
    )
  }

  // Bestand erhöhen oder reduzieren und betroffene Anwendungsdaten aktualisieren
  function updateQuantity(id, change) {
    return runAction(
      () => updateSkateQuantity(id, {
        amount: Math.abs(change),
        action: change > 0 ? 'increase' : 'decrease',
      }),
      [loadSkates, loadStorage],
      `Bestand #${id} erfolgreich angepasst!`,
    )
  }

  // Lagerort wechseln und Bestands- sowie Lagerdaten aktualisieren
  function updateStorageLocation(id, storageLocation) {
    return runAction(
      () => updateSkateStorage(id, { storageLocation }),
      [loadSkates, loadStorage],
      `Regalfach von Bestand #${id} erfolgreich aktualisiert!`,
    )
  }

  return {
    skates, storageLocations, error, success,
    selectedStorageLocation, selectingStorageLocation, requiredStorageCapacity,
    storageSelectionSkateId,
    beginStorageSelection, chooseStorageLocation, cancelStorageSelection, clearSelectedStorageLocation,
    totalPairs, availablePairs, shelfCapacity,
    closeToast, loadAll, addSkate, updateQuantity, updateStorageLocation,
  }
}