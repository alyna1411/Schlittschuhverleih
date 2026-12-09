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
  deleteSkate,
} from '../../../frontend/src/services/skateApi.js'
import {
  getAllRentals,
  createRental,
} from '../../../frontend/src/services/rentalApi.js'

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
  returnSkate: vi.fn(),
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

// Aktualisierter Schlittschuhbestand nach erfolgreicher Ausleihe
const skatesAfterRental = [
  {
    ...skates[0],
    availableQuantity: 3,
  },
]

let system
let scope
let router

// Ursprüngliche Dialogmethoden für die Wiederherstellung sichern
const dialogPrototype = HTMLDialogElement.prototype

const originalShowModal = Object.getOwnPropertyDescriptor(
  dialogPrototype,
  'showModal'
)

const originalClose = Object.getOwnPropertyDescriptor(
  dialogPrototype,
  'close'
)

// Native Dialogmethoden in der Testumgebung simulieren
function mockDialogMethods() {
  Object.defineProperty(dialogPrototype, 'showModal', {
    configurable: true,
    writable: true,
    value: vi.fn(function () {
      this.setAttribute('open', '')
    }),
  })

  Object.defineProperty(dialogPrototype, 'close', {
    configurable: true,
    writable: true,
    value: vi.fn(function () {
      if (!this.open) return

      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }),
  })
}

// Ursprüngliche Dialogmethoden nach jedem Test wiederherstellen
function restoreDialogMethods() {
  if (originalShowModal) {
    Object.defineProperty(
      dialogPrototype,
      'showModal',
      originalShowModal
    )
  } else {
    delete dialogPrototype.showModal
  }

  if (originalClose) {
    Object.defineProperty(
      dialogPrototype,
      'close',
      originalClose
    )
  } else {
    delete dialogPrototype.close
  }
}

// Isolierten Anwendungszustand und Router vor jedem Test initialisieren
beforeEach(async () => {
  getAllSkates.mockResolvedValue(skates)
  getAllStorageLocations.mockResolvedValue(locations)
  getAllRentals.mockResolvedValue([])

  mockDialogMethods()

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
        path: '/rentals',
        name: 'ausleihe',
        component: {
          template: '<div>Ausleihe</div>',
        },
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

  restoreDialogMethods()
  vi.unstubAllGlobals()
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

// Ausleihdialog eines vorhandenen Schlittschuhbestands öffnen
async function openRentalDialog(wrapper, id = 1) {
  await wrapper.get(
    `button[aria-label="Schlittschuhe aus Bestand #${id} ausleihen"]`
  ).trigger('click')

  await flushPromises()

  return wrapper.get('.rental-dialog')
}

// Löschdialog eines vorhandenen Schlittschuhbestands öffnen
async function openDeleteDialog(wrapper, id = 1) {
  await wrapper.get(
    `button[aria-label="Bestand #${id} löschen"]`
  ).trigger('click')

  await flushPromises()

  return wrapper.get('.delete-dialog')
}

// API-Antworten für eine erfolgreiche Ausleihe vorbereiten
function mockSuccessfulRental() {
  createRental.mockResolvedValue(createdRental)
  getAllSkates.mockResolvedValue(skatesAfterRental)
  getAllRentals.mockResolvedValue([createdRental])
}

describe('SkatesView', () => {
  // Zusammenspiel von Datenabruf, Kennzahlen und Bestandsanzeige prüfen
  it('zeigt die geladenen Schlittschuhbestände und Kennzahlen an', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    expect(wrapper.get('h1').text()).toBe('Schlittschuhbestand')

    const stats = wrapper.findAll('.stat-card strong')

    expect(stats).toHaveLength(3)

    expect(stats.map(stat => stat.text())).toEqual([
      '4',
      '4',
      '0',
    ])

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

    // Bestandsänderungen und Ausleihen während der Bestandserfassung verhindern
    const actionButtons = wrapper.findAll('.table-actions button')

    expect(actionButtons).toHaveLength(5)

    for (const button of actionButtons) {
      expect(button.element.disabled).toBe(true)

      await button.trigger('click')
    }

    expect(updateSkateQuantity).not.toHaveBeenCalled()
    expect(updateSkateStorage).not.toHaveBeenCalled()
    expect(createRental).not.toHaveBeenCalled()
    expect(wrapper.get('.rental-dialog').element.open).toBe(false)
    expect(deleteSkate).not.toHaveBeenCalled()
    expect(wrapper.get('.delete-dialog').element.open).toBe(false)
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

    expect(updatedActionButtons).toHaveLength(10)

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

  // Ausleihdialog mit den Daten des ausgewählten Bestands öffnen
  it('öffnet den Ausleihdialog für den ausgewählten Schlittschuhbestand', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    const dialog = await openRentalDialog(wrapper)

    expect(dialog.element.open).toBe(true)
    expect(system.selectedSkateId.value).toBe(1)

    expect(dialog.get('h2').text())
      .toBe('Schlittschuhe ausleihen')

    expect(dialog.get('.rental-skate-details').text())
      .toContain('Bestand #1')

    expect(dialog.get('.rental-skate-details').text())
      .toContain('Eiskunstlauf · Damen · Weiß')

    expect(dialog.get('.rental-skate-details').text())
      .toContain('Größe 38 · Regalfach A1.1')

    expect(dialog.get('.rental-form-details strong').text())
      .toBe('4')

    expect(dialog.get('button[type="submit"]').element.disabled)
      .toBe(false)

    // Öffnen des Dialogs darf noch keine Speicherung auslösen
    expect(createRental).not.toHaveBeenCalled()
    expect(system.lastRentalCode.value).toBe('')
    expect(router.currentRoute.value.path).toBe('/skates')
  })

  // Ausleihdialog ohne Veränderung der Anwendungsdaten schließen
  it('bricht eine Ausleihe ohne Bestandsänderung ab', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('.rental-form button[type="button"]')
      .trigger('click')

    await flushPromises()

    expect(dialog.element.open).toBe(false)
    expect(system.selectedSkateId.value).toBeNull()

    expect(createRental).not.toHaveBeenCalled()
    expect(system.skates.value).toEqual(skates)
    expect(system.rentals.value).toEqual([])
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.totalPairs.value).toBe(4)
    expect(system.availablePairs.value).toBe(4)
    expect(system.rentedPairs.value).toBe(0)
  })

  // Zusammenspiel von Ausleihformular, API und aktualisiertem Anwendungszustand prüfen
  it('führt eine Ausleihe erfolgreich durch und aktualisiert die Bestandsanzeige', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    // Initiale API-Aufrufe von den nachfolgenden Datenabrufen unterscheiden
    getAllSkates.mockClear()
    getAllRentals.mockClear()
    getAllStorageLocations.mockClear()

    mockSuccessfulRental()

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(createRental).toHaveBeenCalledOnce()
    expect(createRental).toHaveBeenCalledWith({
      skateId: 1,
    })

    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllRentals).toHaveBeenCalledOnce()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    // Erfolgsanzeige und Rückgabecode innerhalb des Dialogs darstellen
    expect(dialog.element.open).toBe(true)
    expect(dialog.get('h2').text()).toBe('Ausleihe erfolgreich')
    expect(dialog.find('form').exists()).toBe(false)

    expect(dialog.get('.return-code').text())
      .toBe('ABCD-EFGH')

    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')
    expect(system.rentals.value).toEqual([createdRental])

    // Aktualisierte Bestandskennzahlen überprüfen
    const stats = wrapper.findAll('.stat-card strong')

    expect(stats.map(stat => stat.text())).toEqual([
      '4',
      '3',
      '1',
    ])

    expect(wrapper.get('.availability').text()).toBe('3')

    // Reservierte Lagerkapazität unverändert erhalten
    expect(system.storageLocations.value).toEqual(locations)
    expect(system.error.value).toBe('')
  })

  // Ausleihe des letzten verfügbaren Paars durchführen und weitere Ausleihen verhindern
  it('zeigt den Rückgabecode auch nach Ausleihe des letzten verfügbaren Paars', async () => {
    const wrapper = mountSkatesView()

    getAllSkates.mockResolvedValue([{
      ...skates[0],
      totalQuantity: 1,
      availableQuantity: 1,
    }])

    getAllStorageLocations.mockResolvedValue(
      locations.map(location =>
        location.code === 'A1.1'
          ? { ...location, occupiedPairs: 1, freeCapacity: 9 }
          : location
      )
    )

    await system.loadAll()
    await wrapper.vm.$nextTick()

    createRental.mockResolvedValue(createdRental)

    getAllSkates.mockResolvedValue([{
      ...skates[0],
      totalQuantity: 1,
      availableQuantity: 0,
    }])

    getAllRentals.mockResolvedValue([createdRental])

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(dialog.element.open).toBe(true)
    expect(dialog.find('.rental-success').exists()).toBe(true)
    expect(dialog.get('.return-code').text()).toBe('ABCD-EFGH')

    expect(wrapper.get('.availability').text()).toBe('0')
    expect(wrapper.get('.availability').classes()).toContain('empty')

    expect(wrapper.get(
      'button[aria-label="Schlittschuhe aus Bestand #1 ausleihen"]'
    ).element.disabled).toBe(true)

    expect(system.totalPairs.value).toBe(1)
    expect(system.availablePairs.value).toBe(0)
    expect(system.rentedPairs.value).toBe(1)

    expect(system.storageLocations.value[0].occupiedPairs).toBe(1)
    expect(system.storageLocations.value[0].freeCapacity).toBe(9)
  })

  // Erfolgsdialog schließen und Bestandsauswahl zurücksetzen
  it('schließt den Erfolgsdialog ohne erneute Ausleihe', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    mockSuccessfulRental()

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(dialog.element.open).toBe(true)

    await dialog.get('.rental-success .btn-primary')
      .trigger('click')

    await flushPromises()

    expect(dialog.element.open).toBe(false)
    expect(system.selectedSkateId.value).toBeNull()

    expect(createRental).toHaveBeenCalledOnce()

    expect(system.rentals.value).toEqual([createdRental])
    expect(system.availablePairs.value).toBe(3)
    expect(system.rentedPairs.value).toBe(1)

    // Weitere zulässige Ausleihen nach Schließen des Dialogs ermöglichen
    expect(wrapper.get(
      'button[aria-label="Schlittschuhe aus Bestand #1 ausleihen"]'
    ).element.disabled).toBe(false)
  })

  // Beim Öffnen eines neuen Ausleihdialogs vorherigen Rückgabecode zurücksetzen
  it('zeigt bei einer weiteren Ausleihe keinen veralteten Rückgabecode an', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    mockSuccessfulRental()

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')

    await dialog.get('.rental-success .btn-primary')
      .trigger('click')

    await flushPromises()

    // Weitere Ausleihe desselben Bestands vorbereiten
    await openRentalDialog(wrapper)

    expect(dialog.element.open).toBe(true)
    expect(dialog.get('h2').text()).toBe('Schlittschuhe ausleihen')

    expect(dialog.find('.rental-form').exists()).toBe(true)
    expect(dialog.find('.rental-success').exists()).toBe(false)
    expect(dialog.find('.return-code').exists()).toBe(false)

    expect(system.lastRentalCode.value).toBe('')
    expect(system.lastRentalSkateId.value).toBeNull()

    expect(dialog.get('.rental-form-details strong').text())
      .toBe('3')

    // Die zweite Ausleihe wurde noch nicht bestätigt
    expect(createRental).toHaveBeenCalledOnce()
    expect(system.rentals.value).toHaveLength(1)
  })

  // Abgelehnte Ausleihe innerhalb des geöffneten Dialogs behandeln
  it('zeigt bei einer fehlgeschlagenen Ausleihe eine Fehlermeldung im Dialog', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    getAllSkates.mockClear()
    getAllRentals.mockClear()
    getAllStorageLocations.mockClear()

    createRental.mockRejectedValue(
      new Error('Schlittschuhe aktuell nicht verfügbar.')
    )

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(createRental).toHaveBeenCalledOnce()

    // Dialog zur weiteren Bedienung geöffnet lassen
    expect(dialog.element.open).toBe(true)
    expect(dialog.find('.rental-form').exists()).toBe(true)

    expect(dialog.get('.rental-dialog-error').text())
      .toBe('Schlittschuhe aktuell nicht verfügbar.')

    expect(dialog.get('.rental-dialog-error').attributes('role'))
      .toBe('alert')

    expect(dialog.find('.return-code').exists()).toBe(false)
    expect(system.lastRentalCode.value).toBe('')
    expect(system.success.value).toBe('')

    // Keine erneuten Datenabrufe nach abgelehnter Ausleihe
    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllRentals).not.toHaveBeenCalled()
    expect(getAllStorageLocations).not.toHaveBeenCalled()

    expect(system.skates.value).toEqual(skates)
    expect(system.rentals.value).toEqual([])

    // Formular nach fehlgeschlagener Anfrage wieder freigeben
    expect(dialog.get('button[type="submit"]').element.disabled)
      .toBe(false)

    expect(dialog.get('.rental-form button[type="button"]').element.disabled)
      .toBe(false)
  })

  // Rückgabecode auch bei fehlgeschlagener Datenaktualisierung darstellen
  it.each([
    ['Bestandsdaten', 'Schlittschuhbestände konnten nicht geladen werden.'],
    ['Ausleihdaten', 'Ausleihen konnten nicht geladen werden.'],
  ])('zeigt den Rückgabecode trotz fehlgeschlagener Aktualisierung der %s', async (
    failedData,
    message,
  ) => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    mockSuccessfulRental()

    // Fehler nach erfolgreicher Speicherung simulieren
    if (failedData === 'Bestandsdaten') {
      getAllSkates.mockRejectedValue(new Error(message))
    } else {
      getAllRentals.mockRejectedValue(new Error(message))
    }

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')
    await flushPromises()

    expect(createRental).toHaveBeenCalledOnce()

    // Erfolgreiche Ausleihe trotz Ladefehler bestätigen
    expect(dialog.element.open).toBe(true)
    expect(dialog.get('h2').text()).toBe('Ausleihe erfolgreich')

    expect(dialog.get('.return-code').text())
      .toBe('ABCD-EFGH')

    expect(dialog.find('.rental-success').exists()).toBe(true)
    expect(dialog.find('button[type="submit"]').exists()).toBe(false)

    expect(dialog.get('.rental-dialog-error').text()).toBe(
      `Speichern erfolgreich, aber die Anzeige konnte nicht aktualisiert werden: ${message}`
    )

    // Rückgabecode weiterhin zum Kopieren bereitstellen
    expect(dialog.get('.rental-success .btn-secondary').element.disabled)
      .toBe(false)

    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')
    expect(system.storageLocations.value).toEqual(locations)
  })

  // Mehrfaches Ausleihen und Schließen während einer laufenden Anfrage verhindern
  it('verhindert weitere Ausleihaktionen während des Speichervorgangs', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    let resolveRental

    // Noch nicht abgeschlossene Ausleihanfrage simulieren
    createRental.mockImplementation(
      () => new Promise(resolve => {
        resolveRental = resolve
      })
    )

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')

    expect(createRental).toHaveBeenCalledOnce()

    expect(dialog.get('button[type="submit"]').element.disabled)
      .toBe(true)

    expect(dialog.get('button[type="submit"]').text())
      .toBe('Wird ausgeliehen …')

    expect(dialog.get('.rental-form button[type="button"]').element.disabled)
      .toBe(true)

    // Erneute Bestätigung während der laufenden Anfrage simulieren
    await dialog.get('form').trigger('submit')

    expect(createRental).toHaveBeenCalledOnce()

    // Abbruch über die Escape-Taste während der Speicherung verhindern
    const cancelEvent = new Event('cancel', {
      cancelable: true,
    })

    dialog.element.dispatchEvent(cancelEvent)

    expect(cancelEvent.defaultPrevented).toBe(true)
    expect(dialog.element.open).toBe(true)

    // Weitere Bestandsaktionen während der Ausleihe verhindern
    for (const button of wrapper.findAll('.table-actions button')) {
      expect(button.element.disabled).toBe(true)
    }

    expect(createSkate).not.toHaveBeenCalled()
    expect(updateSkateQuantity).not.toHaveBeenCalled()
    expect(updateSkateStorage).not.toHaveBeenCalled()

    // API-Anfrage erfolgreich abschließen
    getAllSkates.mockResolvedValue(skatesAfterRental)
    getAllRentals.mockResolvedValue([createdRental])

    resolveRental(createdRental)

    await flushPromises()

    expect(createRental).toHaveBeenCalledOnce()

    expect(dialog.find('.rental-success').exists()).toBe(true)
    expect(dialog.get('.return-code').text()).toBe('ABCD-EFGH')

    expect(system.availablePairs.value).toBe(3)
    expect(system.rentedPairs.value).toBe(1)

    // Schließen des Dialogs nach abgeschlossener Ausleihe wieder ermöglichen
    expect(dialog.get('.rental-success .btn-primary').element.disabled)
      .toBe(false)
  })

  // Kopieraktion aus dem Erfolgsdialog an die Zwischenablage weiterleiten
  it('kopiert den Rückgabecode über den Erfolgsdialog', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)

    vi.stubGlobal('navigator', {
      clipboard: {
        writeText,
      },
    })

    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    mockSuccessfulRental()

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')
    await flushPromises()

    await dialog.get('.rental-success .btn-secondary')
      .trigger('click')

    await flushPromises()

    expect(writeText).toHaveBeenCalledOnce()
    expect(writeText).toHaveBeenCalledWith('ABCD-EFGH')

    expect(system.success.value).toBe('Rückgabecode kopiert!')
    expect(system.error.value).toBe('')

    // Erfolgsdialog und Rückgabecode nach dem Kopieren erhalten
    expect(dialog.element.open).toBe(true)
    expect(dialog.get('.return-code').text()).toBe('ABCD-EFGH')

    expect(createRental).toHaveBeenCalledOnce()
  })

  // Druckaktion aus dem Erfolgsdialog an die Browser-Druckfunktion weiterleiten
  it('druckt den Ausleihbeleg über den Erfolgsdialog', async () => {
    const print = vi.fn()

    vi.stubGlobal('print', print)

    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    mockSuccessfulRental()

    const dialog = await openRentalDialog(wrapper)

    // Vor erfolgreicher Ausleihe keine Druckaktion anbieten
    expect(dialog.text()).not.toContain('Beleg drucken')
    expect(print).not.toHaveBeenCalled()

    // Ausleihe erfolgreich abschließen
    await dialog.get('form').trigger('submit')
    await flushPromises()

    const printButton = dialog.findAll('.rental-success button')
      .find(button => button.text().includes('Beleg drucken'))

    expect(printButton).toBeDefined()

    // Druckbeleg mit korrektem Rückgabecode bereitstellen
    const receipt = document.body.querySelector('.rental-print-receipt')

    expect(receipt).not.toBeNull()
    expect(receipt.textContent).toContain('Bestand: #1')
    expect(receipt.textContent).toContain('ABCD-EFGH')

    // Browser-Druckfunktion über den Button auslösen
    await printButton.trigger('click')

    expect(print).toHaveBeenCalledOnce()

    // Erfolgsdialog und Rückgabecode nach dem Drucken erhalten
    expect(dialog.element.open).toBe(true)
    expect(dialog.get('.return-code').text()).toBe('ABCD-EFGH')
    expect(system.lastRentalCode.value).toBe('ABCD-EFGH')

    // Druckaktion darf keine erneute Ausleihe auslösen
    expect(createRental).toHaveBeenCalledOnce()
    expect(system.availablePairs.value).toBe(3)
    expect(system.rentedPairs.value).toBe(1)

    // Druckbeleg beim Schließen des Erfolgsdialogs entfernen
    await dialog.get('.rental-success .btn-primary')
      .trigger('click')

    await flushPromises()

    expect(dialog.element.open).toBe(false)

    expect(document.body.querySelector('.rental-print-receipt'))
      .toBeNull()
  })

  // Begonnene Bestandserfassung während einer Ausleihe unverändert erhalten
  it('behält die Daten des Erfassungsformulars während einer Ausleihe bei', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await fillSkateForm(wrapper)

    mockSuccessfulRental()

    const dialog = await openRentalDialog(wrapper)

    await dialog.get('form').trigger('submit')
    await flushPromises()

    await dialog.get('.rental-success .btn-primary')
      .trigger('click')

    await flushPromises()

    // Begonnene Bestandserfassung vollständig erhalten
    expect(wrapper.get('#type').element.value).toBe('Eishockey')
    expect(wrapper.get('#category').element.value).toBe('Herren')
    expect(wrapper.get('#color').element.value).toBe('Rot')
    expect(wrapper.get('#size').element.value).toBe('42')
    expect(wrapper.get('#quantity').element.value).toBe('3')
    expect(wrapper.get('#storage-location').element.value).toBe('A1.2')

    expect(system.selectedStorageLocation.value).toBe('A1.2')
    expect(system.selectingStorageLocation.value).toBe(false)

    // Ausschließlich die Ausleihe speichern
    expect(createRental).toHaveBeenCalledOnce()
    expect(createSkate).not.toHaveBeenCalled()

    expect(system.availablePairs.value).toBe(3)
    expect(system.rentedPairs.value).toBe(1)
  })

  // Über die Kennzahl ausgeliehener Paare zur Ausleihübersicht navigieren
  it('öffnet über die Kennzahl Ausgeliehen die Ausleihübersicht', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    const rentalStat = wrapper.findAll('.stat-card')
      .find(card => card.get('span').text() === 'Ausgeliehen')

    expect(rentalStat).toBeDefined()
    expect(rentalStat.element.disabled).toBe(false)

    await rentalStat.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/rentals')
    expect(router.currentRoute.value.name).toBe('ausleihe')

    // Navigation darf keine Ausleihe auslösen
    expect(createRental).not.toHaveBeenCalled()
  })

  // Ausgewählten Bestand im Löschdialog vollständig darstellen
  it('öffnet den Löschdialog für den ausgewählten Schlittschuhbestand', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    const dialog = await openDeleteDialog(wrapper)

    expect(dialog.element.open).toBe(true)

    expect(dialog.get('h2').text())
      .toBe('Schlittschuhe löschen?')

    const details = dialog.get('.delete-skate-details')

    expect(details.text()).toContain('Bestand #1')
    expect(details.text()).toContain('Eiskunstlauf')
    expect(details.text()).toContain('Damen')
    expect(details.text()).toContain('Weiß')
    expect(details.text()).toContain('Größe: 38')
    expect(details.text()).toContain('Regalfach: A1.1')
    expect(details.text()).toContain('Gesamtbestand: 4')

    expect(dialog.get('.delete-dialog-warning').text())
      .toContain('Die Löschung kann nicht rückgängig gemacht werden.')

    expect(dialog.get('.btn-danger').element.disabled)
      .toBe(false)

    expect(dialog.get('.btn-secondary').attributes('autofocus'))
      .toBeDefined()

    // Öffnen des Dialogs darf noch keine Löschung auslösen
    expect(deleteSkate).not.toHaveBeenCalled()
    expect(system.skates.value).toEqual(skates)
  })

  // Abbruch des Löschdialogs ohne Veränderung der Anwendungsdaten prüfen
  it('bricht eine Bestandslöschung ohne Datenänderung ab', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    const dialog = await openDeleteDialog(wrapper)

    await dialog.get('.btn-secondary').trigger('click')
    await flushPromises()

    expect(dialog.element.open).toBe(false)

    expect(dialog.find('.delete-skate-details').exists())
      .toBe(false)

    expect(deleteSkate).not.toHaveBeenCalled()

    expect(system.skates.value).toEqual(skates)
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.totalPairs.value).toBe(4)
    expect(system.availablePairs.value).toBe(4)

    // Erneutes Öffnen des Dialogs muss weiterhin möglich sein
    await openDeleteDialog(wrapper)

    expect(dialog.element.open).toBe(true)
    expect(deleteSkate).not.toHaveBeenCalled()
  })

  // Erfolgreiche Löschung und Aktualisierung der Benutzeroberfläche prüfen
  it('löscht einen Bestand und aktualisiert Kennzahlen sowie Lagerkapazität', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    const updatedLocations = locations.map(location =>
      location.code === 'A1.1'
        ? { ...location, occupiedPairs: 0, freeCapacity: 10 }
        : location
    )

    deleteSkate.mockResolvedValue(null)
    getAllSkates.mockResolvedValue([])
    getAllStorageLocations.mockResolvedValue(updatedLocations)

    const dialog = await openDeleteDialog(wrapper)

    await dialog.get('.btn-danger').trigger('click')
    await flushPromises()

    expect(deleteSkate).toHaveBeenCalledOnce()
    expect(deleteSkate).toHaveBeenCalledWith(1)

    expect(dialog.element.open).toBe(false)

    expect(wrapper.findAll('tbody tr')).toHaveLength(0)

    expect(wrapper.get('#bestand').text())
      .toContain('Keine Schlittschuhe vorhanden.')

    const stats = wrapper.findAll('.stat-card strong')

    expect(stats.map(stat => stat.text())).toEqual([
      '0',
      '0',
      '0',
    ])

    expect(system.storageLocations.value)
      .toEqual(updatedLocations)

    expect(system.success.value)
      .toBe('Bestand #1 erfolgreich gelöscht!')

    expect(system.error.value).toBe('')
  })

  // Fehlgeschlagene Löschung innerhalb des geöffneten Dialogs melden
  it('zeigt bei einer fehlgeschlagenen Löschung eine Fehlermeldung im Dialog', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    const message =
      'Schlittschuhe können nur gelöscht werden, wenn alle Paare verfügbar sind.'

    deleteSkate.mockRejectedValue(new Error(message))

    const dialog = await openDeleteDialog(wrapper)

    await dialog.get('.btn-danger').trigger('click')
    await flushPromises()

    expect(deleteSkate).toHaveBeenCalledOnce()
    expect(dialog.element.open).toBe(true)

    expect(dialog.get('.delete-dialog-error').text())
      .toBe(message)

    expect(dialog.get('.delete-dialog-error').attributes('role'))
      .toBe('alert')

    // Bestand und Lagerkapazität müssen unverändert bleiben
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(system.skates.value).toEqual(skates)
    expect(system.storageLocations.value).toEqual(locations)

    expect(system.success.value).toBe('')

    // Weitere Benutzerinteraktionen nach Abschluss der Anfrage ermöglichen
    expect(dialog.get('.btn-danger').element.disabled)
      .toBe(false)

    expect(dialog.get('.btn-secondary').element.disabled)
      .toBe(false)
  })

  // Mehrfachanfragen und vorzeitiges Schließen während einer Löschung verhindern
  it('verhindert weitere Aktionen während einer laufenden Bestandslöschung', async () => {
    const wrapper = mountSkatesView()

    await system.loadAll()
    await wrapper.vm.$nextTick()

    let resolveDeletion

    // Noch nicht abgeschlossene Löschanfrage simulieren
    deleteSkate.mockImplementation(
      () => new Promise(resolve => {
        resolveDeletion = resolve
      })
    )

    const dialog = await openDeleteDialog(wrapper)

    await dialog.get('.btn-danger').trigger('click')

    expect(deleteSkate).toHaveBeenCalledOnce()

    expect(dialog.get('.btn-danger').element.disabled)
      .toBe(true)

    expect(dialog.get('.btn-danger').text())
      .toBe('Wird gelöscht …')

    expect(dialog.get('.btn-secondary').element.disabled)
      .toBe(true)

    // Erneute Bestätigung und Abbruch während der Anfrage versuchen
    await dialog.get('.btn-danger').trigger('click')
    await dialog.get('.btn-secondary').trigger('click')

    expect(deleteSkate).toHaveBeenCalledOnce()
    expect(dialog.element.open).toBe(true)

    // Schließen über die Escape-Taste verhindern
    const cancelEvent = new Event('cancel', {
      cancelable: true,
    })

    dialog.element.dispatchEvent(cancelEvent)

    expect(cancelEvent.defaultPrevented).toBe(true)

    // Weitere Bestandsaktionen müssen ebenfalls deaktiviert sein
    for (const button of wrapper.findAll('.table-actions button')) {
      expect(button.element.disabled).toBe(true)
    }

    expect(createSkate).not.toHaveBeenCalled()
    expect(createRental).not.toHaveBeenCalled()
    expect(updateSkateQuantity).not.toHaveBeenCalled()
    expect(updateSkateStorage).not.toHaveBeenCalled()

    // Löschanfrage erfolgreich abschließen
    getAllSkates.mockResolvedValue([])
    resolveDeletion(null)

    await flushPromises()

    expect(deleteSkate).toHaveBeenCalledOnce()
    expect(dialog.element.open).toBe(false)
    expect(system.skates.value).toEqual([])
  })

  // Navigation während einer laufenden Bestandsänderung verhindern
  it('verhindert einen Seitenwechsel während einer Bestandsänderung', async () => {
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

    await system.loadAll()
    await flushPromises()

    let resolveUpdate

    // Noch nicht abgeschlossene Bestandsänderung simulieren
    updateSkateQuantity.mockImplementation(
      () => new Promise(resolve => {
        resolveUpdate = resolve
      })
    )

    await wrapper.get(
      'button[aria-label="Bestand #1 erhöhen"]'
    ).trigger('click')

    expect(updateSkateQuantity).toHaveBeenCalledOnce()

    // Seitenwechsel während der Speicherung versuchen
    await router.push('/rentals')

    expect(router.currentRoute.value.path).toBe('/skates')

    // Aktualisierte Bestandsdaten bereitstellen
    const updatedSkate = {
      ...skates[0],
      totalQuantity: 5,
      availableQuantity: 5,
    }

    getAllSkates.mockResolvedValue([updatedSkate])

    getAllStorageLocations.mockResolvedValue([
      {
        ...locations[0],
        occupiedPairs: 5,
        freeCapacity: 5,
      },
      locations[1],
    ])

    resolveUpdate(updatedSkate)

    await flushPromises()

    expect(system.skates.value).toEqual([updatedSkate])

    // Navigation nach abgeschlossener Speicherung wieder ermöglichen
    await router.push('/rentals')

    expect(router.currentRoute.value.path).toBe('/rentals')
  })
})