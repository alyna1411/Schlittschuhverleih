import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { effectScope } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import StorageView from '../../../frontend/src/views/StorageView.vue'
import {
  createRentalSystem,
  rentalSystemKey,
} from '../../../frontend/src/composables/useRentalSystem.js'
import { getAllStorageLocations } from '../../../frontend/src/services/storageApi.js'
import {
  getAllSkates,
  updateSkateStorage,
} from '../../../frontend/src/services/skateApi.js'
import { getAllRentals } from '../../../frontend/src/services/rentalApi.js'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// API-Aufrufe durch Mock-Funktionen ersetzen
vi.mock('../../../frontend/src/services/storageApi.js', () => ({
  getAllStorageLocations: vi.fn(),
}))

vi.mock('../../../frontend/src/services/skateApi.js', () => ({
  getAllSkates: vi.fn(),
  createSkate: vi.fn(),
  updateSkateQuantity: vi.fn(),
  updateSkateStorage: vi.fn(),
  deleteSkate: vi.fn(),
}))

vi.mock('../../../frontend/src/services/rentalApi.js', () => ({
  getAllRentals: vi.fn(),
  createRental: vi.fn(),
}))

// Testdaten für unterschiedliche Regale und Belegungszustände
const locations = [
  { id: 1, code: 'A1.1', maxCapacity: 10, occupiedPairs: 0, freeCapacity: 10 },
  { id: 2, code: 'B1.1', maxCapacity: 10, occupiedPairs: 5, freeCapacity: 5 },
  { id: 3, code: 'C1.1', maxCapacity: 10, occupiedPairs: 10, freeCapacity: 0 },
]

// Testbestand für Lagerortwechsel mit teilweise ausgeliehenen Paaren
const skate = {
  id: 1,
  type: 'Eiskunstlauf',
  category: 'Damen',
  color: 'Weiß',
  size: 38,
  totalQuantity: 5,
  availableQuantity: 3,
  storageLocation: 'B1.1',
}

// Erwartete Bestandsdaten nach erfolgreichem Lagerortwechsel
const movedSkate = {
  ...skate,
  storageLocation: 'A1.1',
}

// Aktualisierte Lagerkapazitäten nach erfolgreichem Lagerortwechsel
const movedLocations = locations.map(location => {
  if (location.code === 'A1.1') {
    return { ...location, occupiedPairs: 5, freeCapacity: 5 }
  }

  if (location.code === 'B1.1') {
    return { ...location, occupiedPairs: 0, freeCapacity: 10 }
  }

  return location
})

let system
let scope
let router

// Isolierten Anwendungszustand und Router vor jedem Test initialisieren
beforeEach(async () => {
  getAllStorageLocations.mockResolvedValue(locations)
  getAllSkates.mockResolvedValue([])
  getAllRentals.mockResolvedValue([])

  scope = effectScope()
  system = scope.run(() => createRentalSystem())

  // Router ohne Veränderung der tatsächlichen Browser-Historie erstellen
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/storage',
        name: 'regale',
        component: StorageView,
      },
      {
        path: '/skates',
        name: 'bestand',
        component: {
          template: '<div>Schlittschuhbestand</div>',
        },
      },
    ],
  })

  await router.push('/storage')
  await router.isReady()
})

// Reaktive Seiteneffekte und Mock-Funktionen nach jedem Test zurücksetzen
afterEach(() => {
  scope?.stop()
  scope = undefined
  vi.resetAllMocks()
})

// Gemeinsamen Anwendungszustand und Router für die View bereitstellen
function mountStorageView() {
  return mount(StorageView, {
    global: {
      plugins: [router],
      provide: {
        [rentalSystemKey]: system,
      },
    },
  })
}

// Regalfachauswahl für einen vorhandenen Bestand vorbereiten
async function prepareStorageMove() {
  getAllSkates.mockResolvedValue([skate])

  await system.loadAll()

  // Bereits gewähltes Regalfach der Neuanlage erhalten
  system.selectedStorageLocation.value = 'C1.1'

  system.beginStorageSelection(skate.totalQuantity, skate.id)

  return mountStorageView()
}

describe('StorageView', () => {
  // Zusammenspiel von Datenabruf, Zustandsverwaltung und Darstellung prüfen
  it('zeigt die geladenen Lagerorte und Regalkapazitäten an', async () => {
    const wrapper = mountStorageView()

    // Lagerdaten laden und reaktive Darstellung aktualisieren
    await system.loadAll()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('h1').text()).toBe('Regalübersicht')
    expect(wrapper.findAll('.shelf-capacity-item')).toHaveLength(3)
    expect(wrapper.find('.storage-slot').text()).toContain('A1.1')

    // Wechsel zu Regal B überprüfen
    await wrapper.findAll('.storage-tabs button')[1].trigger('click')

    expect(wrapper.find('.storage-slot').text()).toContain('B1.1')
  })

  // Aktiven Auswahlmodus und benötigte Lagerkapazität darstellen
  it('zeigt den Auswahlmodus mit benötigter Lagerkapazität an', async () => {
    system.beginStorageSelection(7)

    const wrapper = mountStorageView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain(
      'Wähle ein Regalfach mit mindestens'
    )

    expect(wrapper.text()).toContain('7')
    expect(wrapper.text()).toContain('freien Slot')

    const slot = wrapper.get('button.storage-slot')

    expect(slot.element.disabled).toBe(false)

    // Ungeeignetes Regalfach in Regal B überprüfen
    await wrapper.findAll('.storage-tabs button')[1].trigger('click')

    expect(wrapper.get('button.storage-slot').element.disabled)
      .toBe(true)
  })

  // Regalfachauswahl an den Anwendungszustand übergeben und zurücknavigieren
  it('übernimmt das gewählte Regalfach und navigiert zum Bestand', async () => {
    system.beginStorageSelection(7)

    const wrapper = mountStorageView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    await wrapper.get('button.storage-slot').trigger('click')
    await flushPromises()

    expect(system.selectedStorageLocation.value).toBe('A1.1')
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(router.currentRoute.value.path).toBe('/skates')
  })

  // Navigation bei einer unzulässigen Regalfachauswahl verhindern
  it('verhindert die Navigation bei einem ungeeigneten Regalfach', async () => {
    system.beginStorageSelection(7)

    const wrapper = mountStorageView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    await wrapper.findAll('.storage-tabs button')[1].trigger('click')

    const slot = wrapper.get('button.storage-slot')

    expect(slot.element.disabled).toBe(true)

    await slot.trigger('click')
    await flushPromises()

    expect(system.selectedStorageLocation.value).toBe('')
    expect(system.selectingStorageLocation.value).toBe(true)
    expect(router.currentRoute.value.path).toBe('/storage')
  })

  // Regalfachauswahl abbrechen und zum Bestand zurückkehren
  it('bricht die Regalfachauswahl ab und navigiert zum Bestand', async () => {
    system.selectedStorageLocation.value = 'A1.1'
    system.beginStorageSelection(4)

    const wrapper = mountStorageView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    // Button zum Abbrechen der Regalfachauswahl ermitteln
    const cancelButton = wrapper.findAll('button')
      .find(button => button.text().toLowerCase().includes('abbrechen'))

    expect(cancelButton).toBeDefined()

    await cancelButton.trigger('click')
    await flushPromises()

    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.selectedStorageLocation.value).toBe('A1.1')
    expect(router.currentRoute.value.path).toBe('/skates')
  })

  // Lagerortwechsel speichern und anschließend zum Bestand zurückkehren
  it('verschiebt einen Bestand erfolgreich in ein anderes Regalfach', async () => {
    const wrapper = await prepareStorageMove()

    expect(wrapper.get('.storage-selection-guide').text())
      .toContain('Bestand #1')

    expect(wrapper.get('.storage-selection-guide').text())
      .toContain('5 freien Slot')

    updateSkateStorage.mockResolvedValue(movedSkate)
    getAllSkates.mockResolvedValue([movedSkate])
    getAllStorageLocations.mockResolvedValue(movedLocations)

    await wrapper.get('button.storage-slot').trigger('click')
    await flushPromises()

    // Korrekten API-Aufruf überprüfen
    expect(updateSkateStorage).toHaveBeenCalledOnce()
    expect(updateSkateStorage).toHaveBeenCalledWith(1, {
      storageLocation: 'A1.1',
    })

    // Aktualisierte Bestands- und Lagerdaten überprüfen
    expect(system.skates.value).toEqual([movedSkate])
    expect(system.storageLocations.value).toEqual(movedLocations)
    expect(system.totalPairs.value).toBe(5)
    expect(system.availablePairs.value).toBe(3)
    expect(system.rentedPairs.value).toBe(2)

    expect(system.success.value)
      .toBe('Regalfach von Bestand #1 erfolgreich aktualisiert!')

    // Auswahlzustand zurücksetzen und Neuanlage unverändert erhalten
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.storageSelectionSkateId.value).toBeNull()
    expect(system.selectedStorageLocation.value).toBe('C1.1')

    expect(router.currentRoute.value.path).toBe('/skates')
  })

  // Bisheriges Regalfach ohne erneute Speicherung beibehalten
  it('behält das aktuelle Regalfach ohne API-Aufruf bei', async () => {
    const wrapper = await prepareStorageMove()

    // Aktuelles Regalfach vollständig belegen
    system.storageLocations.value = locations.map(location =>
      location.code === 'B1.1'
        ? { ...location, occupiedPairs: 10, freeCapacity: 0 }
        : location
    )

    await wrapper.findAll('.storage-tabs button')[1].trigger('click')

    const slot = wrapper.get('button.storage-slot')

    expect(slot.text()).toContain('Aktuelles Regalfach')
    expect(slot.element.disabled).toBe(false)

    await slot.trigger('click')
    await flushPromises()

    expect(updateSkateStorage).not.toHaveBeenCalled()
    expect(system.skates.value).toEqual([skate])
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.storageSelectionSkateId.value).toBeNull()
    expect(system.selectedStorageLocation.value).toBe('C1.1')

    expect(router.currentRoute.value.path).toBe('/skates')
  })

  // Gesamten Bestand bei der Auswahl des Zielregalfachs berücksichtigen
  it('verhindert einen Lagerortwechsel bei unzureichender Kapazität', async () => {
    const wrapper = await prepareStorageMove()

    // Drei verfügbare Paare würden passen, der Gesamtbestand jedoch nicht
    system.storageLocations.value = locations.map(location =>
      location.code === 'A1.1'
        ? { ...location, occupiedPairs: 6, freeCapacity: 4 }
        : location
    )

    await wrapper.vm.$nextTick()

    const slot = wrapper.get('button.storage-slot')

    expect(slot.element.disabled).toBe(true)
    expect(slot.text()).toContain('Nicht genügend freie Slots')

    await slot.trigger('click')
    await flushPromises()

    expect(updateSkateStorage).not.toHaveBeenCalled()
    expect(system.selectingStorageLocation.value).toBe(true)
    expect(system.storageSelectionSkateId.value).toBe(1)
    expect(router.currentRoute.value.path).toBe('/storage')
  })

  // Nach abgelehntem Lagerortwechsel eine erneute Auswahl ermöglichen
  it('hält die Regalfachauswahl bei einem Duplikatkonflikt geöffnet', async () => {
    const wrapper = await prepareStorageMove()

    updateSkateStorage.mockRejectedValue(
      new Error('Schlittschuhe existieren bereits im Regalfach.')
    )

    await wrapper.get('button.storage-slot').trigger('click')
    await flushPromises()

    expect(updateSkateStorage).toHaveBeenCalledOnce()

    expect(system.error.value)
      .toBe('Schlittschuhe existieren bereits im Regalfach.')

    expect(system.success.value).toBe('')
    expect(system.skates.value).toEqual([skate])
    expect(system.storageLocations.value).toEqual(locations)

    // Auswahlmodus mit ursprünglicher Bestandszuordnung wiederherstellen
    expect(system.selectingStorageLocation.value).toBe(true)
    expect(system.storageSelectionSkateId.value).toBe(1)
    expect(system.requiredStorageCapacity.value).toBe(5)
    expect(system.selectedStorageLocation.value).toBe('C1.1')
    expect(router.currentRoute.value.path).toBe('/storage')

    expect(wrapper.get('button.storage-slot').element.disabled)
      .toBe(false)

    // Nach dem Konflikt das bisherige Regalfach beibehalten
    await wrapper.findAll('.storage-tabs button')[1].trigger('click')
    await wrapper.get('button.storage-slot').trigger('click')
    await flushPromises()

    expect(updateSkateStorage).toHaveBeenCalledOnce()
    expect(system.storageSelectionSkateId.value).toBeNull()
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(router.currentRoute.value.path).toBe('/skates')
  })

  // Lagerortwechsel ohne Änderungen am Bestand abbrechen
  it('bricht einen Lagerortwechsel ohne Speicherung ab', async () => {
    const wrapper = await prepareStorageMove()

    await wrapper.get('.storage-selection-guide button').trigger('click')
    await flushPromises()

    expect(updateSkateStorage).not.toHaveBeenCalled()
    expect(system.skates.value).toEqual([skate])
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.storageSelectionSkateId.value).toBeNull()
    expect(system.selectedStorageLocation.value).toBe('C1.1')

    expect(router.currentRoute.value.path).toBe('/skates')
  })

  // Mehrfache Speicherung und Abbruch während der API-Anfrage verhindern
  it('verhindert weitere Auswahlaktionen während des Lagerortwechsels', async () => {
    const wrapper = await prepareStorageMove()

    let resolveMove

    // Noch nicht abgeschlossenen Lagerortwechsel simulieren
    updateSkateStorage.mockImplementation(
      () => new Promise(resolve => {
        resolveMove = resolve
      })
    )

    await wrapper.get('button.storage-slot').trigger('click')

    expect(updateSkateStorage).toHaveBeenCalledOnce()

    expect(wrapper.get('.storage-selection-guide').text())
      .toContain('Lagerort wird aktualisiert …')

    const cancelButton = wrapper.get('.storage-selection-guide button')

    expect(cancelButton.element.disabled).toBe(true)

    // Während der Speicherung keine auswählbaren Regalfächer anzeigen
    expect(wrapper.findAll('button.storage-slot')).toHaveLength(0)

    await wrapper.get('.storage-slot').trigger('click')
    await cancelButton.trigger('click')
    await flushPromises()

    expect(updateSkateStorage).toHaveBeenCalledOnce()
    expect(router.currentRoute.value.path).toBe('/storage')

    // API-Anfrage abschließen und aktualisierte Daten bereitstellen
    getAllSkates.mockResolvedValue([movedSkate])
    getAllStorageLocations.mockResolvedValue(movedLocations)

    resolveMove(movedSkate)

    await flushPromises()

    expect(updateSkateStorage).toHaveBeenCalledOnce()
    expect(system.storageSelectionSkateId.value).toBeNull()
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.skates.value).toEqual([movedSkate])
    expect(router.currentRoute.value.path).toBe('/skates')

    expect(wrapper.find('.storage-selection-guide').exists())
      .toBe(false)
  })
  
  // Ausgeliehene Paare aus dem zentralen Anwendungszustand darstellen
  it('zeigt ausgeliehene Paare innerhalb der reservierten Regalkapazität an', async () => {
    getAllSkates.mockResolvedValue([skate])

    const wrapper = mountStorageView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    // Regal A enthält keine ausgeliehenen Paare
    expect(wrapper.find('.storage-rented').exists()).toBe(false)

    // Zu Regal B mit teilweise ausgeliehenem Bestand wechseln
    await wrapper.findAll('.storage-tabs button')[1].trigger('click')

    expect(wrapper.get('.storage-rented').text())
      .toBe('davon 2 Paar(e) aktuell ausgeliehen')

    expect(wrapper.get('.storage-count').text())
      .toMatch(/5\s*\/\s*10/)

    expect(wrapper.get('.storage-free').text())
      .toContain('5 Slot(s) frei')

    expect(wrapper.text()).toContain(
      'Ausgeliehene Paare belegen weiterhin ihre reservierten Regalslots.'
    )
  })

  // Aktualisierte Ausleihinformationen an die Regalübersicht weitergeben
  it('aktualisiert die Ausleihinformationen bei geänderten Bestandsdaten', async () => {
    getAllSkates.mockResolvedValue([skate])

    const wrapper = mountStorageView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    await wrapper.findAll('.storage-tabs button')[1].trigger('click')

    expect(wrapper.get('.storage-rented').text())
      .toBe('davon 2 Paar(e) aktuell ausgeliehen')

    // Bestandsdaten nach einer weiteren Ausleihe aktualisieren
    system.skates.value = [{
      ...skate,
      availableQuantity: 2,
    }]

    await wrapper.vm.$nextTick()

    expect(wrapper.get('.storage-rented').text())
      .toBe('davon 3 Paar(e) aktuell ausgeliehen')

    // Reservierte Lagerkapazität unverändert darstellen
    expect(wrapper.get('.storage-count').text())
      .toMatch(/5\s*\/\s*10/)

    expect(wrapper.get('.storage-free').text())
      .toContain('5 Slot(s) frei')
  })

  // Navigation während eines laufenden Lagerortwechsels verhindern
  it('verhindert einen Seitenwechsel während eines Lagerortwechsels', async () => {
    // Regalfachauswahl für einen vorhandenen Bestand vorbereiten
    getAllSkates.mockResolvedValue([skate])

    await system.loadAll()

    system.beginStorageSelection(skate.totalQuantity, skate.id)

    const wrapper = mount({
      template: '<RouterView />',
    }, {
      global: {
        plugins: [router],
        provide: {
          [rentalSystemKey]: system,
        },
      },
    })

    await flushPromises()

    let resolveMove

    // Noch nicht abgeschlossenen Lagerortwechsel simulieren
    updateSkateStorage.mockImplementation(
      () => new Promise(resolve => {
        resolveMove = resolve
      })
    )

    await wrapper.get('button.storage-slot').trigger('click')

    expect(updateSkateStorage).toHaveBeenCalledOnce()

    // Seitenwechsel während der Speicherung versuchen
    await router.push('/skates')

    expect(router.currentRoute.value.path).toBe('/storage')

    // Lagerortwechsel abschließen und aktualisierte Daten bereitstellen
    getAllSkates.mockResolvedValue([movedSkate])
    getAllStorageLocations.mockResolvedValue(movedLocations)

    resolveMove(movedSkate)

    await flushPromises()

    expect(system.skates.value).toEqual([movedSkate])
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(system.storageSelectionSkateId.value).toBeNull()

    // Automatische Rückkehr zum Bestand nach erfolgreicher Speicherung prüfen
    expect(router.currentRoute.value.path).toBe('/skates')
  })
})