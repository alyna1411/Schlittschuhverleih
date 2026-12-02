import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import SkateList from '../../../../frontend/src/features/skates/SkateList.vue'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// Testdaten für unterschiedliche Schlittschuhmodelle
const skates = [
  {
    id: 1,
    type: 'Eiskunstlauf',
    category: 'Damen',
    color: 'Weiß',
    size: 38,
    totalQuantity: 5,
    availableQuantity: 5,
    storageLocation: 'A1.1',
  },
  {
    id: 2,
    type: 'Eishockey',
    category: 'Herren',
    color: 'Rot',
    size: 42,
    totalQuantity: 2,
    availableQuantity: 2,
    storageLocation: 'B1.1',
  },
  {
    id: 3,
    type: 'Eiskunstlauf',
    category: 'Kinder',
    color: 'Schwarz',
    size: 30,
    totalQuantity: 3,
    availableQuantity: 3,
    storageLocation: 'C1.1',
  },
  {
    id: 4,
    type: 'Freizeit',
    category: 'Unisex',
    color: 'Blau',
    size: 40,
    totalQuantity: 4,
    availableQuantity: 4,
    storageLocation: 'C1.2',
  },
]

// Angezeigte Bestands-IDs in aktueller Tabellenreihenfolge ermitteln
function getDisplayedIds(wrapper) {
  return wrapper.findAll('tbody tr')
    .map(row => row.findAll('td')[1].text())
}

describe('SkateList', () => {
  // Hinweis bei leerem Schlittschuhbestand anzeigen
  it('zeigt einen Hinweis, wenn kein Bestand vorhanden ist', () => {
    const wrapper = mount(SkateList, {
      props: { skates: [] },
    })

    expect(wrapper.text()).toContain('Keine Schlittschuhe vorhanden.')
    expect(wrapper.find('.data-table').exists()).toBe(false)
    expect(wrapper.find('.inventory-filters').exists()).toBe(false)
  })

  // Vorhandene Bestandsdaten vollständig darstellen
  it('zeigt die vorhandenen Schlittschuhbestände an', () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    expect(wrapper.findAll('tbody tr')).toHaveLength(4)

    const row = wrapper.findAll('tbody tr')
      .find(row => row.findAll('td')[1].text() === '#1')

    const cells = row.findAll('td')

    expect(cells.slice(1, 8).map(cell => cell.text())).toEqual([
      '#1',
      'Eiskunstlauf',
      'Damen',
      '38',
      'Weiß',
      '5',
      '5',
    ])

    // Regalfachcode unabhängig von der Bearbeitungsschaltfläche prüfen
    expect(cells[8].get('span').text()).toBe('A1.1')

    expect(wrapper.get('.inventory-filter-count').text())
      .toBe('4 von 4 Einträgen')
  })

  // Passende Produktbilder anhand der Modellkombination anzeigen
  it('zeigt die passenden Schlittschuhbilder an', () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    const images = wrapper.findAll('.skate-thumbnail')

    expect(images).toHaveLength(4)

    const imageSources = images.map(image => image.attributes('src'))

    expect(imageSources[0])
      .toContain('eiskunstschuhe-herren-schwarz.png')

    expect(imageSources[1])
      .toContain('eiskunstschuhe-damen-weiss.png')

    expect(imageSources[2])
      .toContain('freizeitschuhe-blau.png')

    expect(imageSources[3])
      .toContain('eishockeyschuhe-rot.png')
  })

  // Bestand nach Schlittschuhtyp filtern
  it('filtert den Bestand nach Schlittschuhtyp', async () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    await wrapper.get('.inventory-filter-header button').trigger('click')
    await wrapper.get('#filter-type').setValue('Eishockey')

    expect(getDisplayedIds(wrapper)).toEqual(['#2'])

    expect(wrapper.get('.inventory-filter-count').text())
      .toBe('1 von 4 Einträgen')
  })

  // Mehrere Filterbedingungen miteinander kombinieren
  it('kombiniert Filter nach Typ, Kategorie und Größe', async () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    await wrapper.get('.inventory-filter-header button').trigger('click')
    await wrapper.get('#filter-type').setValue('Eiskunstlauf')
    await wrapper.get('#filter-category').setValue('Kinder')
    await wrapper.get('#filter-size').setValue('30')

    expect(getDisplayedIds(wrapper)).toEqual(['#3'])
  })

  // Hinweis anzeigen, wenn keine Bestände den Filtern entsprechen
  it('zeigt einen Hinweis bei fehlenden Filterergebnissen', async () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    await wrapper.get('.inventory-filter-header button').trigger('click')
    await wrapper.get('#filter-size').setValue('55')

    expect(wrapper.findAll('tbody tr')).toHaveLength(0)
    expect(wrapper.text()).toContain('Keine Schlittschuhe gefunden.')

    expect(wrapper.get('.inventory-filter-count').text())
      .toBe('0 von 4 Einträgen')
  })

  // Sämtliche Filter zurücksetzen und vollständigen Bestand anzeigen
  it('setzt die Filter zurück', async () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    await wrapper.get('.inventory-filter-header button').trigger('click')
    await wrapper.get('#filter-type').setValue('Eiskunstlauf')
    await wrapper.get('#filter-category').setValue('Kinder')
    await wrapper.get('#filter-size').setValue('30')

    await wrapper.get('.inventory-filter-fields > button').trigger('click')

    expect(wrapper.get('#filter-type').element.value).toBe('')
    expect(wrapper.get('#filter-category').element.value).toBe('')
    expect(wrapper.get('#filter-size').element.value).toBe('')

    expect(wrapper.findAll('tbody tr')).toHaveLength(4)
  })

  // Bestand standardmäßig aufsteigend nach Schuhgröße sortieren
  it('sortiert den Bestand standardmäßig nach Schuhgröße', () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    expect(getDisplayedIds(wrapper)).toEqual([
      '#3', '#1', '#4', '#2',
    ])

    expect(wrapper.get('th[aria-sort="ascending"]').text())
      .toContain('Größe')
  })

  // Sortierrichtung durch Anklicken der Tabellenüberschrift wechseln
  it('wechselt zwischen aufsteigender und absteigender Sortierung', async () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    const sizeButton = wrapper.findAll('.sort-button')
      .find(button => button.text().includes('Größe'))

    await sizeButton.trigger('click')

    expect(getDisplayedIds(wrapper)).toEqual([
      '#2', '#4', '#1', '#3',
    ])

    expect(wrapper.get('th[aria-sort="descending"]').text())
      .toContain('Größe')

    await sizeButton.trigger('click')

    expect(getDisplayedIds(wrapper)).toEqual([
      '#3', '#1', '#4', '#2',
    ])
  })

  // Sortierung nach einer anderen Tabellenspalte ermöglichen
  it('sortiert den Bestand nach Schlittschuhtyp', async () => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    const typeButton = wrapper.findAll('.sort-button')
      .find(button => button.text().includes('Typ'))

    await typeButton.trigger('click')

    const types = wrapper.findAll('tbody tr')
      .map(row => row.findAll('td')[2].text())

    expect(types).toEqual([
      'Eishockey',
      'Eiskunstlauf',
      'Eiskunstlauf',
      'Freizeit',
    ])

    expect(wrapper.get('th[aria-sort="ascending"]').text())
      .toContain('Typ')
  })

  // Ursprüngliche Bestandsdaten beim Sortieren nicht verändern
  it('verändert die übergebenen Bestandsdaten nicht', async () => {
    const originalOrder = skates.map(skate => skate.id)

    const wrapper = mount(SkateList, {
      props: { skates },
    })

    const sizeButton = wrapper.findAll('.sort-button')
      .find(button => button.text().includes('Größe'))

    await sizeButton.trigger('click')

    expect(skates.map(skate => skate.id)).toEqual(originalOrder)
  })

  // Bestandserhöhung und Bestandsreduzierung an die parent component melden
  it.each([
    ['erhöhen', 1],
    ['reduzieren', -1],
  ])('meldet die Aktion zum %s des Bestands', async (
    action,
    change,
  ) => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    const button = wrapper.get(
      `button[aria-label="Bestand #1 ${action}"]`
    )

    expect(button.element.disabled).toBe(false)

    await button.trigger('click')

    // Bestands-ID und Änderungsrichtung überprüfen
    expect(wrapper.emitted('update-quantity')).toEqual([
      [1, change],
    ])
  })

  // Bestandsreduzierung bei unzureichender Menge verhindern
  it.each([
    [1, 1],
    [5, 0],
  ])('verhindert die Bestandsreduzierung bei Gesamtbestand %s und verfügbarem Bestand %s', async (
    totalQuantity,
    availableQuantity,
  ) => {
    const wrapper = mount(SkateList, {
      props: {
        skates: [{
          ...skates[0],
          totalQuantity,
          availableQuantity,
        }],
      },
    })

    const decreaseButton = wrapper.get(
      'button[aria-label="Bestand #1 reduzieren"]'
    )

    const increaseButton = wrapper.get(
      'button[aria-label="Bestand #1 erhöhen"]'
    )

    expect(decreaseButton.element.disabled).toBe(true)
    expect(increaseButton.element.disabled).toBe(false)

    await decreaseButton.trigger('click')

    expect(wrapper.emitted('update-quantity')).toBeUndefined()
  })

  // Mengenänderungen während eines laufenden Speichervorgangs verhindern
  it('deaktiviert alle Bearbeitungsschaltflächen während der Speicherung', async () => {
    const wrapper = mount(SkateList, {
      props: {
        skates,
        isUpdating: true,
      },
    })

    const buttons = wrapper.findAll('.table-actions button')

    expect(buttons).toHaveLength(12)

    for (const button of buttons) {
      expect(button.element.disabled).toBe(true)

      await button.trigger('click')
    }

    expect(wrapper.emitted('update-quantity')).toBeUndefined()
    expect(wrapper.emitted('choose-storage-for-skate')).toBeUndefined()
  })

  // Zulässige Bestandsänderungen nach Abschluss der Speicherung ermöglichen
  it('gibt zulässige Mengenänderungsbuttons nach der Speicherung wieder frei', async () => {
    const wrapper = mount(SkateList, {
      props: {
        skates: [
          skates[0],
          {
            ...skates[1],
            totalQuantity: 1,
            availableQuantity: 1,
          },
        ],
        isUpdating: true,
      },
    })

    await wrapper.setProps({ isUpdating: false })

    // Regulären Bestand wieder zur Bearbeitung freigeben
    expect(wrapper.get(
      'button[aria-label="Bestand #1 erhöhen"]'
    ).element.disabled).toBe(false)

    expect(wrapper.get(
      'button[aria-label="Bestand #1 reduzieren"]'
    ).element.disabled).toBe(false)

    // Mindestbestand weiterhin vor einer Reduzierung schützen
    expect(wrapper.get(
      'button[aria-label="Bestand #2 erhöhen"]'
    ).element.disabled).toBe(false)

    expect(wrapper.get(
      'button[aria-label="Bestand #2 reduzieren"]'
    ).element.disabled).toBe(true)
  })

  // Lagerortwechsel mit den vollständigen Bestandsdaten an die View melden
  it.each([1, 2])('meldet den Lagerortwechsel für Bestand #%s', async (id) => {
    const wrapper = mount(SkateList, {
      props: { skates },
    })

    const button = wrapper.get(
      `button[aria-label="Regalfach für Bestand #${id} bearbeiten"]`
    )

    expect(button.element.disabled).toBe(false)

    await button.trigger('click')

    // Vollständigen Bestand einschließlich Gesamtmenge übergeben
    expect(wrapper.emitted('choose-storage-for-skate')).toEqual([
      [skates.find(skate => skate.id === id)],
    ])

    expect(wrapper.emitted('update-quantity')).toBeUndefined()
  })

  // Bildvorschau mit tatsächlicher Modellbeschreibung öffnen und schließen
  it('öffnet und schließt die vergrößerte Schlittschuhansicht', async () => {
    // Fehlende native Dialogmethoden vor dem Mounten bereitstellen
    const prototype = HTMLDialogElement.prototype

    const showModal = vi.fn(function () {
      this.setAttribute('open', '')
    })

    const close = vi.fn(function () {
      this.removeAttribute('open')
    })

    // Ursprüngliche Eigenschaften für die spätere Wiederherstellung sichern
    const originalShowModal = Object.getOwnPropertyDescriptor(prototype, 'showModal')
    const originalClose = Object.getOwnPropertyDescriptor(prototype, 'close')

    Object.defineProperty(prototype, 'showModal', {
      configurable: true,
      writable: true,
      value: showModal,
    })

    Object.defineProperty(prototype, 'close', {
      configurable: true,
      writable: true,
      value: close,
    })

    try {
      const wrapper = mount(SkateList, {
        props: { skates },
        attachTo: document.body,
      })

      const row = wrapper.findAll('tbody tr')
        .find(row => row.findAll('td')[1].text() === '#3')

      const dialog = wrapper.get('.skate-preview-dialog')

      await row.get('.skate-thumbnail-button').trigger('click')

      expect(showModal).toHaveBeenCalledOnce()
      expect(dialog.element.open).toBe(true)

      expect(dialog.get('img').attributes('src'))
        .toContain('eiskunstschuhe-herren-schwarz.png')

      expect(dialog.get('img').attributes('alt'))
        .toBe('Eiskunstlauf – Kinder – Schwarz')

      expect(dialog.get('p').text())
        .toBe('Eiskunstlauf – Kinder – Schwarz')

      await dialog.get('button').trigger('click')

      expect(close).toHaveBeenCalledOnce()
      expect(dialog.element.open).toBe(false)
    } finally {
      // Ursprünglichen Zustand der Testumgebung wiederherstellen
      if (originalShowModal) {
        Object.defineProperty(prototype, 'showModal', originalShowModal)
      } else {
        delete prototype.showModal
      }

      if (originalClose) {
        Object.defineProperty(prototype, 'close', originalClose)
      } else {
        delete prototype.close
      }
    }
  })
})