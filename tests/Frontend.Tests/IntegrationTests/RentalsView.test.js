import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import { effectScope } from 'vue'
import RentalsView from '../../../frontend/src/views/RentalsView.vue'
import {
  createRentalSystem,
  rentalSystemKey,
} from '../../../frontend/src/composables/useRentalSystem.js'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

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

let system
let scope

// Isolierten Anwendungszustand vor jedem Test initialisieren
beforeEach(() => {
  scope = effectScope()
  system = scope.run(() => createRentalSystem())
  system.rentals.value = rentals
})

// Reaktive Seiteneffekte nach jedem Test beenden
afterEach(() => {
  scope?.stop()
  scope = undefined
})

// Zentralen Anwendungszustand für die Ausleihansicht bereitstellen
function mountRentalsView() {
  return mount(RentalsView, {
    global: {
      provide: {
        [rentalSystemKey]: system,
      },
    },
  })
}

describe('RentalsView', () => {
  // Aktive Ausleihen aus dem zentralen Anwendungszustand darstellen
  it('zeigt die aktiven Ausleihen und die Ergebnisanzahl an', () => {
    const wrapper = mountRentalsView()

    expect(wrapper.get('h1').text()).toBe('Ausleihe')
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
})