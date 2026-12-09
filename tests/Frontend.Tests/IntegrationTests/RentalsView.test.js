import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { effectScope } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import RentalsView from '../../../frontend/src/views/RentalsView.vue'
import {
  createRentalSystem,
  rentalSystemKey,
} from '../../../frontend/src/composables/useRentalSystem.js'
import { getAllSkates } from '../../../frontend/src/services/skateApi.js'
import {
  getAllRentals,
  returnSkate,
} from '../../../frontend/src/services/rentalApi.js'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// API-Aufrufe durch Mock-Funktionen ersetzen
vi.mock('../../../frontend/src/services/skateApi.js', () => ({
  getAllSkates: vi.fn(),
  deleteSkate: vi.fn(),
}))

vi.mock('../../../frontend/src/services/rentalApi.js', () => ({
  getAllRentals: vi.fn(),
  returnSkate: vi.fn(),
}))

// Testdaten für aktive Ausleihen unterschiedlicher Bestände
const rentals = [
  {
    id: 11,
    skateId: 6,
    type: 'Eishockey',
    category: 'Damen',
    color: 'Rot',
    size: 32,
    rentedAt: '2026-12-03T14:30:00Z',
    returnCode: 'ABCD-EFGH',
  },
  {
    id: 10,
    skateId: 3,
    type: 'Eiskunstlauf',
    category: 'Herren',
    color: 'Schwarz',
    size: 45,
    rentedAt: '2026-12-03T14:20:00Z',
    returnCode: 'JKLM-NPQR',
  },
  {
    id: 9,
    skateId: 6,
    type: 'Eishockey',
    category: 'Damen',
    color: 'Rot',
    size: 32,
    rentedAt: '2026-12-03T14:10:00Z',
    returnCode: 'STUV-WXYZ',
  },
]

// Erwartete API-Antwort nach erfolgreicher Rückgabe
const returnedSkate = {
  skateId: 6,
  type: 'Eishockey',
  category: 'Damen',
  color: 'Rot',
  size: 32,
  storageLocation: 'A3.1',
}

// Aktualisierter Bestand nach erfolgreicher Rückgabe
const skatesAfterReturn = [
  {
    id: 6,
    type: 'Eishockey',
    category: 'Damen',
    color: 'Rot',
    size: 32,
    totalQuantity: 2,
    availableQuantity: 1,
    storageLocation: 'A3.1',
  },
  {
    id: 3,
    type: 'Eiskunstlauf',
    category: 'Herren',
    color: 'Schwarz',
    size: 45,
    totalQuantity: 1,
    availableQuantity: 0,
    storageLocation: 'A3.3',
  },
]

let system
let scope

// Isolierten Anwendungszustand vor jedem Test initialisieren
beforeEach(() => {
  getAllSkates.mockResolvedValue([])
  getAllRentals.mockResolvedValue(rentals)

  scope = effectScope()
  system = scope.run(() => createRentalSystem())
  system.rentals.value = rentals
})

// Reaktive Seiteneffekte und Mock-Funktionen nach jedem Test zurücksetzen
afterEach(() => {
  scope?.stop()
  scope = undefined

  vi.resetAllMocks()
})

// Zentralen Anwendungszustand für die Ausleihansicht bereitstellen
function mountRentalsView() {
  const wrapper = mount(RentalsView, {
    global: {
      provide: {
        [rentalSystemKey]: system,
      },
    },
  })

  // Native Dialogmethoden für die Testumgebung simulieren
  const dialog = wrapper.get('.return-success-dialog').element

  dialog.showModal = vi.fn(() => {
    dialog.setAttribute('open', '')
  })

  dialog.close = vi.fn(() => {
    if (!dialog.open) return

    dialog.removeAttribute('open')
    dialog.dispatchEvent(new Event('close'))
  })

  return wrapper
}

describe('RentalsView', () => {
  // Aktive Ausleihen aus dem zentralen Anwendungszustand darstellen
  it('zeigt die aktiven Ausleihen und die Ergebnisanzahl an', () => {
    const wrapper = mountRentalsView()

    expect(wrapper.get('h1').text()).toBe('Ausleihe & Rückgabe')
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)

    expect(wrapper.get('.search-result-count').text())
      .toBe('3 von 3 aktiven Ausleihen')
  })

  // Aktive Ausleihen anhand der Ausleih-ID oder Bestands-ID filtern
  it('filtert nach Ausleih-ID und Bestands-ID', async () => {
    const wrapper = mountRentalsView()
    const search = wrapper.get('#rental-search')

    await search.setValue('11')

    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    expect(wrapper.get('tbody').text()).toContain('ABCD-EFGH')

    // Mehrere Ausleihen desselben Bestands finden
    await search.setValue('6')

    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.get('tbody').text()).toContain('ABCD-EFGH')
    expect(wrapper.get('tbody').text()).toContain('STUV-WXYZ')
    expect(wrapper.get('tbody').text()).not.toContain('JKLM-NPQR')

    expect(wrapper.get('.search-result-count').text())
      .toBe('2 von 3 aktiven Ausleihen')
  })

  // Buchstaben und Sonderzeichen aus der Sucheingabe entfernen
  it('beschränkt die Sucheingabe auf Ziffern', async () => {
    const wrapper = mountRentalsView()
    const search = wrapper.get('#rental-search')

    await search.setValue('#+abc6,-')

    expect(search.element.value).toBe('6')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)

    // IDs nicht künstlich auf einen Höchstwert begrenzen
    await search.setValue('12345')

    expect(search.element.value).toBe('12345')
  })

  // Verständlichen Hinweis bei fehlenden Suchergebnissen anzeigen
  it('zeigt einen Hinweis bei fehlenden Suchergebnissen', async () => {
    const wrapper = mountRentalsView()

    await wrapper.get('#rental-search').setValue('99999')

    expect(wrapper.findAll('tbody tr')).toHaveLength(0)

    expect(wrapper.get('.empty-message').text())
      .toBe('Keine passenden Ausleihen gefunden.')

    expect(wrapper.get('.search-result-count').text())
      .toBe('0 von 3 aktiven Ausleihen')
  })

  // Suchfeld zurücksetzen und vollständige Ausleihliste wiederherstellen
  it('setzt die Ausleihsuche zurück', async () => {
    const wrapper = mountRentalsView()
    const search = wrapper.get('#rental-search')

    const resetButton = wrapper.findAll('button')
      .find(button => button.text() === 'Zurücksetzen')

    expect(resetButton.element.disabled).toBe(true)

    await search.setValue('6')

    expect(resetButton.element.disabled).toBe(false)
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)

    await resetButton.trigger('click')

    expect(search.element.value).toBe('')
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    expect(resetButton.element.disabled).toBe(true)

    expect(wrapper.get('.search-result-count').text())
      .toBe('3 von 3 aktiven Ausleihen')
  })

  // Rückgabe durchführen und aktualisierte Ausleihliste sowie Bestätigung prüfen
  it('führt eine Rückgabe erfolgreich durch und zeigt die Rückgabebestätigung', async () => {
    const wrapper = mountRentalsView()

    system.skates.value = skatesAfterReturn.map(skate => ({
      ...skate,
      availableQuantity: 0,
    }))

    // Aktualisierte API-Daten nach erfolgreicher Rückgabe vorbereiten
    returnSkate.mockResolvedValue(returnedSkate)
    getAllSkates.mockResolvedValue(skatesAfterReturn)
    getAllRentals.mockResolvedValue(
      rentals.filter(rental => rental.id !== 11)
    )

    const input = wrapper.get('#return-code')
    const dialog = wrapper.get('.return-success-dialog')

    expect(dialog.element.open).toBe(false)

    // Rückgabecode eingeben und Rückgabe auslösen
    await input.setValue('abcdefgh')

    expect(input.element.value).toBe('ABCD-EFGH')

    await wrapper.get('.return-form').trigger('submit')
    await flushPromises()

    expect(returnSkate).toHaveBeenCalledOnce()
    expect(returnSkate).toHaveBeenCalledWith({
      returnCode: 'ABCD-EFGH',
    })

    expect(getAllSkates).toHaveBeenCalledOnce()
    expect(getAllRentals).toHaveBeenCalledOnce()

    // Formular nach erfolgreicher Rückgabe zurücksetzen
    expect(input.element.value).toBe('')
    expect(wrapper.get('.return-form button[type="submit"]').element.disabled)
      .toBe(true)

    // Abgeschlossene Ausleihe aus der Tabelle entfernen
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.get('tbody').text()).not.toContain('ABCD-EFGH')
    expect(wrapper.get('tbody').text()).toContain('JKLM-NPQR')
    expect(wrapper.get('tbody').text()).toContain('STUV-WXYZ')

    expect(wrapper.get('.search-result-count').text())
      .toBe('2 von 2 aktiven Ausleihen')

    expect(system.availablePairs.value).toBe(1)
    expect(system.rentedPairs.value).toBe(2)

    // Rückgabebestätigung mit aktuellem Regalfach anzeigen
    expect(dialog.element.open).toBe(true)
    expect(dialog.get('.return-location-display strong').text())
      .toBe('A3.1')

    expect(dialog.get('.return-skate-details').text())
      .toContain('Bestand #6')

    expect(system.completedReturn.value).toEqual(returnedSkate)

    // Rückgabebestätigung schließen
    await dialog.get('button').trigger('click')
    await flushPromises()

    expect(dialog.element.open).toBe(false)
    expect(system.completedReturn.value).toBeNull()

    // Schließen darf keine weitere Rückgabe auslösen
    expect(returnSkate).toHaveBeenCalledOnce()
  })

  // Fehlgeschlagene Rückgabe behandeln und eingegebenen Rückgabecode erhalten
  it('behält den Rückgabecode bei einer fehlgeschlagenen Rückgabe bei', async () => {
    const wrapper = mountRentalsView()

    const message =
      'Kein aktiver Ausleihvorgang mit diesem Rückgabecode gefunden.'

    returnSkate.mockRejectedValue(new Error(message))

    const input = wrapper.get('#return-code')

    await input.setValue('AAAA-BBBB')

    await wrapper.get('.return-form').trigger('submit')
    await flushPromises()

    expect(returnSkate).toHaveBeenCalledOnce()
    expect(returnSkate).toHaveBeenCalledWith({
      returnCode: 'AAAA-BBBB',
    })

    // Fehler im zentralen Anwendungszustand bereitstellen
    expect(system.error.value).toBe(message)
    expect(system.success.value).toBe('')
    expect(system.completedReturn.value).toBeNull()

    // Eingabe nach fehlgeschlagener Rückgabe erhalten
    expect(input.element.value).toBe('AAAA-BBBB')
    expect(input.element.disabled).toBe(false)

    expect(wrapper.get('.return-form button[type="submit"]').element.disabled)
      .toBe(false)

    // Keine Rückgabebestätigung und keine Änderung der Ausleihliste
    expect(wrapper.get('.return-success-dialog').element.open)
      .toBe(false)

    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    expect(system.rentals.value).toEqual(rentals)

    expect(getAllSkates).not.toHaveBeenCalled()
    expect(getAllRentals).not.toHaveBeenCalled()
  })

  // Navigation während einer laufenden Rückgabe verhindern
  it('verhindert einen Seitenwechsel während einer Rückgabe', async () => {
    // Router ohne Veränderung der tatsächlichen Browser-Historie erstellen
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/rentals',
          name: 'ausleihe',
          component: RentalsView,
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

    await router.push('/rentals')
    await router.isReady()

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

    // Native Dialogmethoden für die Testumgebung simulieren
    const dialog = wrapper.get('.return-success-dialog').element

    dialog.showModal = vi.fn(() => {
      dialog.setAttribute('open', '')
    })

    dialog.close = vi.fn(() => {
      dialog.removeAttribute('open')
      dialog.dispatchEvent(new Event('close'))
    })

    let resolveReturn

    // Noch nicht abgeschlossene Rückgabe simulieren
    returnSkate.mockImplementation(
      () => new Promise(resolve => {
        resolveReturn = resolve
      })
    )

    await wrapper.get('#return-code').setValue('ABCD-EFGH')
    await wrapper.get('.return-form').trigger('submit')

    expect(returnSkate).toHaveBeenCalledOnce()

    // Seitenwechsel während der Rückgabe versuchen
    await router.push('/skates')

    expect(router.currentRoute.value.path).toBe('/rentals')

    // Rückgabe abschließen und aktualisierte Daten bereitstellen
    getAllSkates.mockResolvedValue(skatesAfterReturn)

    getAllRentals.mockResolvedValue(
      rentals.filter(rental => rental.id !== 11)
    )

    resolveReturn(returnedSkate)

    await flushPromises()

    expect(dialog.open).toBe(true)
    expect(system.completedReturn.value).toEqual(returnedSkate)

    // Rückgabebestätigung abschließen
    await wrapper.get('.return-success-dialog button').trigger('click')
    await flushPromises()

    expect(system.completedReturn.value).toBeNull()

    // Navigation nach abgeschlossener Rückgabe wieder ermöglichen
    await router.push('/skates')

    expect(router.currentRoute.value.path).toBe('/skates')
  })
})