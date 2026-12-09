import { computed, inject, ref, watch } from 'vue'
import {
  getAllSkates, createSkate, updateSkateQuantity,
  updateSkateStorage, deleteSkate as apiDeleteSkate,
} from '../services/skateApi'
import {
  getAllRentals, createRental, returnSkate as apiReturnSkate,
} from '../services/rentalApi'
import { getAllStorageLocations } from '../services/storageApi'

// Anzeigedauer automatischer Erfolgsmeldungen in Millisekunden
const SUCCESS_MESSAGE_DURATION_MS = 6000

export const rentalSystemKey = Symbol('rental-system')

// Gemeinsamen Anwendungszustand aus dem bereitgestellten Kontext beziehen
export function useRentalSystem() {
  const system = inject(rentalSystemKey)

  if (!system) {
    throw new Error('RentalSystemProvider fehlt.')
  }

  return system
}

// Fehlermeldung übernehmen oder verständliche Ersatzmeldung verwenden
function getErrorMessage(error, fallback) {
  return typeof error?.message === 'string' && error.message.trim()
    ? error.message
    : fallback
}

// Gemeinsamen Zustand und Aktionen des Schlittschuhverleihs bereitstellen
export function createRentalSystem() {

  // Anwendungsdaten und Benutzerbenachrichtigungen verwalten
  const skates = ref([])
  const rentals = ref([])
  const storageLocations = ref([])
  const error = ref('')
  const success = ref('')

  // Auswahlzustand und Rückgabecode der letzten erfolgreichen Ausleihe
  const lastRentalCode = ref('')
  const lastRentalSkateId = ref(null)
  const selectedSkateId = ref(null)

  // Informationen der erfolgreich abgeschlossenen Rückgabe
  const completedReturn = ref(null)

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
    if (!selectingStorageLocation.value)
    {
      return false
    }

    // Vorhandenes Regalfach und gegebenenfalls zu verschiebenden Bestand ermitteln
    const slot = storageLocations.value.find(item => item.code === location)
    const currentSkate = skates.value.find(
      skate => skate.id === storageSelectionSkateId.value,
    )

    // Lagerortwechsel eines nicht vorhandenen Bestands verhindern
    if (storageSelectionSkateId.value !== null && !currentSkate)
    {
      return false
    }

    // Beim bisherigen Regalfach ist keine zusätzliche Kapazität erforderlich
    const unchangedLocation = currentSkate?.storageLocation === location

    // Nur vorhandene, ausreichend freie Fächer können ausgewählt werden
    if (
      !slot ||
      !Number.isInteger(requiredStorageCapacity.value) ||
      requiredStorageCapacity.value < 1 ||
      (!unchangedLocation &&
        slot.freeCapacity < requiredStorageCapacity.value)
      )
    {
      return false
    }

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

  // Anzahl der aktuell ausgeliehenen Schlittschuhpaare berechnen
  const rentedPairs = computed(() => totalPairs.value - availablePairs.value)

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
    if (!message) {
      return
    }

    const timer = setTimeout(() => {
      success.value = ''
    }, SUCCESS_MESSAGE_DURATION_MS)

    onCleanup(() => clearTimeout(timer))
  })

  // Aktuelle Erfolgs- und Fehlermeldungen zurücksetzen
  function closeToast() {
    error.value = ''
    success.value = ''
  }

  // Schlittschuhbestände, aktive Ausleihen und Lagerorte vom Backend abrufen
  async function loadSkates() {
    skates.value = await getAllSkates()
  }

  async function loadRentals() {
    rentals.value = await getAllRentals()
  }

  async function loadStorage() {
    storageLocations.value = await getAllStorageLocations()
  }

  // Anwendungsdaten unabhängig voneinander laden
  async function loadAll() {
    const results = await Promise.allSettled([
      loadSkates(),
      loadRentals(),
      loadStorage(),
    ])

    const failure = results.find(result => result.status === 'rejected')

    if (failure) {
      error.value = getErrorMessage(
        failure.reason,
        'Daten konnten nicht geladen werden.',
      )
    }
  }

  // API-Aktion ausführen und betroffene Anwendungsdaten aktualisieren
  async function runAction(action, reload, message) {
    closeToast()

    let result

    try {
      result = await action()
    } catch (err) {
      error.value = getErrorMessage(
        err,
        'Die Aktion konnte nicht ausgeführt werden.',
      )

      return { ok: false, result: null }
    }

    // Erfolgreiche API-Aktion nicht durch einen nachfolgenden Ladefehler entwerten
    success.value = typeof message === 'function' ? message(result) : message

    // Alle betroffenen Ladeanfragen unabhängig voneinander abschließen
    const results = await Promise.allSettled(
      reload.map(loader => loader())
    )

    // Fehlgeschlagene Datenaktualisierung getrennt vom Aktionsergebnis melden
    const failure = results.find(result => result.status === 'rejected')

    if (failure) {
      const detail = getErrorMessage(
        failure.reason,
        'Daten konnten nicht geladen werden.',
      )

      error.value = `Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: ${detail}`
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

  // Schlittschuhe ausleihen und Bestands- sowie Ausleihdaten aktualisieren
  async function rentSkate(id) {
    const response = await runAction(
      () => createRental({ skateId: id }),
      [loadSkates, loadRentals],
      result => `Schlittschuhe #${id} erfolgreich ausgeliehen! Rückgabecode: ${result.returnCode}`,
    )

    // Rückgabecode der erfolgreichen Ausleihe unabhängig vom Ladeergebnis erhalten
    if (response.ok) {
      lastRentalCode.value = response.result.returnCode
      lastRentalSkateId.value = response.result.skateId
    }

    return response.ok
  }

  // Schlittschuhe zurückgeben und Bestands- sowie Ausleihdaten aktualisieren
  async function returnRental(returnCode) {
    const normalizedCode = String(returnCode ?? '').trim().toUpperCase()

    const response = await runAction(
      () => apiReturnSkate({ returnCode: normalizedCode }),
      [loadSkates, loadRentals],
      result => `Schlittschuhe #${result.skateId} erfolgreich zurückgegeben!`,
    )

    // Rückgabeinformationen unabhängig vom Ergebnis der Datenaktualisierung erhalten
    if (response.ok) {
      completedReturn.value = response.result
    }

    return response.ok
  }

  // Rückgabebestätigung schließen und zugehörige Informationen zurücksetzen
  function closeCompletedReturn() {
    completedReturn.value = null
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

  // Bestand löschen und Bestands- sowie Lagerdaten aktualisieren
  function deleteSkate(id) {
    return runAction(
      () => apiDeleteSkate(id),
      [loadSkates, loadStorage],
      `Bestand #${id} erfolgreich gelöscht!`,
    )
  }

  // Rückgabecode der letzten erfolgreichen Ausleihe in die Zwischenablage kopieren
  async function copyRentalCode() {
    if (!lastRentalCode.value)
    {
      return
    }

    closeToast()

    try {
      await navigator.clipboard.writeText(lastRentalCode.value)
      success.value = 'Rückgabecode kopiert!'
    } catch {
      error.value = 'Rückgabecode konnte nicht kopiert werden.'
    }
  }

  return {
    skates, rentals, storageLocations, error, success,
    lastRentalCode, lastRentalSkateId, selectedSkateId, completedReturn,
    selectedStorageLocation, selectingStorageLocation, requiredStorageCapacity,
    storageSelectionSkateId,
    beginStorageSelection, chooseStorageLocation, cancelStorageSelection, clearSelectedStorageLocation,
    totalPairs, availablePairs, rentedPairs, shelfCapacity,
    closeToast, loadAll, addSkate, rentSkate, returnRental, closeCompletedReturn,
    updateQuantity, updateStorageLocation, deleteSkate, copyRentalCode,
  }
}