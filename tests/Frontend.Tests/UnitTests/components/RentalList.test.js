import { afterEach, describe, expect, it } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import RentalList from '../../../../frontend/src/features/rentals/RentalList.vue'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// Testdaten für unterschiedliche aktive Schlittschuhausleihen
const rentals = [
  {
    id: 11,
    skateId: 6,
    type: 'Eishockey',
    category: 'Damen',
    color: 'Rot',
    size: 32,
    rentedAt: '2026-11-20T20:51:00Z',
    returnCode: 'ABCD-EFGH',
  },
  {
    id: 10,
    skateId: 3,
    type: 'Eiskunstlauf',
    category: 'Herren',
    color: 'Schwarz',
    size: 45,
    rentedAt: '2026-11-20T20:30:00Z',
    returnCode: 'JKLM-NPQR',
  },
  {
    id: 9,
    skateId: 6,
    type: 'Eishockey',
    category: 'Damen',
    color: 'Rot',
    size: 32,
    rentedAt: '2026-11-20T20:15:00Z',
    returnCode: 'STUV-WXYZ',
  },
]

describe('RentalList', () => {
  // Hinweis anzeigen, wenn keine aktiven Ausleihen vorhanden sind
  it('zeigt einen Hinweis bei leerer Ausleihliste', () => {
    const wrapper = mount(RentalList, {
      props: {
        rentals: [],
      },
    })

    expect(wrapper.get('.empty-message').text())
      .toBe('Aktuell sind keine Schlittschuhe ausgeliehen.')

    expect(wrapper.find('.data-table').exists()).toBe(false)
  })

  // Fehlende Suchergebnisse von einer leeren Ausleihliste unterscheiden
  it('zeigt einen Hinweis bei fehlenden Suchergebnissen', () => {
    const wrapper = mount(RentalList, {
      props: {
        rentals: [],
        isFiltered: true,
      },
    })

    expect(wrapper.get('.empty-message').text())
      .toBe('Keine passenden Ausleihen gefunden.')

    expect(wrapper.find('.data-table').exists()).toBe(false)
  })

  // Sämtliche Spalten der Ausleihtabelle darstellen
  it('zeigt die vollständigen Tabellenüberschriften', () => {
    const wrapper = mount(RentalList, {
      props: { rentals },
    })

    const headers = wrapper.findAll('thead th')
      .map(header => header.text())

    expect(headers).toEqual([
      'Ausleih #',
      'Bestand #',
      'Typ',
      'Kategorie',
      'Größe',
      'Farbe',
      'Datum / Uhrzeit',
      'Rückgabecode',
    ])
  })

  // Ausleihdaten einschließlich Modellinformationen vollständig darstellen
  it('zeigt die vollständigen Daten einer aktiven Ausleihe', () => {
    const wrapper = mount(RentalList, {
      props: {
        rentals: [rentals[0]],
      },
    })

    const cells = wrapper.get('tbody tr').findAll('td')

    expect(cells).toHaveLength(8)

    expect(cells.slice(0, 6).map(cell => cell.text()))
      .toEqual([
        '#11',
        '#6',
        'Eishockey',
        'Damen',
        '32',
        'Rot',
      ])

    expect(cells[6].text()).toContain('20.11.2026')
    expect(cells[6].text()).toContain('21:51')

    expect(cells[7].get('.return-code').text())
      .toBe('ABCD-EFGH')
  })

  // Mehrere Ausleihen desselben Bestands getrennt darstellen
  it('zeigt mehrere aktive Ausleihen desselben Bestands an', () => {
    const wrapper = mount(RentalList, {
      props: { rentals },
    })

    const rows = wrapper.findAll('tbody tr')

    expect(rows).toHaveLength(3)

    const matchingRows = rows.filter(row =>
      row.findAll('td')[1].text() === '#6'
    )

    expect(matchingRows).toHaveLength(2)

    expect(
      matchingRows.map(row => row.get('.return-code').text())
    ).toEqual([
      'ABCD-EFGH',
      'STUV-WXYZ',
    ])
  })

  // Vom Backend vorgegebene Reihenfolge unverändert darstellen
  it('behält die Reihenfolge der übergebenen Ausleihen bei', () => {
    const wrapper = mount(RentalList, {
      props: { rentals },
    })

    const displayedIds = wrapper.findAll('tbody tr')
      .map(row => row.findAll('td')[0].text())

    expect(displayedIds).toEqual([
      '#11',
      '#10',
      '#9',
    ])
  })

  // UTC-Zeitstempel unter Berücksichtigung der deutschen Ortszeit formatieren
  it.each([
    ['2026-01-15T12:30:00Z', '15.01.2026', '13:30'],
    ['2026-07-15T12:30:00Z', '15.07.2026', '14:30'],
    ['2026-07-15T23:30:00Z', '16.07.2026', '01:30'],
  ])('formatiert den UTC-Zeitstempel %s korrekt', (
    rentedAt,
    expectedDate,
    expectedTime,
  ) => {
    const wrapper = mount(RentalList, {
      props: {
        rentals: [{
          ...rentals[0],
          rentedAt,
        }],
      },
    })

    const dateCell = wrapper.get('tbody tr')
      .findAll('td')[6]

    expect(dateCell.text()).toContain(expectedDate)
    expect(dateCell.text()).toContain(expectedTime)
    expect(dateCell.text()).toContain('Uhr')
  })

  // Gefilterte Ausleihen ohne unnötige Leerstandsmeldung darstellen
  it('zeigt vorhandene Suchergebnisse korrekt an', () => {
    const wrapper = mount(RentalList, {
      props: {
        rentals: [rentals[1]],
        isFiltered: true,
      },
    })

    expect(wrapper.findAll('tbody tr')).toHaveLength(1)

    expect(wrapper.get('tbody tr').findAll('td')[0].text())
      .toBe('#10')

    expect(wrapper.get('.return-code').text())
      .toBe('JKLM-NPQR')

    expect(wrapper.find('.empty-message').exists()).toBe(false)
  })

  // Ausleihliste bei geänderten Anwendungsdaten reaktiv aktualisieren
  it('aktualisiert die Ausleihliste bei geänderten Daten', async () => {
    const wrapper = mount(RentalList, {
      props: {
        rentals: [],
      },
    })

    expect(wrapper.find('.data-table').exists()).toBe(false)

    // Neu geladene Ausleihen darstellen
    await wrapper.setProps({
      rentals,
    })

    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    expect(wrapper.find('.empty-message').exists()).toBe(false)

    // Gefilterte Ausleihliste darstellen
    await wrapper.setProps({
      rentals: [rentals[0]],
      isFiltered: true,
    })

    expect(wrapper.findAll('tbody tr')).toHaveLength(1)

    // Fehlende Suchergebnisse darstellen
    await wrapper.setProps({
      rentals: [],
    })

    expect(wrapper.find('.data-table').exists()).toBe(false)

    expect(wrapper.get('.empty-message').text())
      .toBe('Keine passenden Ausleihen gefunden.')

    // Ungefilterten Leerzustand wiederherstellen
    await wrapper.setProps({
      isFiltered: false,
    })

    expect(wrapper.get('.empty-message').text())
      .toBe('Aktuell sind keine Schlittschuhe ausgeliehen.')
  })
})