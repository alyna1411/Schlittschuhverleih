import { afterEach, describe, expect, it } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import SkateForm from '../../../../frontend/src/features/skates/SkateForm.vue'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

describe('SkateForm', () => {
  // Standardwerte und initialen Formularzustand überprüfen
  it('zeigt die Standardwerte und zunächst kein Regalfach', () => {
    const wrapper = mount(SkateForm)

    expect(wrapper.get('#type').element.value).toBe('Eiskunstlauf')
    expect(wrapper.get('#category').element.value).toBe('Damen')
    expect(wrapper.get('#color').element.value).toBe('Weiß')
    expect(wrapper.get('#size').element.value).toBe('')
    expect(wrapper.get('#quantity').element.value).toBe('1')

    expect(wrapper.get('#storage-location').element.value).toBe('')
    expect(wrapper.get('#storage-location').attributes('readonly')).toBeDefined()
  })

  // Kategorie und Farbe beim Wechsel zu Freizeitschlittschuhen anpassen
  it('passt Kategorie und Farbe bei Freizeit automatisch an', async () => {
    const wrapper = mount(SkateForm)

    await wrapper.get('#type').setValue('Freizeit')

    expect(wrapper.get('#category').element.value).toBe('Unisex')
    expect(wrapper.get('#category').attributes('disabled')).toBeDefined()
    expect(wrapper.get('#color').element.value).toBe('Blau')

    // Beim erneuten Typwechsel eine gültige Kategorie wiederherstellen
    await wrapper.get('#type').setValue('Eishockey')

    expect(wrapper.get('#category').element.value).toBe('Damen')
    expect(wrapper.get('#category').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('#color').element.value).toBe('Rot')
  })

  // Zulässige Farben bei Eiskunstlaufschuhen berücksichtigen
  it('passt die Farbauswahl an die gewählte Kategorie an', async () => {
    const wrapper = mount(SkateForm)

    await wrapper.get('#category').setValue('Herren')

    expect(wrapper.get('#color').element.value).toBe('Schwarz')

    await wrapper.get('#category').setValue('Kinder')

    const colors = wrapper.findAll('#color option')
      .map(option => option.element.value)
      .filter(Boolean)

    expect(colors).toEqual(['Weiß', 'Schwarz'])

    await wrapper.get('#category').setValue('Damen')

    expect(wrapper.get('#color').element.value).toBe('Weiß')
  })

  // Benötigte Lagerkapazität an die übergeordnete Komponente weitergeben
  it('fordert ein Regalfach mit ausreichend Kapazität an', async () => {
    const wrapper = mount(SkateForm)

    await wrapper.get('#quantity').setValue('4')
    await wrapper.get('button[type="button"]').trigger('click')

    expect(wrapper.emitted('choose-storage')?.[0]).toEqual([4])
  })

  // Regalfachauswahl bei ungültiger Anzahl verhindern
  it('verhindert die Regalfachauswahl bei ungültiger Anzahl', async () => {
    const wrapper = mount(SkateForm)

    await wrapper.get('#quantity').setValue('11')
    await wrapper.get('button[type="button"]').trigger('click')

    expect(wrapper.emitted('choose-storage')).toBeUndefined()
  })

  // Gültige Formulardaten einschließlich Regalfach weitergeben
  it('zeigt das gewählte Regalfach und sendet gültige Eingaben', async () => {
    const wrapper = mount(SkateForm, {
      props: {
        selectedStorageLocation: 'A1.1',
      },
    })

    await wrapper.get('#size').setValue('38')
    await wrapper.get('#quantity').setValue('2')

    expect(wrapper.get('#storage-location').element.value).toBe('A1.1')

    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('add-skate')?.[0]?.[0]).toEqual({
      type: 'Eiskunstlauf',
      category: 'Damen',
      color: 'Weiß',
      size: 38,
      quantity: 2,
      storageLocation: 'A1.1',
    })
  })

  // Fehlendes Regalfach erkennen und Validierungsmeldung anzeigen
  it('verhindert das Hinzufügen ohne ausgewähltes Regalfach', async () => {
    const wrapper = mount(SkateForm)

    await wrapper.get('#size').setValue('38')
    await wrapper.get('#quantity').setValue('2')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('add-skate')).toBeUndefined()

    expect(wrapper.get('.storage-validation-error').text())
      .toBe('Bitte wähle ein Regalfach aus.')

    expect(wrapper.get('#storage-location').attributes('aria-invalid'))
      .toBe('true')

    // Validierungsfehler nach erfolgreicher Regalfachauswahl entfernen
    await wrapper.setProps({
      selectedStorageLocation: 'A1.1',
    })

    expect(wrapper.find('.storage-validation-error').exists()).toBe(false)

    expect(wrapper.get('#storage-location').attributes('aria-invalid'))
      .toBe('false')
  })

  // Ungültige Schuhgrößen bei der Datenübergabe ablehnen
  it.each([19, 56, 38.5])(
    'lehnt die unzulässige Schuhgröße %s ab',
    async (size) => {
      const wrapper = mount(SkateForm, {
        props: {
          selectedStorageLocation: 'A1.1',
        },
      })

      await wrapper.get('#size').setValue(String(size))
      await wrapper.get('form').trigger('submit')

      expect(wrapper.emitted('add-skate')).toBeUndefined()
    }
  )

  // Ungültige Bestandsmengen bei der Datenübergabe ablehnen
  it.each([0, 11, 1.5])(
    'lehnt die unzulässige Anzahl %s ab',
    async (quantity) => {
      const wrapper = mount(SkateForm, {
        props: {
          selectedStorageLocation: 'A1.1',
        },
      })

      await wrapper.get('#size').setValue('38')
      await wrapper.get('#quantity').setValue(String(quantity))
      await wrapper.get('form').trigger('submit')

      expect(wrapper.emitted('add-skate')).toBeUndefined()
    }
  )

  // Formular zurücksetzen, ohne eine ungültige Modellkombination zu erzeugen
  it('behält beim Zurücksetzen eine gültige Modellkombination bei', async () => {
    const wrapper = mount(SkateForm)

    await wrapper.get('#type').setValue('Eishockey')
    await wrapper.get('#category').setValue('Herren')
    await wrapper.get('#size').setValue('42')
    await wrapper.get('#quantity').setValue('4')

    wrapper.vm.resetForm()

    await wrapper.vm.$nextTick()

    expect(wrapper.get('#type').element.value).toBe('Eishockey')
    expect(wrapper.get('#category').element.value).toBe('Herren')
    expect(wrapper.get('#color').element.value).toBe('Rot')
    expect(wrapper.get('#size').element.value).toBe('')
    expect(wrapper.get('#quantity').element.value).toBe('1')
  })

  // Weitere Benutzeraktionen während der Bestandserfassung verhindern
  it('deaktiviert das Formular während des Speichervorgangs', async () => {
    const wrapper = mount(SkateForm, {
      props: {
        selectedStorageLocation: 'A1.1',
      },
    })

    await wrapper.get('#size').setValue('38')

    await wrapper.setProps({
      isSubmitting: true,
    })

    const controls = wrapper.findAll(
      'select, input:not([readonly]), button'
    )

    for (const control of controls) {
      expect(control.element.disabled).toBe(true)
    }

    expect(wrapper.get('button[type="submit"]').text())
      .toBe('Wird hinzugefügt …')

    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('add-skate')).toBeUndefined()

    // Formular nach Abschluss des Speichervorgangs wieder freigeben
    await wrapper.setProps({
      isSubmitting: false,
    })

    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(false)

    expect(wrapper.get('button[type="submit"]').text())
      .toBe('Hinzufügen')
  })
})