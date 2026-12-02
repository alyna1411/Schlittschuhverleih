import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { effectScope } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import SkatesView from '../../../frontend/src/views/SkatesView.vue'
import {
  createRentalSystem,
  rentalSystemKey,
} from '../../../frontend/src/composables/useRentalSystem.js'
import { getAllStorageLocations } from '../../../frontend/src/services/storageApi.js'
import {
  getAllSkates,
  createSkate,
  updateSkateQuantity,
  updateSkateStorage,
} from '../../../frontend/src/services/skateApi.js'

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
}))

// Testdaten für vorhandene Schlittschuhbestände
const skates = [
  {
    id: 1,
    type: 'Eiskunstlauf',
    category: 'Damen',
    color: 'Weiß',
    size: 38,
    totalQuantity: 4,
    availableQuantity: 4,
    storageLocation: 'A1.1',
  },
]

// Testdaten für vorhandene Lagerorte
const locations = [
  {
    id: 1,
    code: 'A1.1',
    maxCapacity: 10,
    occupiedPairs: 4,
    freeCapacity: 6,
  },
  {
    id: 2,
    code: 'A1.2',
    maxCapacity: 10,
    occupiedPairs: 0,
    freeCapacity: 10,
  },
]

// Erwartete Formulardaten für einen neuen Schlittschuhbestand
const newSkateData = {
  type: 'Eishockey',
  category: 'Herren',
  color: 'Rot',
  size: 42,
  quantity: 3,
  storageLocation: 'A1.2',
}

// Erwartete API-Antwort nach erfolgreicher Bestandserfassung
const createdSkate = {
  id: 2,
  type: 'Eishockey',
  category: 'Herren',
  color: 'Rot',
  size: 42,
  totalQuantity: 3,
  availableQuantity: 3,
  storageLocation: 'A1.2',
}

let system
let scope
let router

// Isolierten Anwendungszustand und Router vor jedem Test initialisieren
beforeEach(async () => {
  getAllSkates.mockResolvedValue(skates)
  getAllStorageLocations.mockResolvedValue(locations)

  scope = effectScope()
  system = scope.run(() => createRentalSystem())

  // Router ohne Veränderung der tatsächlichen Browser-Historie erstellen
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/skates',
        name: 'bestand',
        component: SkatesView,
      },
      {
        path: '/storage',
        name: 'regale',
        component: {
          template: '<div>Regalübersicht</div>',
        },
      },
    ],
  })

  await router.push('/skates')
  await router.isReady()
})

// Reaktive Seiteneffekte und Mock-Funktionen nach jedem Test zurücksetzen
afterEach(() => {
  scope?.stop()
  scope = undefined
  vi.resetAllMocks()
})

// Gemeinsamen Anwendungszustand und Router für die View bereitstellen
function mountSkatesView() {
  return mount(SkatesView, {
    global: {
      plugins: [router],
      provide: {
        [rentalSystemKey]: system,
      },
    },
  })
}

// Gültige Formulardaten und ausgewähltes Regalfach vorbereiten
async function fillSkateForm(wrapper) {
  await wrapper.get('#type').setValue('Eishockey')
  await wrapper.get('#category').setValue('Herren')
  await wrapper.get('#size').setValue('42')
  await wrapper.get('#quantity').setValue('3')

  system.selectedStorageLocation.value = 'A1.2'

  await wrapper.vm.$nextTick()
}

describe('SkatesView', () => {
  // Zusammenspiel von Datenabruf, Kennzahlen und Bestandsanzeige prüfen
  it('zeigt die geladenen Schlittschuhbestände und Kennzahlen an', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    expect(wrapper.get('h1').text()).toBe('Schlittschuhbestand')

    const stats = wrapper.findAll('.stat-card strong')

    expect(stats[0].text()).toBe('4')
    expect(stats[1].text()).toBe('4')

    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('Eiskunstlauf')
    expect(wrapper.get('tbody').text()).toContain('A1.1')
  })

  // Regalfachauswahl über das Formular starten und zur Lagerübersicht navigieren
  it('öffnet die Regalfachauswahl mit benötigter Lagerkapazität', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    await wrapper.get('#quantity').setValue('3')

    await wrapper.get('form button[type="button"]').trigger('click')
    await flushPromises()

    expect(system.selectingStorageLocation.value).toBe(true)
    expect(system.requiredStorageCapacity.value).toBe(3)
    expect(router.currentRoute.value.path).toBe('/storage')
    expect(system.storageSelectionSkateId.value).toBeNull()
  })

  // Bestand erfolgreich erfassen und Formular sowie Bestandsanzeige aktualisieren
  it('fügt einen Schlittschuhbestand hinzu und setzt das Formular zurück', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await fillSkateForm(wrapper)

    // Aktualisierte API-Daten nach erfolgreicher Speicherung bereitstellen
    createSkate.mockResolvedValue(createdSkate)
    getAllSkates.mockResolvedValue([...skates, createdSkate])

    getAllStorageLocations.mockResolvedValue(
      locations.map(location =>
        location.code === 'A1.2'
          ? { ...location, occupiedPairs: 3, freeCapacity: 7 }
          : location
      )
    )

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(createSkate).toHaveBeenCalledOnce()
    expect(createSkate).toHaveBeenCalledWith(newSkateData)

    // Aktualisierte Bestandskennzahlen und Tabelleninhalte überprüfen
    const stats = wrapper.findAll('.stat-card strong')

    expect(stats[0].text()).toBe('7')
    expect(stats[1].text()).toBe('7')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.get('tbody').text()).toContain('Eishockey')
    expect(wrapper.get('tbody').text()).toContain('A1.2')

    // Formular-Reset bei Erhaltung der gültigen Modellkombination überprüfen
    expect(wrapper.get('#type').element.value).toBe('Eishockey')
    expect(wrapper.get('#category').element.value).toBe('Herren')
    expect(wrapper.get('#color').element.value).toBe('Rot')
    expect(wrapper.get('#size').element.value).toBe('')
    expect(wrapper.get('#quantity').element.value).toBe('1')
    expect(wrapper.get('#storage-location').element.value).toBe('')

    expect(system.selectedStorageLocation.value).toBe('')
    expect(system.success.value)
      .toBe('Schlittschuhe erfolgreich hinzugefügt!')

    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(false)
  })

  // Formulardaten bei fehlgeschlagener Bestandserfassung erhalten
  it('behält die Formulardaten bei einem Speicherfehler bei', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await fillSkateForm(wrapper)

    createSkate.mockRejectedValue(
      new Error('Das Regalfach hat nicht genügend freie Slots.')
    )

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(system.error.value)
      .toBe('Das Regalfach hat nicht genügend freie Slots.')

    expect(system.success.value).toBe('')

    // Formulardaten für eine erneute Bestandserfassung erhalten
    expect(wrapper.get('#type').element.value).toBe('Eishockey')
    expect(wrapper.get('#category').element.value).toBe('Herren')
    expect(wrapper.get('#color').element.value).toBe('Rot')
    expect(wrapper.get('#size').element.value).toBe('42')
    expect(wrapper.get('#quantity').element.value).toBe('3')
    expect(wrapper.get('#storage-location').element.value).toBe('A1.2')
    expect(system.selectedStorageLocation.value).toBe('A1.2')

    expect(wrapper.findAll('tbody tr')).toHaveLength(1)

    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(false)
  })

  // Formular trotz fehlgeschlagener Datenaktualisierung nach Speicherung zurücksetzen
  it('setzt das Formular nach erfolgreicher Speicherung trotz Ladefehler zurück', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await fillSkateForm(wrapper)

    createSkate.mockResolvedValue(createdSkate)
    getAllSkates.mockResolvedValue([...skates, createdSkate])

    getAllStorageLocations.mockRejectedValue(
      new Error('Lagerorte konnten nicht geladen werden.')
    )

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(system.success.value)
      .toBe('Schlittschuhe erfolgreich hinzugefügt!')

    expect(system.error.value).toBe(
      'Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: Lagerorte konnten nicht geladen werden.'
    )

    // Erneute Erfassung des bereits gespeicherten Bestands vermeiden
    expect(wrapper.get('#size').element.value).toBe('')
    expect(wrapper.get('#quantity').element.value).toBe('1')
    expect(wrapper.get('#storage-location').element.value).toBe('')
    expect(system.selectedStorageLocation.value).toBe('')

    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(false)
  })

  // Mehrfaches Absenden während eines laufenden Speichervorgangs verhindern
  it('verhindert mehrfaches Absenden während des Speichervorgangs', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await fillSkateForm(wrapper)

    let resolveCreation

    // Noch nicht abgeschlossene API-Anfrage simulieren
    createSkate.mockImplementation(
      () => new Promise(resolve => {
        resolveCreation = resolve
      })
    )

    await wrapper.get('form').trigger('submit')

    expect(createSkate).toHaveBeenCalledOnce()

    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(true)

    expect(wrapper.get('button[type="submit"]').text())
      .toBe('Wird hinzugefügt …')

    expect(wrapper.get('form button[type="button"]').element.disabled)
      .toBe(true)

    // Bestandsänderungen während der Bestandserfassung verhindern
    const actionButtons = wrapper.findAll('.table-actions button')

    expect(actionButtons).toHaveLength(3)

    for (const button of actionButtons) {
      expect(button.element.disabled).toBe(true)

      await button.trigger('click')
    }

    expect(updateSkateQuantity).not.toHaveBeenCalled()
    expect(updateSkateStorage).not.toHaveBeenCalled()
    expect(system.selectingStorageLocation.value).toBe(false)
    expect(router.currentRoute.value.path).toBe('/skates')

    // Erneutes Absenden während der laufenden Anfrage simulieren
    await wrapper.get('form').trigger('submit')

    expect(createSkate).toHaveBeenCalledOnce()

    // API-Anfrage abschließen und aktualisierte Bestandsdaten bereitstellen
    getAllSkates.mockResolvedValue([...skates, createdSkate])

    getAllStorageLocations.mockResolvedValue(
      locations.map(location =>
        location.code === 'A1.2'
          ? { ...location, occupiedPairs: 3, freeCapacity: 7 }
          : location
      )
    )

    resolveCreation(createdSkate)

    await flushPromises()

    // Formular nach Abschluss des Speichervorgangs wieder freigeben
    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(false)

    expect(wrapper.get('button[type="submit"]').text())
      .toBe('Hinzufügen')

    expect(createSkate).toHaveBeenCalledOnce()

    // Bestandsänderungen nach Abschluss der Erfassung wieder ermöglichen
    const updatedActionButtons = wrapper.findAll('.table-actions button')

    expect(updatedActionButtons).toHaveLength(6)

    for (const button of updatedActionButtons) {
      expect(button.element.disabled).toBe(false)
    }
  })

  // Regalfachauswahl für vorhandenen Bestand mit Gesamtmenge starten
  it.each([4, 2, 0])('öffnet den Lagerortwechsel bei %s verfügbaren Paaren', async (
    availableQuantity,
  ) => {
    const wrapper = mountSkatesView()

    getAllSkates.mockResolvedValue([
      {
        ...skates[0],
        availableQuantity,
      },
    ])

    await system.loadAll()
    await fillSkateForm(wrapper)

    // Lagerortwechsel über die Bearbeitungsschaltfläche starten
    await wrapper.get(
      'button[aria-label="Regalfach für Bestand #1 bearbeiten"]'
    ).trigger('click')

    await flushPromises()

    // Gesamtbestand statt verfügbarer Menge als Kapazitätsbedarf verwenden
    expect(system.selectingStorageLocation.value).toBe(true)
    expect(system.storageSelectionSkateId.value).toBe(1)
    expect(system.requiredStorageCapacity.value).toBe(4)

    expect(router.currentRoute.value.path).toBe('/storage')

    // Begonnene Bestandserfassung unverändert erhalten
    expect(system.selectedStorageLocation.value).toBe('A1.2')
    expect(wrapper.get('#type').element.value).toBe('Eishockey')
    expect(wrapper.get('#category').element.value).toBe('Herren')
    expect(wrapper.get('#color').element.value).toBe('Rot')
    expect(wrapper.get('#size').element.value).toBe('42')
    expect(wrapper.get('#quantity').element.value).toBe('3')
    expect(wrapper.get('#storage-location').element.value).toBe('A1.2')

    // Erst die spätere Auswahl eines Zielregalfachs löst die Speicherung aus
    expect(updateSkateStorage).not.toHaveBeenCalled()
    expect(createSkate).not.toHaveBeenCalled()
    expect(updateSkateQuantity).not.toHaveBeenCalled()
  })
})