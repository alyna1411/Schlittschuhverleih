import { afterEach, describe, expect, it } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import RentalForm from '../../../../frontend/src/features/rentals/RentalForm.vue'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// Testdaten für einen ausleihbaren Schlittschuhbestand
const skate = {
  id: 6,
  type: 'Eishockey',
  category: 'Damen',
  color: 'Rot',
  size: 32,
  totalQuantity: 2,
  availableQuantity: 2,
  storageLocation: 'A3.1',
}

// Beispielhafter Rückgabecode einer erfolgreichen Ausleihe
const returnCode = 'ABCD-EFGH'

describe('RentalForm', () => {
  // Informationen zum ausgewählten Schlittschuhbestand anzeigen
  it('zeigt die Informationen des ausgewählten Schlittschuhbestands', () => {
    const wrapper = mount(RentalForm, {
      props: { skate },
    })

    const details = wrapper.get('.rental-skate-details')

    expect(details.get('strong').text()).toBe('Bestand #6')
    expect(details.text()).toContain('Eishockey · Damen · Rot')
    expect(details.text()).toContain('Größe 32 · Regalfach A3.1')

    expect(wrapper.get('.rental-form-details span').text())
      .toBe('Verfügbare Paare')

    expect(wrapper.get('.rental-form-details strong').text())
      .toBe('2')

    expect(wrapper.get('button[type="submit"]').text())
      .toBe('Ausleihe bestätigen')

    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(false)

    expect(wrapper.find('.rental-success').exists()).toBe(false)
    expect(wrapper.find('.rental-code-display').exists()).toBe(false)
  })

  // Geänderte Bestandsinformationen reaktiv übernehmen
  it('aktualisiert die angezeigten Bestandsinformationen', async () => {
    const wrapper = mount(RentalForm, {
      props: { skate },
    })

    await wrapper.setProps({
      skate: {
        ...skate,
        availableQuantity: 1,
        storageLocation: 'B1.1',
      },
    })

    expect(wrapper.get('.rental-form-details strong').text())
      .toBe('1')

    expect(wrapper.get('.rental-skate-details').text())
      .toContain('Größe 32 · Regalfach B1.1')
  })

  // Bestands-ID bei bestätigter Ausleihe an die View weitergeben
  it('meldet eine bestätigte Ausleihe mit der korrekten Bestands-ID', async () => {
    const wrapper = mount(RentalForm, {
      props: { skate },
    })

    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('rent-skate')).toEqual([
      [6],
    ])

    expect(wrapper.emitted('cancel')).toBeUndefined()
    expect(wrapper.emitted('close')).toBeUndefined()
  })

  // Ausleihe abbrechen, ohne einen Ausleihvorgang auszulösen
  it('meldet den Abbruch einer Ausleihe', async () => {
    const wrapper = mount(RentalForm, {
      props: { skate },
    })

    const cancelButton = wrapper.get(
      '.rental-form button[type="button"]'
    )

    expect(cancelButton.text()).toBe('Abbrechen')

    await cancelButton.trigger('click')

    expect(wrapper.emitted('cancel')).toEqual([[]])
    expect(wrapper.emitted('rent-skate')).toBeUndefined()
  })

  // Ausleihe bei vollständig ausgeliehenem Bestand verhindern
  it('verhindert die Ausleihe ohne verfügbare Schlittschuhpaare', async () => {
    const wrapper = mount(RentalForm, {
      props: {
        skate: {
          ...skate,
          availableQuantity: 0,
        },
      },
    })

    const submitButton = wrapper.get('button[type="submit"]')

    expect(submitButton.element.disabled).toBe(true)

    expect(wrapper.get('.rental-form-details strong').text())
      .toBe('0')

    expect(wrapper.find('.empty-message').exists()).toBe(true)

    // Auch eine direkte Formularübermittlung darf keine Ausleihe auslösen
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('rent-skate')).toBeUndefined()

    // Abbrechen muss weiterhin möglich sein
    expect(wrapper.get(
      '.rental-form button[type="button"]'
    ).element.disabled).toBe(false)
  })

  // Weitere Benutzeraktionen während einer laufenden Ausleihe verhindern
  it('deaktiviert das Formular während des Ausleihvorgangs', async () => {
    const wrapper = mount(RentalForm, {
      props: {
        skate,
        isSubmitting: true,
      },
    })

    const buttons = wrapper.findAll('.rental-form button')

    expect(buttons).toHaveLength(2)

    for (const button of buttons) {
      expect(button.element.disabled).toBe(true)

      await button.trigger('click')
    }

    expect(wrapper.get('button[type="submit"]').text())
      .toBe('Wird ausgeliehen …')

    // Direkte Formularübermittlung während der Speicherung verhindern
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('rent-skate')).toBeUndefined()
    expect(wrapper.emitted('cancel')).toBeUndefined()
  })

  // Formular nach Abschluss einer Anfrage wieder zur Bedienung freigeben
  it('gibt das Formular nach Abschluss des Speichervorgangs wieder frei', async () => {
    const wrapper = mount(RentalForm, {
      props: {
        skate,
        isSubmitting: true,
      },
    })

    await wrapper.setProps({
      isSubmitting: false,
    })

    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(false)

    expect(wrapper.get('button[type="submit"]').text())
      .toBe('Ausleihe bestätigen')

    expect(wrapper.get(
      '.rental-form button[type="button"]'
    ).element.disabled).toBe(false)

    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('rent-skate')).toEqual([
      [6],
    ])
  })

  // Nach erfolgreicher Ausleihe vom Formular zur Erfolgsanzeige wechseln
  it('zeigt nach erfolgreicher Ausleihe den Rückgabecode an', async () => {
    const wrapper = mount(RentalForm, {
      props: { skate },
    })

    await wrapper.setProps({
      returnCode,
      skate: {
        ...skate,
        availableQuantity: 1,
      },
    })

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.rental-success').exists()).toBe(true)

    expect(wrapper.get('.rental-success').text())
      .toContain('Ein Schlittschuhpaar wurde erfolgreich ausgeliehen.')

    expect(wrapper.get('.rental-success [role="status"]').exists())
      .toBe(true)

    expect(wrapper.get('.rental-code-display').text())
      .toContain('Rückgabecode')

    expect(wrapper.get('.return-code').text())
      .toBe(returnCode)

    // Nach erfolgreicher Ausleihe keine weitere Bestätigung ermöglichen
    expect(wrapper.find('button[type="submit"]').exists()).toBe(false)
    expect(wrapper.emitted('rent-skate')).toBeUndefined()
  })

  // Rückgabecode auch nach Ausleihe des letzten verfügbaren Paars erhalten
  it('zeigt den Rückgabecode auch bei vollständig ausgeliehenem Bestand', async () => {
    const wrapper = mount(RentalForm, {
      props: {
        skate: {
          ...skate,
          availableQuantity: 1,
        },
      },
    })

    await wrapper.setProps({
      skate: {
        ...skate,
        availableQuantity: 0,
      },
      returnCode,
    })

    expect(wrapper.find('.rental-success').exists()).toBe(true)
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('.empty-message').exists()).toBe(false)

    expect(wrapper.get('.return-code').text())
      .toBe(returnCode)
  })

  // Kopieraktion an die übergeordnete Komponente weitergeben
  it('meldet das Kopieren des Rückgabecodes', async () => {
    const wrapper = mount(RentalForm, {
      props: {
        skate,
        returnCode,
      },
    })

    const copyButton = wrapper.get(
      '.rental-success .btn-secondary'
    )

    expect(copyButton.text()).toBe('Rückgabecode kopieren')

    await copyButton.trigger('click')

    expect(wrapper.emitted('copy-code')).toEqual([[]])
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.emitted('rent-skate')).toBeUndefined()

    // Rückgabecode nach der Kopieraktion weiterhin anzeigen
    expect(wrapper.get('.return-code').text())
      .toBe(returnCode)
  })

    // Druckaktion und Informationen des Ausleihbelegs überprüfen
  it('meldet das Drucken eines Ausleihbelegs', async () => {
    const wrapper = mount(RentalForm, {
      props: { skate },
    })

    // Vor erfolgreicher Ausleihe keinen Druckbeleg bereitstellen
    expect(document.body.querySelector('.rental-print-receipt'))
      .toBeNull()

    expect(wrapper.text()).not.toContain('Beleg drucken')

    await wrapper.setProps({ returnCode })

    const printButton = wrapper.findAll('.rental-success button')
      .find(button => button.text().includes('Beleg drucken'))

    expect(printButton).toBeDefined()

    // Druckbeleg wird über Teleport direkt im Body bereitgestellt
    const receipt = document.body.querySelector('.rental-print-receipt')

    expect(receipt).not.toBeNull()
    expect(receipt.textContent).toContain('Ausleihbeleg')
    expect(receipt.textContent).toContain('Bestand: #6')
    expect(receipt.textContent).toContain('Typ: Eishockey')
    expect(receipt.textContent).toContain('Kategorie: Damen')
    expect(receipt.textContent).toContain('Farbe: Rot')
    expect(receipt.textContent).toContain('Größe: 32')
    expect(receipt.textContent).toContain(returnCode)

    // Druckaktion an die übergeordnete View weitergeben
    await printButton.trigger('click')

    expect(wrapper.emitted('print-receipt')).toEqual([[]])
    expect(wrapper.emitted('close')).toBeUndefined()
    expect(wrapper.emitted('rent-skate')).toBeUndefined()

    // Rückgabecode nach der Druckaktion weiterhin anzeigen
    expect(wrapper.get('.return-code').text()).toBe(returnCode)
  })

  // Schließen der Erfolgsanzeige an die View melden
  it('meldet das Schließen der Erfolgsanzeige', async () => {
    const wrapper = mount(RentalForm, {
      props: {
        skate,
        returnCode,
      },
    })

    const closeButton = wrapper.get(
      '.rental-success .btn-primary'
    )

    expect(closeButton.text()).toBe('Verstanden')

    await closeButton.trigger('click')

    expect(wrapper.emitted('close')).toEqual([[]])
    expect(wrapper.emitted('cancel')).toBeUndefined()
    expect(wrapper.emitted('rent-skate')).toBeUndefined()
  })
})