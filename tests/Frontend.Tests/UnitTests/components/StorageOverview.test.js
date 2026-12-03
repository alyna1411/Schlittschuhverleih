import { afterEach, describe, expect, it } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import StorageOverview from '../../../../frontend/src/features/storage/StorageOverview.vue'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// Testdaten für unterschiedliche Regale und Belegungszustände
const locations = [
  { id: 1, code: 'A1.1', maxCapacity: 10, occupiedPairs: 0, freeCapacity: 10 },
  { id: 2, code: 'A1.2', maxCapacity: 10, occupiedPairs: 5, freeCapacity: 5 },
  { id: 3, code: 'A1.3', maxCapacity: 10, occupiedPairs: 10, freeCapacity: 0 },
  { id: 4, code: 'B1.1', maxCapacity: 10, occupiedPairs: 0, freeCapacity: 10 },
  { id: 5, code: 'C1.1', maxCapacity: 10, occupiedPairs: 0, freeCapacity: 10 },
]

// Testdaten für Schlittschuhbestände mit unterschiedlichen Ausleihzuständen
const skates = [
  {
    id: 1,
    type: 'Eiskunstlauf',
    category: 'Damen',
    color: 'Weiß',
    size: 38,
    totalQuantity: 3,
    availableQuantity: 1,
    storageLocation: 'A1.2',
  },
  {
    id: 2,
    type: 'Eishockey',
    category: 'Herren',
    color: 'Rot',
    size: 42,
    totalQuantity: 2,
    availableQuantity: 1,
    storageLocation: 'A1.2',
  },
  {
    id: 3,
    type: 'Freizeit',
    category: 'Unisex',
    color: 'Blau',
    size: 40,
    totalQuantity: 10,
    availableQuantity: 6,
    storageLocation: 'A1.3',
  },
]

// Regalfach anhand seines Codes unabhängig von der Tabellenreihenfolge ermitteln
function getSlot(wrapper, code) {
  return wrapper.findAll('.storage-slot')
    .find(slot =>
      slot.get('.storage-slot-header strong').text() === code
    )
}

describe('StorageOverview', () => {
  // Standardmäßig nur Regalfächer von Regal A anzeigen
  it('zeigt standardmäßig Regal A an', () => {
    const wrapper = mount(StorageOverview, {
      props: { locations },
    })

    expect(wrapper.findAll('.storage-slot')).toHaveLength(3)
    expect(wrapper.text()).toContain('A1.1')
    expect(wrapper.text()).not.toContain('B1.1')
    expect(wrapper.text()).not.toContain('C1.1')
  })

  // Wechsel zwischen den Regalen ermöglichen
  it('ermöglicht den Wechsel zwischen den Regalen', async () => {
    const wrapper = mount(StorageOverview, {
      props: { locations },
    })

    const tabs = wrapper.findAll('.storage-tabs button')

    expect(tabs[0].attributes('aria-pressed')).toBe('true')

    await tabs[1].trigger('click')

    expect(wrapper.findAll('.storage-slot')).toHaveLength(1)
    expect(wrapper.text()).toContain('B1.1')
    expect(wrapper.text()).not.toContain('A1.1')
    expect(tabs[1].attributes('aria-pressed')).toBe('true')
    expect(tabs[0].attributes('aria-pressed')).toBe('false')

    await tabs[2].trigger('click')

    expect(wrapper.text()).toContain('C1.1')
    expect(wrapper.text()).not.toContain('B1.1')
    expect(tabs[2].attributes('aria-pressed')).toBe('true')
    expect(tabs[1].attributes('aria-pressed')).toBe('false')
  })

  // Gesamtkapazität des ausgewählten Regals berechnen
  it('zeigt die korrekte Regalkapazität an', () => {
    const wrapper = mount(StorageOverview, {
      props: { locations },
    })

    expect(wrapper.find('.storage-summary').text())
      .toContain('15 / 30 Slot(s) belegt')
  })

  // Leere, teilweise belegte und volle Regalfächer unterscheiden
  it('zeigt die unterschiedlichen Belegungszustände an', () => {
    const wrapper = mount(StorageOverview, {
      props: { locations },
    })

    expect(wrapper.find('.storage-slot--empty').exists()).toBe(true)
    expect(wrapper.find('.storage-slot--partial').exists()).toBe(true)
    expect(wrapper.find('.storage-slot--full').exists()).toBe(true)
  })

  // Regalfächer unabhängig von der Eingabereihenfolge sortieren
  it('sortiert die Regalfächer nach ihrem Code', () => {
    const wrapper = mount(StorageOverview, {
      props: { locations: [...locations].reverse() },
    })

    const codes = wrapper
      .findAll('.storage-slot-header strong')
      .map(element => element.text())

    expect(codes).toEqual(['A1.1', 'A1.2', 'A1.3'])
  })

  // Darstellung ohne vorhandene Lagerdaten ermöglichen
  it('kann eine leere Lagerortliste darstellen', () => {
    const wrapper = mount(StorageOverview, {
      props: { locations: [] },
    })

    expect(wrapper.findAll('.storage-slot')).toHaveLength(0)
    expect(wrapper.find('.storage-summary').text())
      .toContain('0 / 0 Slot(s) belegt')
  })

  // Regalfächer im normalen Anzeigemodus nicht auswählbar darstellen
  it('verhindert die Regalfachauswahl im normalen Anzeigemodus', async () => {
    const wrapper = mount(StorageOverview, {
      props: { locations },
    })

    const slots = wrapper.findAll('.storage-slot')

    expect(wrapper.findAll('button.storage-slot')).toHaveLength(0)

    await slots[0].trigger('click')

    expect(wrapper.emitted('choose-location')).toBeUndefined()
  })

  // Regalfach mit exakt ausreichender Kapazität zur Auswahl anbieten
  it('ermöglicht die Auswahl eines geeigneten Regalfachs', async () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        selectionMode: true,
        requiredCapacity: 5,
      },
    })

    const slots = wrapper.findAll('button.storage-slot')

    expect(slots).toHaveLength(3)
    expect(slots[1].element.disabled).toBe(false)
    expect(slots[1].text()).toContain('Dieses Regalfach wählen')

    await slots[1].trigger('click')

    expect(wrapper.emitted('choose-location')).toEqual([
      ['A1.2'],
    ])
  })

  // Regalfächer mit unzureichender Kapazität deaktivieren
  it('verhindert die Auswahl ungeeigneter Regalfächer', async () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        selectionMode: true,
        requiredCapacity: 7,
      },
    })

    const slots = wrapper.findAll('button.storage-slot')

    expect(slots[0].element.disabled).toBe(false)
    expect(slots[1].element.disabled).toBe(true)
    expect(slots[2].element.disabled).toBe(true)

    expect(slots[1].text())
      .toContain('Nicht genügend freie Slots')

    expect(slots[2].text())
      .toContain('Nicht genügend freie Slots')

    await slots[1].trigger('click')
    await slots[2].trigger('click')

    expect(wrapper.emitted('choose-location')).toBeUndefined()
  })

  // Regalfachauswahl nach einem Regalwechsel weiterhin ermöglichen
  it('ermöglicht die Regalfachauswahl in einem anderen Regal', async () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        selectionMode: true,
        requiredCapacity: 7,
      },
    })

    const tabs = wrapper.findAll('.storage-tabs button')

    await tabs[1].trigger('click')

    const slots = wrapper.findAll('button.storage-slot')

    expect(slots).toHaveLength(1)
    expect(slots[0].element.disabled).toBe(false)
    expect(slots[0].text()).toContain('B1.1')

    await slots[0].trigger('click')

    expect(wrapper.emitted('choose-location')).toEqual([
      ['B1.1'],
    ])
  })

  // Bisheriges Regalfach unabhängig von der freien Kapazität auswählen
  it.each([
    ['A1.2', 1],
    ['A1.3', 2],
  ])('ermöglicht die Auswahl des bisherigen Regalfachs %s', async (
    currentLocation,
    index,
  ) => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        selectionMode: true,
        requiredCapacity: 7,
        currentLocation,
      },
    })

    const slots = wrapper.findAll('button.storage-slot')

    // Bisheriges Regalfach trotz unzureichender freier Kapazität freigeben
    expect(slots[index].element.disabled).toBe(false)
    expect(slots[index].text()).toContain('Aktuelles Regalfach')
    expect(slots[index].classes()).toContain('storage-slot--selectable')

    // Andere Regalfächer weiterhin anhand ihrer freien Kapazität bewerten
    expect(slots[0].element.disabled).toBe(false)

    const otherIndex = index === 1 ? 2 : 1

    expect(slots[otherIndex].element.disabled).toBe(true)

    await slots[index].trigger('click')

    expect(wrapper.emitted('choose-location')).toEqual([
      [currentLocation],
    ])
  })

  // Ungültige Kapazitätsanforderungen auch beim bisherigen Regalfach ablehnen
  it.each([0, 1.5])('verhindert die Auswahl bei ungültiger Kapazität %s', async (
    requiredCapacity,
  ) => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        selectionMode: true,
        requiredCapacity,
        currentLocation: 'A1.3',
      },
    })

    const slots = wrapper.findAll('button.storage-slot')

    for (const slot of slots) {
      expect(slot.element.disabled).toBe(true)

      await slot.trigger('click')
    }

    expect(wrapper.emitted('choose-location')).toBeUndefined()
  })

  // Kennzeichnung des bisherigen Regalfachs nur im Auswahlmodus anzeigen
  it('kennzeichnet das aktuelle Regalfach nur während der Auswahl', async () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        selectionMode: true,
        requiredCapacity: 5,
        currentLocation: 'A1.2',
      },
    })

    expect(wrapper.text()).toContain('Aktuelles Regalfach')

    // Auswahlmodus beenden und normale Regalübersicht wiederherstellen
    await wrapper.setProps({ selectionMode: false })

    expect(wrapper.text()).not.toContain('Aktuelles Regalfach')
    expect(wrapper.findAll('button.storage-slot')).toHaveLength(0)
    expect(wrapper.findAll('.storage-slot-choice')).toHaveLength(0)

    await wrapper.findAll('.storage-slot')[1].trigger('click')

    expect(wrapper.emitted('choose-location')).toBeUndefined()
  })

  // Ausleihhinweise bei vollständig verfügbaren Beständen ausblenden
  it('zeigt keine Ausleihhinweise ohne ausgeliehene Paare', () => {
    const availableSkates = skates.map(skate => ({
      ...skate,
      availableQuantity: skate.totalQuantity,
    }))

    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        skates: availableSkates,
      },
    })

    expect(wrapper.findAll('.storage-rented')).toHaveLength(0)

    expect(wrapper.get('.storage-summary').text())
      .toContain('15 / 30 Slot(s) belegt')
  })

  // Ausgeliehene Paare anhand der Differenz zwischen Gesamtmenge und Verfügbarkeit ermitteln
  it('zeigt die ausgeliehenen Paare eines Schlittschuhbestands an', () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        skates: [
          skates[0],
          {
            ...skates[1],
            availableQuantity: skates[1].totalQuantity,
          },
          {
            ...skates[2],
            availableQuantity: skates[2].totalQuantity,
          },
        ],
      },
    })

    const slot = getSlot(wrapper, 'A1.2')

    expect(slot.get('.storage-rented').text())
      .toBe('davon 2 Paar(e) aktuell ausgeliehen')

    expect(wrapper.findAll('.storage-rented')).toHaveLength(1)
  })

  // Ausgeliehene Paare mehrerer Bestände innerhalb eines Regalfachs zusammenfassen
  it('summiert die ausgeliehenen Paare mehrerer Bestände pro Regalfach', () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        skates,
      },
    })

    const slot = getSlot(wrapper, 'A1.2')

    // Zwei ausgeliehene Paare aus Bestand #1 und ein Paar aus Bestand #2
    expect(slot.get('.storage-rented').text())
      .toBe('davon 3 Paar(e) aktuell ausgeliehen')

    // Pro Regalfach nur einen zusammengefassten Hinweis darstellen
    expect(slot.findAll('.storage-rented')).toHaveLength(1)
  })

  // Ausgeliehene Paare ausschließlich dem zugehörigen Regalfach zuordnen
  it('ordnet ausgeliehene Paare den richtigen Regalfächern zu', () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        skates,
      },
    })

    const emptySlot = getSlot(wrapper, 'A1.1')
    const partialSlot = getSlot(wrapper, 'A1.2')
    const fullSlot = getSlot(wrapper, 'A1.3')

    expect(emptySlot.find('.storage-rented').exists()).toBe(false)

    expect(partialSlot.get('.storage-rented').text())
      .toBe('davon 3 Paar(e) aktuell ausgeliehen')

    expect(fullSlot.get('.storage-rented').text())
      .toBe('davon 4 Paar(e) aktuell ausgeliehen')

    expect(wrapper.findAll('.storage-rented')).toHaveLength(2)
  })

  // Reservierte Lagerkapazität unabhängig von der Anzahl ausgeliehener Paare erhalten
  it('verändert die dargestellte Regalkapazität durch Ausleihen nicht', () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        skates,
      },
    })

    const partialSlot = getSlot(wrapper, 'A1.2')
    const fullSlot = getSlot(wrapper, 'A1.3')

    // Reservierte Belegung weiterhin vollständig darstellen
    expect(partialSlot.get('.storage-count').text()).toMatch(/5\s*\/\s*10/)
    expect(fullSlot.get('.storage-count').text()).toMatch(/10\s*\/\s*10/)

    expect(partialSlot.get('.storage-free').text())
      .toContain('5 Slot(s) frei')

    expect(fullSlot.get('.storage-free').text())
      .toBe('Voll')

    // Belegungszustände anhand der reservierten Kapazität bestimmen
    expect(partialSlot.classes()).toContain('storage-slot--partial')
    expect(fullSlot.classes()).toContain('storage-slot--full')

    // Fortschrittsbalken weiterhin anhand der reservierten Belegung darstellen
    expect(partialSlot.get('.storage-progress-fill').element.style.width)
      .toBe('50%')

    expect(fullSlot.get('.storage-progress-fill').element.style.width)
      .toBe('100%')

    expect(wrapper.get('.storage-summary').text())
      .toContain('15 / 30 Slot(s) belegt')
  })

  // Ausgeliehene Paare bei der Bewertung freier Lagerkapazität weiterhin berücksichtigen
  it('gibt durch ausgeliehene Paare keine zusätzlichen Regalfächer zur Auswahl frei', async () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        skates,
        selectionMode: true,
        requiredCapacity: 6,
      },
    })

    const emptySlot = getSlot(wrapper, 'A1.1')
    const partialSlot = getSlot(wrapper, 'A1.2')
    const fullSlot = getSlot(wrapper, 'A1.3')

    expect(emptySlot.element.disabled).toBe(false)
    expect(partialSlot.element.disabled).toBe(true)
    expect(fullSlot.element.disabled).toBe(true)

    // Ausleihhinweise auch während der Regalfachauswahl darstellen
    expect(partialSlot.get('.storage-rented').text())
      .toBe('davon 3 Paar(e) aktuell ausgeliehen')

    expect(fullSlot.get('.storage-rented').text())
      .toBe('davon 4 Paar(e) aktuell ausgeliehen')

    await partialSlot.trigger('click')
    await fullSlot.trigger('click')

    expect(wrapper.emitted('choose-location')).toBeUndefined()

    // Geeignetes Regalfach weiterhin auswählen können
    await emptySlot.trigger('click')

    expect(wrapper.emitted('choose-location')).toEqual([
      ['A1.1'],
    ])
  })

  // Ausleihhinweise ausschließlich für das aktuell ausgewählte Regal darstellen
  it('zeigt beim Regalwechsel die zugehörigen Ausleihinformationen an', async () => {
    const updatedLocations = locations.map(location =>
      location.code === 'B1.1'
        ? { ...location, occupiedPairs: 3, freeCapacity: 7 }
        : location
    )

    const additionalSkate = {
      id: 4,
      type: 'Eishockey',
      category: 'Kinder',
      color: 'Rot',
      size: 28,
      totalQuantity: 3,
      availableQuantity: 2,
      storageLocation: 'B1.1',
    }

    const wrapper = mount(StorageOverview, {
      props: {
        locations: updatedLocations,
        skates: [...skates, additionalSkate],
      },
    })

    const tabs = wrapper.findAll('.storage-tabs button')

    // Regal A mit zwei Regalfächern mit aktiven Ausleihen
    expect(wrapper.findAll('.storage-rented')).toHaveLength(2)

    // Regal B mit einem ausgeliehenen Paar
    await tabs[1].trigger('click')

    expect(wrapper.findAll('.storage-rented')).toHaveLength(1)

    expect(getSlot(wrapper, 'B1.1').get('.storage-rented').text())
      .toBe('davon 1 Paar(e) aktuell ausgeliehen')

    // Regal C ohne ausgeliehene Paare
    await tabs[2].trigger('click')

    expect(wrapper.findAll('.storage-rented')).toHaveLength(0)

    // Ursprüngliche Ausleihinformationen nach Rückkehr zu Regal A anzeigen
    await tabs[0].trigger('click')

    expect(wrapper.findAll('.storage-rented')).toHaveLength(2)

    expect(getSlot(wrapper, 'A1.2').get('.storage-rented').text())
      .toBe('davon 3 Paar(e) aktuell ausgeliehen')
  })

  // Ausleihhinweise bei aktualisierten Bestandsdaten automatisch anpassen
  it('aktualisiert die Ausleihinformationen bei Bestandsänderungen', async () => {
    const availableSkates = skates.map(skate => ({
      ...skate,
      availableQuantity: skate.totalQuantity,
    }))

    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        skates: availableSkates,
      },
    })

    expect(wrapper.findAll('.storage-rented')).toHaveLength(0)

    // Aktualisierte Bestandsdaten nach erfolgreichen Ausleihen übernehmen
    await wrapper.setProps({
      skates,
    })

    expect(wrapper.findAll('.storage-rented')).toHaveLength(2)

    expect(getSlot(wrapper, 'A1.2').get('.storage-rented').text())
      .toBe('davon 3 Paar(e) aktuell ausgeliehen')

    // Weitere Ausleihe eines verfügbaren Paars aus Bestand #1 berücksichtigen
    const updatedSkates = skates.map(skate =>
      skate.id === 1
        ? {
            ...skate,
            availableQuantity: 0,
          }
        : skate
    )

    await wrapper.setProps({
      skates: updatedSkates,
    })

    expect(getSlot(wrapper, 'A1.2').get('.storage-rented').text())
      .toBe('davon 4 Paar(e) aktuell ausgeliehen')

    expect(getSlot(wrapper, 'A1.3').get('.storage-rented').text())
      .toBe('davon 4 Paar(e) aktuell ausgeliehen')

    // Reservierte Regalkapazität bleibt weiterhin unverändert
    expect(wrapper.get('.storage-summary').text())
      .toContain('15 / 30 Slot(s) belegt')

    // Hinweis entfernen, sobald keine ausgeliehenen Paare mehr vorliegen
    await wrapper.setProps({
      skates: availableSkates,
    })

    expect(wrapper.findAll('.storage-rented')).toHaveLength(0)
  })

  // Ausleihinformationen nach einem Lagerortwechsel dem neuen Regalfach zuordnen
  it('aktualisiert die Ausleihzuordnung nach einem Lagerortwechsel', async () => {
    const wrapper = mount(StorageOverview, {
      props: {
        locations,
        skates,
      },
    })

    expect(getSlot(wrapper, 'A1.2').get('.storage-rented').text())
      .toBe('davon 3 Paar(e) aktuell ausgeliehen')

    expect(getSlot(wrapper, 'A1.1').find('.storage-rented').exists())
      .toBe(false)

    // Bestand einschließlich seiner reservierten Kapazität verschieben
    const updatedSkates = skates.map(skate =>
      skate.id === 1
        ? {
            ...skate,
            storageLocation: 'A1.1',
          }
        : skate
    )

    const updatedLocations = locations.map(location => {
      if (location.code === 'A1.2') {
        return {
          ...location,
          occupiedPairs: 2,
          freeCapacity: 8,
        }
      }

      if (location.code === 'A1.1') {
        return {
          ...location,
          occupiedPairs: 3,
          freeCapacity: 7,
        }
      }

      return location
    })

    await wrapper.setProps({
      skates: updatedSkates,
      locations: updatedLocations,
    })

    const sourceSlot = getSlot(wrapper, 'A1.2')
    const targetSlot = getSlot(wrapper, 'A1.1')

    // Ausgeliehene Paare dem aktualisierten Lagerort zuordnen
    expect(sourceSlot.get('.storage-rented').text())
      .toBe('davon 1 Paar(e) aktuell ausgeliehen')

    expect(targetSlot.get('.storage-rented').text())
      .toBe('davon 2 Paar(e) aktuell ausgeliehen')

    // Aktualisierte reservierte Kapazitäten überprüfen
    expect(sourceSlot.get('.storage-count').text()).toMatch(/2\s*\/\s*10/)
    expect(targetSlot.get('.storage-count').text()).toMatch(/3\s*\/\s*10/)

    expect(sourceSlot.get('.storage-free').text())
      .toContain('8 Slot(s) frei')

    expect(targetSlot.get('.storage-free').text())
      .toContain('7 Slot(s) frei')

    // Gesamte Regalkapazität durch den internen Lagerortwechsel nicht verändern
    expect(wrapper.get('.storage-summary').text())
      .toContain('15 / 30 Slot(s) belegt')
  })
})