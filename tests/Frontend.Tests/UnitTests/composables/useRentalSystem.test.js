import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { createRentalSystem } from '../../../../frontend/src/composables/useRentalSystem.js'
import { getAllStorageLocations } from '../../../../frontend/src/services/storageApi.js'
import {
  getAllSkates,
  createSkate,
  updateSkateQuantity,
  updateSkateStorage,
  deleteSkate,
} from '../../../../frontend/src/services/skateApi.js'
import {
  getAllRentals,
  createRental,
  returnSkate,
} from '../../../../frontend/src/services/rentalApi.js'

// API-Aufrufe durch Mock-Funktionen ersetzen
vi.mock('../../../../frontend/src/services/storageApi.js', () => ({
  getAllStorageLocations: vi.fn(),
}))

vi.mock('../../../../frontend/src/services/skateApi.js', () => ({
  getAllSkates: vi.fn(),
  createSkate: vi.fn(),
  updateSkateQuantity: vi.fn(),
  updateSkateStorage: vi.fn(),
  deleteSkate: vi.fn(),
}))

vi.mock('../../../../frontend/src/services/rentalApi.js', () => ({
  getAllRentals: vi.fn(),
  createRental: vi.fn(),
  returnSkate: vi.fn(),
}))

let system
let scope

// Isolierten Anwendungszustand vor jedem Test initialisieren
beforeEach(() => {
  getAllStorageLocations.mockResolvedValue([])
  getAllSkates.mockResolvedValue([])
  getAllRentals.mockResolvedValue([])
  deleteSkate.mockResolvedValue(null)

  scope = effectScope()
  system = scope.run(() => createRentalSystem())
})

// Reaktive Seiteneffekte, Timer und Mock-Funktionen zurücksetzen
afterEach(() => {
  scope?.stop()
  scope = undefined
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

// Testdaten für die Regale A, B und C
const locations = [
  { id: 1, code: 'A1.1', maxCapacity: 10, occupiedPairs: 3, freeCapacity: 7 },
  { id: 2, code: 'A1.2', maxCapacity: 10, occupiedPairs: 5, freeCapacity: 5 },
  { id: 3, code: 'B1.1', maxCapacity: 10, occupiedPairs: 2, freeCapacity: 8 },
  { id: 4, code: 'C1.1', maxCapacity: 10, occupiedPairs: 0, freeCapacity: 10 },
]

// Testdaten für vorhandene Schlittschuhbestände
const skates = [
  {
    id: 1,
    type: 'Eiskunstlauf',
    category: 'Damen',
    color: 'Weiß',
    size: 38,
    totalQuantity: 3,
    availableQuantity: 3,
    storageLocation: 'A1.1',
  },
  {
    id: 2,
    type: 'Eishockey',
    category: 'Herren',
    color: 'Rot',
    size: 42,
    totalQuantity: 5,
    availableQuantity: 5,
    storageLocation: 'A1.2',
  },
  {
    id: 3,
    type: 'Freizeit',
    category: 'Unisex',
    color: 'Blau',
    size: 40,
    totalQuantity: 2,
    availableQuantity: 2,
    storageLocation: 'B1.1',
  },
]

// Formulardaten für einen neuen Schlittschuhbestand
const newSkateData = {
  type: 'Eishockey',
  category: 'Herren',
  color: 'Rot',
  size: 44,
  quantity: 3,
  storageLocation: 'C1.1',
}

// Erwartete API-Antwort nach erfolgreicher Bestandserfassung
const createdSkate = {
  id: 4,
  type: 'Eishockey',
  category: 'Herren',
  color: 'Rot',
  size: 44,
  totalQuantity: 3,
  availableQuantity: 3,
  storageLocation: 'C1.1',
}

// Erwartete API-Antwort nach erfolgreicher Schlittschuhausleihe
const createdRental = {
  id: 1,
  skateId: 1,
  type: 'Eiskunstlauf',
  category: 'Damen',
  color: 'Weiß',
  size: 38,
  rentedAt: '2026-12-03T14:30:00Z',
  returnCode: 'ABCD-EFGH',
}

// Aktualisierte Bestandsdaten nach der Ausleihe eines Schlittschuhpaars
const skatesAfterRental = skates.map(skate =>
  skate.id === createdRental.skateId
    ? {
        ...skate,
        availableQuantity: skate.availableQuantity - 1,
      }
    : skate
)

// Erwartete API-Antwort nach erfolgreicher Schlittschuhrückgabe
const completedReturn = {
  skateId: 1,
  type: 'Eiskunstlauf',
  category: 'Damen',
  color: 'Weiß',
  size: 38,
  storageLocation: 'A1.1',
}

describe('useRentalSystem', () => {
  // Anwendungszustand ohne vorhandene Daten initialisieren
  it('initialisiert einen leeren Anwendungszustand', () => {
    expect(system.skates.value).toEqual([])
    expect(system.rentals.value).toEqual([])
    expect(system.storageLocations.value).toEqual([])
    expect(system.error.value).toBe('')
    expect(system.success.value).toBe('')
    expect(system.lastRentalCode.value).toBe('')
    expect(system.lastRentalSkateId.value).toBeNull()
    expect(system.selectedSkateId.value).toBeNull()
    expect(system.completedReturn.value).toBeNull()
    expect(system.selectedStorageLocation.value).toBe('')
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.requiredStorageCapacity.value).toBe(1)
    expect(system.totalPairs.value).toBe(0)
    expect(system.availablePairs.value).toBe(0)
    expect(system.rentedPairs.value).toBe(0)
    expect(system.storageSelectionSkateId.value).toBeNull()
  })

  // Lagerorte abrufen und im reaktiven Zustand speichern
  it('lädt die Lagerorte erfolgreich', async () => {
    getAllStorageLocations.mockResolvedValue(locations)

    await system.loadAll()

    expect(getAllStorageLocations).toHaveBeenCalledOnce()
    expect(system.storageLocations.value).toEqual(locations)
    expect(system.error.value).toBe('')
  })

  // Schlittschuhbestände abrufen und im reaktiven Zustand speichern
  it('lädt die Schlittschuhbestände erfolgreich', async () => {
    getAllSkates.mockResolvedValue(skates)

    await system.loadAll()

    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(system.skates.value).toEqual(skates)
    expect(system.error.value).toBe('')
  })

  // Aktive Ausleihen abrufen und im reaktiven Zustand speichern
  it('lädt die aktiven Ausleihen erfolgreich', async () => {
    getAllSkates.mockResolvedValue(skatesAfterRental)
    getAllRentals.mockResolvedValue([createdRental])
    getAllStorageLocations.mockResolvedValue(locations)

    await system.loadAll()

    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllRentals).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).toHaveBeenCalledOnce()

    expect(system.skates.value).toEqual(skatesAfterRental)
    expect(system.rentals.value).toEqual([createdRental])
    expect(system.storageLocations.value).toEqual(locations)
    expect(system.error.value).toBe('')

    // Das Laden aktiver Ausleihen darf keinen Erfolgsdialog vorbereiten
    expect(system.lastRentalCode.value).toBe('')
    expect(system.lastRentalSkateId.value).toBeNull()
  })

  // Bestands- und Lagerdaten trotz fehlgeschlagenem Ausleihabruf übernehmen
  it('behandelt Fehler beim Laden aktiver Ausleihen', async () => {
    getAllSkates.mockResolvedValue(skatesAfterRental)
    getAllStorageLocations.mockResolvedValue(locations)

    getAllRentals.mockRejectedValue(
      new Error('Ausleihen konnten nicht geladen werden.')
    )

    await system.loadAll()

    expect(system.error.value)
      .toBe('Ausleihen konnten nicht geladen werden.')

    expect(system.rentals.value).toEqual([])
    expect(system.skates.value).toEqual(skatesAfterRental)
    expect(system.storageLocations.value).toEqual(locations)

    // Bestandskennzahlen bleiben unabhängig vom Ausleihabruf verfügbar
    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(9)
    expect(system.rentedPairs.value).toBe(1)
  })

  // Zusammengefasste Kapazitäten je Regal berechnen
  it('berechnet die Kapazitäten der Regale korrekt', async () => {
    getAllStorageLocations.mockResolvedValue(locations)

    await system.loadAll()

    expect(system.shelfCapacity.value).toEqual([
      { shelf: 'A', occupied: 8, maximum: 20 },
      { shelf: 'B', occupied: 2, maximum: 10 },
      { shelf: 'C', occupied: 0, maximum: 10 },
    ])
  })

  // Gesamtbestand, verfügbare und ausgeliehene Schlittschuhpaare berechnen
  it('berechnet die Bestandskennzahlen korrekt', async () => {
    getAllSkates.mockResolvedValue(skatesAfterRental)
    getAllRentals.mockResolvedValue([createdRental])

    await system.loadAll()

    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(9)
    expect(system.rentedPairs.value).toBe(1)
  })

  // Fehler beim Laden der Lagerorte im Zustand speichern
  it('behandelt Fehler beim Laden der Lagerorte', async () => {
    getAllStorageLocations.mockRejectedValue(
      new Error('Lagerorte konnten nicht geladen werden.')
    )

    getAllSkates.mockResolvedValue(skates)

    await system.loadAll()

    expect(system.error.value)
      .toBe('Lagerorte konnten nicht geladen werden.')

    expect(system.storageLocations.value).toEqual([])
    expect(system.skates.value).toEqual(skates)
  })

  // Lagerorte trotz eines Fehlers beim Laden der Schlittschuhe übernehmen
  it('behandelt Fehler beim Laden der Schlittschuhbestände', async () => {
    getAllSkates.mockRejectedValue(
      new Error('Schlittschuhbestände konnten nicht geladen werden.')
    )

    getAllStorageLocations.mockResolvedValue(locations)

    await system.loadAll()

    expect(system.error.value)
      .toBe('Schlittschuhbestände konnten nicht geladen werden.')

    expect(system.skates.value).toEqual([])
    expect(system.storageLocations.value).toEqual(locations)
  })

  // Auswahlmodus mit benötigter Lagerkapazität aktivieren
  it('startet die Regalfachauswahl', () => {
    system.beginStorageSelection('7')

    expect(system.selectingStorageLocation.value).toBe(true)
    expect(system.requiredStorageCapacity.value).toBe(7)
  })

  // Geeignetes Regalfach übernehmen und Auswahlmodus beenden
  it('wählt ein Regalfach mit ausreichender Kapazität aus', async () => {
    getAllStorageLocations.mockResolvedValue(locations)

    await system.loadAll()

    system.beginStorageSelection(7)

    const result = system.chooseStorageLocation('A1.1')

    expect(result).toBe(true)
    expect(system.selectedStorageLocation.value).toBe('A1.1')
    expect(system.selectingStorageLocation.value).toBe(false)
  })

  // Ungeeignete Regalfächer und ungültige Kapazitäten ablehnen
  it.each([
    ['A1.2', 7],
    ['D1.1', 1],
    ['A1.1', 0],
    ['A1.1', 1.5],
  ])('lehnt Regalfach %s bei Kapazitätsanforderung %s ab',
    async (code, quantity) => {
      getAllStorageLocations.mockResolvedValue(locations)

      await system.loadAll()

      system.beginStorageSelection(quantity)

      const result = system.chooseStorageLocation(code)

      expect(result).toBe(false)
      expect(system.selectedStorageLocation.value).toBe('')
      expect(system.selectingStorageLocation.value).toBe(true)
    }
  )

  // Regalfachauswahl außerhalb des Auswahlmodus verhindern
  it('verhindert die Regalfachauswahl ohne aktiven Auswahlmodus', async () => {
    getAllStorageLocations.mockResolvedValue(locations)

    await system.loadAll()

    expect(system.chooseStorageLocation('A1.1')).toBe(false)
    expect(system.selectedStorageLocation.value).toBe('')
  })

  // Auswahlmodus abbrechen, ohne ein zuvor gewähltes Regalfach zu löschen
  it('bricht die Regalfachauswahl ab', () => {
    system.selectedStorageLocation.value = 'A1.1'
    system.beginStorageSelection(4)

    system.cancelStorageSelection()

    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.selectedStorageLocation.value).toBe('A1.1')
  })

  // Ausgewähltes Regalfach und Auswahlmodus zurücksetzen
  it('setzt das ausgewählte Regalfach zurück', () => {
    system.selectedStorageLocation.value = 'A1.1'
    system.beginStorageSelection(4)

    system.clearSelectedStorageLocation()

    expect(system.selectedStorageLocation.value).toBe('')
    expect(system.selectingStorageLocation.value).toBe(false)
  })

  // Bestand erfassen und betroffene Anwendungsdaten aktualisieren
  it('fügt einen Schlittschuhbestand erfolgreich hinzu', async () => {
    const updatedLocations = locations.map(location =>
      location.code === 'C1.1'
        ? { ...location, occupiedPairs: 3, freeCapacity: 7 }
        : location
    )

    createSkate.mockResolvedValue(createdSkate)
    getAllSkates.mockResolvedValue([...skates, createdSkate])
    getAllStorageLocations.mockResolvedValue(updatedLocations)

    const result = await system.addSkate(newSkateData)

    expect(createSkate).toHaveBeenCalledOnce()
    expect(createSkate).toHaveBeenCalledWith(newSkateData)

    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).toHaveBeenCalledOnce()

    expect(result).toEqual({
      ok: true,
      result: createdSkate,
    })

    expect(system.skates.value).toEqual([...skates, createdSkate])
    expect(system.storageLocations.value).toEqual(updatedLocations)
    expect(system.totalPairs.value).toBe(13)
    expect(system.availablePairs.value).toBe(13)
    expect(system.success.value)
      .toBe('Schlittschuhe erfolgreich hinzugefügt!')

    expect(system.error.value).toBe('')
  })

  // Fehlgeschlagene Bestandserfassung ohne erneutes Laden behandeln
  it('behandelt Fehler beim Hinzufügen eines Schlittschuhbestands', async () => {
    createSkate.mockRejectedValue(
      new Error('Schlittschuhe existieren bereits im Regalfach.')
    )

    const result = await system.addSkate(newSkateData)

    expect(result).toEqual({
      ok: false,
      result: null,
    })

    expect(system.error.value)
      .toBe('Schlittschuhe existieren bereits im Regalfach.')

    expect(system.success.value).toBe('')
    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllStorageLocations).not.toHaveBeenCalled()
  })

  // Erfolgreiche Speicherung trotz nachfolgendem Ladefehler bestätigen
  it('unterscheidet erfolgreiche Speicherung und fehlgeschlagene Datenaktualisierung', async () => {
    createSkate.mockResolvedValue(createdSkate)
    getAllSkates.mockResolvedValue([...skates, createdSkate])

    getAllStorageLocations.mockRejectedValue(
      new Error('Lagerorte konnten nicht geladen werden.')
    )

    const result = await system.addSkate(newSkateData)

    expect(result).toEqual({
      ok: true,
      result: createdSkate,
    })

    expect(system.success.value)
      .toBe('Schlittschuhe erfolgreich hinzugefügt!')

    expect(system.error.value).toBe(
      'Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: Lagerorte konnten nicht geladen werden.'
    )
  })

  // Ausleihe durchführen und betroffene Anwendungsdaten aktualisieren
  it('leiht Schlittschuhe erfolgreich aus', async () => {
    system.skates.value = skates
    system.storageLocations.value = locations
    system.selectedSkateId.value = 1
    system.selectedStorageLocation.value = 'C1.1'

    createRental.mockResolvedValue(createdRental)
    getAllSkates.mockResolvedValue(skatesAfterRental)
    getAllRentals.mockResolvedValue([createdRental])

    const result = await system.rentSkate(1)

    // Korrekten API-Aufruf überprüfen
    expect(createRental).toHaveBeenCalledOnce()
    expect(createRental).toHaveBeenCalledWith({
      skateId: 1,
    })

    // Ausschließlich betroffene Anwendungsdaten erneut laden
    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllRentals).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    expect(result).toBe(true)

    // Aktualisierte Bestands- und Ausleihdaten überprüfen
    expect(system.skates.value).toEqual(skatesAfterRental)
    expect(system.rentals.value).toEqual([createdRental])
    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(9)
    expect(system.rentedPairs.value).toBe(1)

    // Reservierte Lagerkapazität unverändert erhalten
    expect(system.storageLocations.value).toEqual(locations)
    expect(system.shelfCapacity.value).toEqual([
      { shelf: 'A', occupied: 8, maximum: 20 },
      { shelf: 'B', occupied: 2, maximum: 10 },
      { shelf: 'C', occupied: 0, maximum: 10 },
    ])

    // Rückgabecode und Auswahlzustand überprüfen
    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')
    expect(system.lastRentalSkateId.value).toBe(1)
    expect(system.selectedSkateId.value).toBe(1)
    expect(system.selectedStorageLocation.value).toBe('C1.1')

    expect(system.success.value).toBe(
      'Schlittschuhe #1 erfolgreich ausgeliehen! Rückgabecode: ABCD-EFGH'
    )

    expect(system.error.value).toBe('')
  })

  // Rückgabecode nach weiteren erfolgreichen Ausleihen aktualisieren
  it('übernimmt den Rückgabecode der letzten erfolgreichen Ausleihe', async () => {
    const secondRental = {
      ...createdRental,
      id: 2,
      rentedAt: '2026-12-03T14:35:00Z',
      returnCode: 'JKLM-NPQR',
    }

    const skatesAfterSecondRental = skatesAfterRental.map(skate =>
      skate.id === 1
        ? {
            ...skate,
            availableQuantity: skate.availableQuantity - 1,
          }
        : skate
    )

    system.skates.value = skates
    system.storageLocations.value = locations

    createRental
      .mockResolvedValueOnce(createdRental)
      .mockResolvedValueOnce(secondRental)

    getAllSkates
      .mockResolvedValueOnce(skatesAfterRental)
      .mockResolvedValueOnce(skatesAfterSecondRental)

    getAllRentals
      .mockResolvedValueOnce([createdRental])
      .mockResolvedValueOnce([secondRental, createdRental])

    // Erste Ausleihe durchführen
    expect(await system.rentSkate(1)).toBe(true)
    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')

    // Zweite Ausleihe desselben Bestands durchführen
    expect(await system.rentSkate(1)).toBe(true)

    expect(createRental).toHaveBeenCalledTimes(2)
    expect(getAllSkates).toHaveBeenCalledTimes(2)
    expect(getAllRentals).toHaveBeenCalledTimes(2)
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    expect(system.lastRentalCode.value).toBe('JKLM-NPQR')
    expect(system.lastRentalSkateId.value).toBe(1)
    expect(system.rentals.value).toEqual([secondRental, createdRental])

    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(8)
    expect(system.rentedPairs.value).toBe(2)
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.success.value).toBe(
      'Schlittschuhe #1 erfolgreich ausgeliehen! Rückgabecode: JKLM-NPQR'
    )

    expect(system.error.value).toBe('')
  })

  // Abgelehnte Ausleihen ohne Veränderung der Anwendungsdaten behandeln
  it.each([
    [1, 'Schlittschuhe aktuell nicht verfügbar.'],
    [99999, 'Schlittschuhe existieren nicht.'],
  ])('behandelt Fehler bei einer Ausleihe von Bestand #%s: %s', async (
    id,
    message,
  ) => {
    system.skates.value = skatesAfterRental
    system.rentals.value = [createdRental]
    system.storageLocations.value = locations
    system.success.value = 'Vorherige Erfolgsmeldung'

    createRental.mockRejectedValue(new Error(message))

    const result = await system.rentSkate(id)

    expect(createRental).toHaveBeenCalledOnce()
    expect(createRental).toHaveBeenCalledWith({
      skateId: id,
    })

    expect(result).toBe(false)
    expect(system.error.value).toBe(message)
    expect(system.success.value).toBe('')

    // Nach fehlgeschlagener Ausleihe keinen Rückgabecode übernehmen
    expect(system.lastRentalCode.value).toBe('')
    expect(system.lastRentalSkateId.value).toBeNull()

    // Keine erneuten Datenabrufe nach abgelehnter Ausleihe
    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllRentals).not.toHaveBeenCalled()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    // Bisherige Daten und Kennzahlen unverändert erhalten
    expect(system.skates.value).toEqual(skatesAfterRental)
    expect(system.rentals.value).toEqual([createdRental])
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(9)
    expect(system.rentedPairs.value).toBe(1)
  })

  // Erfolgreiche Ausleihe trotz nachfolgendem Ladefehler bestätigen
  it.each([
    ['Bestandsdaten', 'Schlittschuhbestände konnten nicht geladen werden.'],
    ['Ausleihdaten', 'Ausleihen konnten nicht geladen werden.'],
  ])('erhält den Rückgabecode bei fehlgeschlagener Aktualisierung der %s', async (
    failedData,
    message,
  ) => {
    system.skates.value = skates
    system.storageLocations.value = locations

    createRental.mockResolvedValue(createdRental)
    getAllSkates.mockResolvedValue(skatesAfterRental)
    getAllRentals.mockResolvedValue([createdRental])

    // Fehler beim erneuten Laden einer der betroffenen Datenquellen simulieren
    if (failedData === 'Bestandsdaten') {
      getAllSkates.mockRejectedValue(new Error(message))
    } else {
      getAllRentals.mockRejectedValue(new Error(message))
    }

    const result = await system.rentSkate(1)

    // Erfolgreiche Ausleihe unabhängig vom Ladefehler bestätigen
    expect(result).toBe(true)

    expect(createRental).toHaveBeenCalledOnce()
    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllRentals).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')
    expect(system.lastRentalSkateId.value).toBe(1)

    expect(system.success.value).toBe(
      'Schlittschuhe #1 erfolgreich ausgeliehen! Rückgabecode: ABCD-EFGH'
    )

    expect(system.error.value).toBe(
      `Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: ${message}`
    )

    // Erfolgreich geladene Daten übernehmen und bisherige Daten bei Ladefehler erhalten
    if (failedData === 'Bestandsdaten') {
      expect(system.skates.value).toEqual(skates)
      expect(system.rentals.value).toEqual([createdRental])
      expect(system.availablePairs.value).toBe(10)
      expect(system.rentedPairs.value).toBe(0)
    } else {
      expect(system.skates.value).toEqual(skatesAfterRental)
      expect(system.rentals.value).toEqual([])
      expect(system.availablePairs.value).toBe(9)
      expect(system.rentedPairs.value).toBe(1)
    }

    expect(system.totalPairs.value).toBe(10)
    expect(system.storageLocations.value).toEqual(locations)
  })

  // Rückgabe durchführen und betroffene Anwendungsdaten aktualisieren
  it('gibt Schlittschuhe erfolgreich zurück', async () => {
    system.skates.value = skatesAfterRental
    system.rentals.value = [createdRental]
    system.storageLocations.value = locations

    returnSkate.mockResolvedValue(completedReturn)
    getAllSkates.mockResolvedValue(skates)
    getAllRentals.mockResolvedValue([])

    const result = await system.returnRental(' abcd-efgh ')

    // Normalisierten Rückgabecode an die API übermitteln
    expect(returnSkate).toHaveBeenCalledOnce()
    expect(returnSkate).toHaveBeenCalledWith({
      returnCode: 'ABCD-EFGH',
    })

    expect(result).toBe(true)

    // Ausschließlich betroffene Anwendungsdaten aktualisieren
    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllRentals).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    expect(system.skates.value).toEqual(skates)
    expect(system.rentals.value).toEqual([])
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(10)
    expect(system.rentedPairs.value).toBe(0)

    // Rückgabeinformationen direkt aus der API-Antwort übernehmen
    expect(system.completedReturn.value).toEqual(completedReturn)
    expect(system.success.value)
      .toBe('Schlittschuhe #1 erfolgreich zurückgegeben!')
    expect(system.error.value).toBe('')

    // Rückgabebestätigung manuell schließen
    system.closeCompletedReturn()

    expect(system.completedReturn.value).toBeNull()
  })

  // Fehlgeschlagene Rückgabe ohne Datenänderungen behandeln
  it('behandelt Fehler bei einer Rückgabe', async () => {
    system.skates.value = skatesAfterRental
    system.rentals.value = [createdRental]
    system.storageLocations.value = locations

    const message =
      'Kein aktiver Ausleihvorgang mit diesem Rückgabecode gefunden.'

    returnSkate.mockRejectedValue(new Error(message))

    const result = await system.returnRental('AAAA-AAAA')

    expect(result).toBe(false)
    expect(system.error.value).toBe(message)
    expect(system.success.value).toBe('')
    expect(system.completedReturn.value).toBeNull()

    // Keine Datenaktualisierung nach abgelehnter Rückgabe
    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllRentals).not.toHaveBeenCalled()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    expect(system.skates.value).toEqual(skatesAfterRental)
    expect(system.rentals.value).toEqual([createdRental])
    expect(system.storageLocations.value).toEqual(locations)
    expect(system.availablePairs.value).toBe(9)
    expect(system.rentedPairs.value).toBe(1)
  })

  // Erfolgreiche Rückgabe trotz nachfolgendem Ladefehler bestätigen
  it('erhält die Rückgabeinformationen bei fehlgeschlagener Datenaktualisierung', async () => {
    system.skates.value = skatesAfterRental
    system.rentals.value = [createdRental]
    system.storageLocations.value = locations

    returnSkate.mockResolvedValue(completedReturn)
    getAllRentals.mockResolvedValue([])

    getAllSkates.mockRejectedValue(
      new Error('Schlittschuhbestände konnten nicht geladen werden.')
    )

    const result = await system.returnRental('ABCD-EFGH')

    // Erfolgreiche Rückgabe nicht durch Ladefehler entwerten
    expect(result).toBe(true)
    expect(system.completedReturn.value).toEqual(completedReturn)

    expect(system.success.value)
      .toBe('Schlittschuhe #1 erfolgreich zurückgegeben!')

    expect(system.error.value).toBe(
      'Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: Schlittschuhbestände konnten nicht geladen werden.'
    )

    expect(returnSkate).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    // Bisherige Bestandsdaten bei fehlgeschlagenem Abruf erhalten
    expect(system.skates.value).toEqual(skatesAfterRental)
    expect(system.rentals.value).toEqual([])
    expect(system.storageLocations.value).toEqual(locations)
  })

  // Bestand erhöhen oder reduzieren und betroffene Anwendungsdaten aktualisieren
  it.each([
    [2, 'increase'],
    [-2, 'decrease'],
  ])('ändert einen Schlittschuhbestand erfolgreich um %s Paare', async (
    change,
    action,
  ) => {
    // Aktualisierte Bestandsdaten vorbereiten
    const updatedSkate = {
      ...skates[0],
      totalQuantity: skates[0].totalQuantity + change,
      availableQuantity: skates[0].availableQuantity + change,
    }

    const updatedSkates = skates.map(skate =>
      skate.id === updatedSkate.id ? updatedSkate : skate
    )

    // Aktualisierte Regalfachkapazität vorbereiten
    const updatedLocations = locations.map(location =>
      location.code === updatedSkate.storageLocation
        ? {
            ...location,
            occupiedPairs: location.occupiedPairs + change,
            freeCapacity: location.freeCapacity - change,
          }
        : location
    )

    system.skates.value = skates
    system.storageLocations.value = locations

    updateSkateQuantity.mockResolvedValue(updatedSkate)
    getAllSkates.mockResolvedValue(updatedSkates)
    getAllStorageLocations.mockResolvedValue(updatedLocations)

    const result = await system.updateQuantity(1, change)

    // Korrekte Übersetzung der Mengenänderung in API-Daten überprüfen
    expect(updateSkateQuantity).toHaveBeenCalledOnce()
    expect(updateSkateQuantity).toHaveBeenCalledWith(1, {
      amount: Math.abs(change),
      action,
    })

    // Erneutes Laden der Bestands- und Lagerdaten überprüfen
    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).toHaveBeenCalledOnce()

    expect(result).toEqual({
      ok: true,
      result: updatedSkate,
    })

    expect(system.skates.value).toEqual(updatedSkates)
    expect(system.storageLocations.value).toEqual(updatedLocations)

    // Aktualisierte Kennzahlen und Regalkapazitäten überprüfen
    expect(system.totalPairs.value).toBe(10 + change)
    expect(system.availablePairs.value).toBe(10 + change)

    expect(system.shelfCapacity.value).toEqual([
      { shelf: 'A', occupied: 8 + change, maximum: 20 },
      { shelf: 'B', occupied: 2, maximum: 10 },
      { shelf: 'C', occupied: 0, maximum: 10 },
    ])

    expect(system.success.value)
      .toBe('Bestand #1 erfolgreich angepasst!')

    expect(system.error.value).toBe('')
  })

  // Fehlgeschlagene Bestandsänderung ohne erneutes Laden behandeln
  it('behandelt Fehler bei einer Bestandsänderung', async () => {
    system.skates.value = skates
    system.storageLocations.value = locations

    updateSkateQuantity.mockRejectedValue(
      new Error('Das Regalfach hat nicht genügend freie Slots.')
    )

    const result = await system.updateQuantity(1, 8)

    expect(result).toEqual({
      ok: false,
      result: null,
    })

    expect(system.error.value)
      .toBe('Das Regalfach hat nicht genügend freie Slots.')

    expect(system.success.value).toBe('')

    // Keine Datenaktualisierung nach abgelehnter Bestandsänderung
    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    // Bisherige Bestands- und Lagerdaten unverändert erhalten
    expect(system.skates.value).toEqual(skates)
    expect(system.storageLocations.value).toEqual(locations)
    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(10)
  })

  // Erfolgreiche Bestandsänderung trotz nachfolgendem Ladefehler bestätigen
  it('unterscheidet erfolgreiche Bestandsänderung und fehlgeschlagene Datenaktualisierung', async () => {
    const updatedSkate = {
      ...skates[0],
      totalQuantity: 4,
      availableQuantity: 4,
    }

    const updatedSkates = skates.map(skate =>
      skate.id === updatedSkate.id ? updatedSkate : skate
    )

    system.skates.value = skates
    system.storageLocations.value = locations

    updateSkateQuantity.mockResolvedValue(updatedSkate)
    getAllSkates.mockResolvedValue(updatedSkates)

    getAllStorageLocations.mockRejectedValue(
      new Error('Lagerorte konnten nicht geladen werden.')
    )

    const result = await system.updateQuantity(1, 1)

    // Erfolgreiche Speicherung unabhängig vom Ladefehler bestätigen
    expect(result).toEqual({
      ok: true,
      result: updatedSkate,
    })

    expect(system.success.value)
      .toBe('Bestand #1 erfolgreich angepasst!')

    expect(system.error.value).toBe(
      'Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: Lagerorte konnten nicht geladen werden.'
    )

    // Erfolgreich geladene Bestandsdaten übernehmen
    expect(system.skates.value).toEqual(updatedSkates)
    expect(system.totalPairs.value).toBe(11)
    expect(system.availablePairs.value).toBe(11)

    // Bisherige Lagerdaten bei fehlgeschlagenem Abruf erhalten
    expect(system.storageLocations.value).toEqual(locations)
  })

  // Lagerortwechsel starten, ohne die Regalfachauswahl der Neuanlage zu verändern
  it('startet die Regalfachauswahl für einen vorhandenen Bestand', () => {
    system.skates.value = skates
    system.storageLocations.value = locations
    system.selectedStorageLocation.value = 'C1.1'

    system.beginStorageSelection(3, 1)

    expect(system.selectingStorageLocation.value).toBe(true)
    expect(system.requiredStorageCapacity.value).toBe(3)
    expect(system.storageSelectionSkateId.value).toBe(1)

    expect(system.chooseStorageLocation('B1.1')).toBe(true)
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.storageSelectionSkateId.value).toBe(1)

    // Regalfach des Neuanlageformulars unverändert erhalten
    expect(system.selectedStorageLocation.value).toBe('C1.1')

    // Die Auswahl allein löst noch keine Speicherung aus
    expect(updateSkateStorage).not.toHaveBeenCalled()
  })

  // Bisheriges Regalfach auch ohne zusätzliche freie Kapazität erlauben
  it('erlaubt die Auswahl des bisherigen vollständig belegten Regalfachs', () => {
    system.skates.value = skates

    system.storageLocations.value = locations.map(location =>
      location.code === 'A1.1'
        ? { ...location, occupiedPairs: 10, freeCapacity: 0 }
        : location
    )

    system.beginStorageSelection(3, 1)

    expect(system.chooseStorageLocation('A1.1')).toBe(true)
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(updateSkateStorage).not.toHaveBeenCalled()
  })

  // Unzureichende Kapazität beim Lagerortwechsel ablehnen
  it('lehnt ein ungeeignetes Zielregalfach beim Lagerortwechsel ab', () => {
    system.skates.value = skates

    system.storageLocations.value = locations.map(location =>
      location.code === 'B1.1'
        ? { ...location, occupiedPairs: 8, freeCapacity: 2 }
        : location
    )

    system.beginStorageSelection(3, 1)

    expect(system.chooseStorageLocation('B1.1')).toBe(false)
    expect(system.selectingStorageLocation.value).toBe(true)
    expect(system.storageSelectionSkateId.value).toBe(1)
    expect(updateSkateStorage).not.toHaveBeenCalled()
  })

  // Regalfachauswahl für einen unbekannten Bestand verhindern
  it('lehnt die Regalfachauswahl für einen unbekannten Bestand ab', () => {
    system.skates.value = skates
    system.storageLocations.value = locations

    system.beginStorageSelection(3, 99999)

    expect(system.chooseStorageLocation('B1.1')).toBe(false)
    expect(system.selectingStorageLocation.value).toBe(true)
    expect(updateSkateStorage).not.toHaveBeenCalled()
  })

  // Verschiebezuordnung beim Abbruch oder Wechsel zur Neuanlage zurücksetzen
  it('setzt die Bestandszuordnung der Regalfachauswahl zurück', () => {
    system.selectedStorageLocation.value = 'C1.1'

    system.beginStorageSelection(3, 1)
    system.cancelStorageSelection()

    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.storageSelectionSkateId.value).toBeNull()
    expect(system.selectedStorageLocation.value).toBe('C1.1')

    // Neue Regalfachauswahl darf keine alte Bestands-ID übernehmen
    system.beginStorageSelection(3, 1)
    system.beginStorageSelection(2)

    expect(system.storageSelectionSkateId.value).toBeNull()
    expect(system.requiredStorageCapacity.value).toBe(2)
    expect(system.selectingStorageLocation.value).toBe(true)
  })

  // Lagerortwechsel speichern und betroffene Anwendungsdaten aktualisieren
  it('aktualisiert den Lagerort eines Schlittschuhbestands erfolgreich', async () => {
    const updatedSkate = {
      ...skates[0],
      storageLocation: 'B1.1',
    }

    const updatedSkates = skates.map(skate =>
      skate.id === updatedSkate.id ? updatedSkate : skate
    )

    // Aktualisierte Belegung des Quell- und Zielregalfachs vorbereiten
    const updatedLocations = locations.map(location => {
      if (location.code === 'A1.1') {
        return { ...location, occupiedPairs: 0, freeCapacity: 10 }
      }

      if (location.code === 'B1.1') {
        return { ...location, occupiedPairs: 5, freeCapacity: 5 }
      }

      return location
    })

    system.skates.value = skates
    system.storageLocations.value = locations
    system.selectedStorageLocation.value = 'C1.1'

    updateSkateStorage.mockResolvedValue(updatedSkate)
    getAllSkates.mockResolvedValue(updatedSkates)
    getAllStorageLocations.mockResolvedValue(updatedLocations)

    const result = await system.updateStorageLocation(1, 'B1.1')

    // Korrekten API-Aufruf und erneutes Laden überprüfen
    expect(updateSkateStorage).toHaveBeenCalledOnce()
    expect(updateSkateStorage).toHaveBeenCalledWith(1, {
      storageLocation: 'B1.1',
    })

    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).toHaveBeenCalledOnce()

    expect(result).toEqual({
      ok: true,
      result: updatedSkate,
    })

    expect(system.skates.value).toEqual(updatedSkates)
    expect(system.storageLocations.value).toEqual(updatedLocations)

    // Bestandskennzahlen müssen unverändert bleiben
    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(10)

    // Aktualisierte Kapazitäten beider Regale überprüfen
    expect(system.shelfCapacity.value).toEqual([
      { shelf: 'A', occupied: 5, maximum: 20 },
      { shelf: 'B', occupied: 5, maximum: 10 },
      { shelf: 'C', occupied: 0, maximum: 10 },
    ])

    expect(system.selectedStorageLocation.value).toBe('C1.1')

    expect(system.success.value)
      .toBe('Regalfach von Bestand #1 erfolgreich aktualisiert!')

    expect(system.error.value).toBe('')
  })

  // Fehlgeschlagenen Lagerortwechsel ohne Datenaktualisierung behandeln
  it('behandelt Fehler beim Lagerortwechsel', async () => {
    system.skates.value = skates
    system.storageLocations.value = locations
    system.selectedStorageLocation.value = 'C1.1'

    updateSkateStorage.mockRejectedValue(
      new Error('Schlittschuhe existieren bereits im Regalfach.')
    )

    const result = await system.updateStorageLocation(1, 'B1.1')

    expect(result).toEqual({
      ok: false,
      result: null,
    })

    expect(system.error.value)
      .toBe('Schlittschuhe existieren bereits im Regalfach.')

    expect(system.success.value).toBe('')

    // Keine Datenaktualisierung nach abgelehntem Lagerortwechsel
    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    expect(system.skates.value).toEqual(skates)
    expect(system.storageLocations.value).toEqual(locations)
    expect(system.selectedStorageLocation.value).toBe('C1.1')
  })

  // Erfolgreichen Lagerortwechsel trotz nachfolgendem Ladefehler bestätigen
  it('unterscheidet erfolgreichen Lagerortwechsel und fehlgeschlagene Datenaktualisierung', async () => {
    const updatedSkate = {
      ...skates[0],
      storageLocation: 'B1.1',
    }

    const updatedSkates = skates.map(skate =>
      skate.id === updatedSkate.id ? updatedSkate : skate
    )

    system.skates.value = skates
    system.storageLocations.value = locations

    updateSkateStorage.mockResolvedValue(updatedSkate)
    getAllSkates.mockResolvedValue(updatedSkates)

    getAllStorageLocations.mockRejectedValue(
      new Error('Lagerorte konnten nicht geladen werden.')
    )

    const result = await system.updateStorageLocation(1, 'B1.1')

    expect(result).toEqual({
      ok: true,
      result: updatedSkate,
    })

    expect(system.success.value)
      .toBe('Regalfach von Bestand #1 erfolgreich aktualisiert!')

    expect(system.error.value).toBe(
      'Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: Lagerorte konnten nicht geladen werden.'
    )

    // Erfolgreich geladene Bestandsdaten übernehmen
    expect(system.skates.value).toEqual(updatedSkates)
    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(10)

    // Bisherige Lagerdaten bei fehlgeschlagenem Abruf erhalten
    expect(system.storageLocations.value).toEqual(locations)
  })

  // Erfolgreiche Löschung und Aktualisierung der betroffenen Anwendungsdaten prüfen
  it('löscht einen Schlittschuhbestand erfolgreich', async () => {
    system.skates.value = skates
    system.storageLocations.value = locations

    const remainingSkates = skates.filter(skate => skate.id !== 1)

    const updatedLocations = locations.map(location =>
      location.code === 'A1.1'
        ? { ...location, occupiedPairs: 0, freeCapacity: 10 }
        : location
    )

    deleteSkate.mockResolvedValue(null)
    getAllSkates.mockResolvedValue(remainingSkates)
    getAllStorageLocations.mockResolvedValue(updatedLocations)

    const result = await system.deleteSkate(1)

    expect(result).toEqual({ ok: true, result: null })

    // Ausschließlich die betroffenen API-Endpunkte aufrufen
    expect(deleteSkate).toHaveBeenCalledOnce()
    expect(deleteSkate).toHaveBeenCalledWith(1)
    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).toHaveBeenCalledOnce()
    expect(getAllRentals).not.toHaveBeenCalled()

    // Aktualisierte Bestandsdaten und Kennzahlen überprüfen
    expect(system.skates.value).toEqual(remainingSkates)
    expect(system.storageLocations.value).toEqual(updatedLocations)

    expect(system.totalPairs.value).toBe(7)
    expect(system.availablePairs.value).toBe(7)
    expect(system.rentedPairs.value).toBe(0)

    expect(system.success.value)
      .toBe('Bestand #1 erfolgreich gelöscht!')

    expect(system.error.value).toBe('')
  })

  // Unveränderten Anwendungszustand nach abgelehnter Löschung überprüfen
  it('behandelt Fehler bei einer Bestandslöschung', async () => {
    system.skates.value = skates
    system.storageLocations.value = locations

    const message =
      'Schlittschuhe können nur gelöscht werden, wenn alle Paare verfügbar sind.'

    deleteSkate.mockRejectedValue(new Error(message))

    const result = await system.deleteSkate(1)

    expect(result).toEqual({ ok: false, result: null })

    expect(deleteSkate).toHaveBeenCalledOnce()
    expect(deleteSkate).toHaveBeenCalledWith(1)

    // Nach abgelehnter Löschung keine Datenaktualisierung durchführen
    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllStorageLocations).not.toHaveBeenCalled()
    expect(getAllRentals).not.toHaveBeenCalled()

    expect(system.skates.value).toEqual(skates)
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.totalPairs.value).toBe(10)
    expect(system.availablePairs.value).toBe(10)

    expect(system.error.value).toBe(message)
    expect(system.success.value).toBe('')
  })

  // Erfolgreiche Löschung trotz fehlgeschlagener Datenaktualisierung erhalten
  it('unterscheidet erfolgreiche Löschung und fehlgeschlagene Datenaktualisierung', async () => {
    system.skates.value = skates
    system.storageLocations.value = locations

    const remainingSkates = skates.filter(skate => skate.id !== 1)

    deleteSkate.mockResolvedValue(null)
    getAllSkates.mockResolvedValue(remainingSkates)

    getAllStorageLocations.mockRejectedValue(
      new Error('Lagerdaten konnten nicht geladen werden.')
    )

    const result = await system.deleteSkate(1)

    expect(result).toEqual({ ok: true, result: null })

    expect(deleteSkate).toHaveBeenCalledOnce()
    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).toHaveBeenCalledOnce()
    expect(getAllRentals).not.toHaveBeenCalled()

    // Erfolgreich aktualisierte Bestandsdaten übernehmen
    expect(system.skates.value).toEqual(remainingSkates)

    // Bisherige Lagerdaten bei fehlgeschlagenem Abruf erhalten
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.success.value)
      .toBe('Bestand #1 erfolgreich gelöscht!')

    expect(system.error.value).toBe(
      'Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: ' +
      'Lagerdaten konnten nicht geladen werden.'
    )
  })

  // Rückgabecode erfolgreich in die Zwischenablage kopieren
  it('kopiert den letzten Rückgabecode in die Zwischenablage', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)

    vi.stubGlobal('navigator', {
      clipboard: {
        writeText,
      },
    })

    system.lastRentalCode.value = 'ABCD-EFGH'
    system.error.value = 'Vorherige Fehlermeldung'

    await system.copyRentalCode()

    expect(writeText).toHaveBeenCalledOnce()
    expect(writeText).toHaveBeenCalledWith('ABCD-EFGH')

    expect(system.success.value).toBe('Rückgabecode kopiert!')
    expect(system.error.value).toBe('')

    // Rückgabecode nach dem Kopieren unverändert erhalten
    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')
  })

  // Fehler beim Zugriff auf die Zwischenablage verständlich melden
  it('behandelt Fehler beim Kopieren des Rückgabecodes', async () => {
    const writeText = vi.fn().mockRejectedValue(
      new Error('Zugriff auf die Zwischenablage verweigert.')
    )

    vi.stubGlobal('navigator', {
      clipboard: {
        writeText,
      },
    })

    system.lastRentalCode.value = 'ABCD-EFGH'
    system.success.value = 'Vorherige Erfolgsmeldung'

    await system.copyRentalCode()

    expect(writeText).toHaveBeenCalledOnce()
    expect(writeText).toHaveBeenCalledWith('ABCD-EFGH')

    expect(system.error.value)
      .toBe('Rückgabecode konnte nicht kopiert werden.')

    expect(system.success.value).toBe('')
    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')
  })

  // Kopiervorgang ohne vorhandenen Rückgabecode verhindern
  it('verhindert das Kopieren eines leeren Rückgabecodes', async () => {
    const writeText = vi.fn()

    vi.stubGlobal('navigator', {
      clipboard: {
        writeText,
      },
    })

    await system.copyRentalCode()

    expect(writeText).not.toHaveBeenCalled()
    expect(system.lastRentalCode.value).toBe('')
    expect(system.success.value).toBe('')
    expect(system.error.value).toBe('')
  })

  // Erfolgs- und Fehlermeldungen beim Schließen zurücksetzen
  it('setzt die Benachrichtigungen zurück', () => {
    system.error.value = 'Testfehlermeldung'
    system.success.value = 'Testerfolgsmeldung'

    system.closeToast()

    expect(system.error.value).toBe('')
    expect(system.success.value).toBe('')
  })

  // Erfolgsmeldungen nach sechs Sekunden automatisch ausblenden
  it('blendet Erfolgsmeldungen automatisch aus', async () => {
    vi.useFakeTimers()

    system.success.value = 'Testerfolgsmeldung'

    // Ausführung des Vue-Watchers abwarten
    await nextTick()

    vi.advanceTimersByTime(5999)
    expect(system.success.value).toBe('Testerfolgsmeldung')

    vi.advanceTimersByTime(1)
    expect(system.success.value).toBe('')
  })

  // Rückgabecode unabhängig von der zeitlich begrenzten Erfolgsmeldung erhalten
  it('erhält den Rückgabecode nach dem automatischen Ausblenden der Erfolgsmeldung', async () => {
    vi.useFakeTimers()

    createRental.mockResolvedValue(createdRental)
    getAllSkates.mockResolvedValue(skatesAfterRental)
    getAllRentals.mockResolvedValue([createdRental])

    const result = await system.rentSkate(1)

    expect(result).toBe(true)
    expect(system.success.value).not.toBe('')
    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')

    // Ausführung des Vue-Watchers abwarten
    await nextTick()

    vi.advanceTimersByTime(6000)

    // Nur die Erfolgsmeldung darf automatisch verschwinden
    expect(system.success.value).toBe('')
    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')
    expect(system.lastRentalSkateId.value).toBe(1)
    expect(system.rentals.value).toEqual([createdRental])
  })

  // Ladefehler ohne message-Eigenschaft verständlich melden
  it('verwendet eine Ersatzmeldung bei unbekannten Ladefehlern', async () => {
    getAllStorageLocations.mockRejectedValue(null)

    await system.loadAll()

    expect(system.error.value).toBe('Daten konnten nicht geladen werden.')
  })

  // Fehlgeschlagene API-Aktion ohne message-Eigenschaft behandeln
  it('verwendet eine Ersatzmeldung bei unbekannten Aktionsfehlern', async () => {
    createSkate.mockRejectedValue(null)

    const result = await system.addSkate(newSkateData)

    expect(result).toEqual({ ok: false, result: null })
    expect(system.error.value).toBe('Die Aktion konnte nicht ausgeführt werden.')
    expect(system.success.value).toBe('')
    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllStorageLocations).not.toHaveBeenCalled()
  })

  // Auch bei einem Ladefehler alle laufenden Aktualisierungen abwarten
  it('wartet nach erfolgreicher Speicherung auf alle Ladeanfragen', async () => {
    createSkate.mockResolvedValue(createdSkate)
    getAllStorageLocations.mockRejectedValue(null)

    let resolveSkates
    getAllSkates.mockReturnValue(new Promise(resolve => {
      resolveSkates = resolve
    }))

    let finished = false
    const action = system.addSkate(newSkateData).then(result => {
      finished = true
      return result
    })

    // Bereits gestartete Promise-Verarbeitung vollständig ablaufen lassen
    await new Promise(resolve => setTimeout(resolve, 0))

    try {
      expect(getAllSkates).toHaveBeenCalledOnce()
      expect(getAllStorageLocations).toHaveBeenCalledOnce()
      expect(finished).toBe(false)
    } finally {
      resolveSkates([...skates, createdSkate])
    }

    expect(await action).toEqual({ ok: true, result: createdSkate })
    expect(system.skates.value).toEqual([...skates, createdSkate])
    expect(system.success.value).toBe('Schlittschuhe erfolgreich hinzugefügt!')
    expect(system.error.value).toBe(
      'Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: Daten konnten nicht geladen werden.'
    )
  })
})