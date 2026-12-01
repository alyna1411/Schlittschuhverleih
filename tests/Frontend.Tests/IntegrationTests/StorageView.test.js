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
import { getAllSkates } from '../../../frontend/src/services/skateApi.js'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// API-Aufrufe durch Mock-Funktionen ersetzen
vi.mock('../../../frontend/src/services/storageApi.js', () => ({
  getAllStorageLocations: vi.fn(),
}))

vi.mock('../../../frontend/src/services/skateApi.js', () => ({
  getAllSkates: vi.fn(),
  createSkate: vi.fn(),
}))

// Testdaten für unterschiedliche Regale und Belegungszustände
const locations = [
  { id: 1, code: 'A1.1', maxCapacity: 10, occupiedPairs: 0, freeCapacity: 10 },
  { id: 2, code: 'B1.1', maxCapacity: 10, occupiedPairs: 5, freeCapacity: 5 },
  { id: 3, code: 'C1.1', maxCapacity: 10, occupiedPairs: 10, freeCapacity: 0 },
]

let system
let scope
let router

// Isolierten Anwendungszustand und Router vor jedem Test initialisieren
beforeEach(async () => {
  getAllStorageLocations.mockResolvedValue(locations)
  getAllSkates.mockResolvedValue([])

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
  scope.stop()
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
})