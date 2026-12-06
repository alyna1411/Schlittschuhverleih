import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import ReturnSuccessModal from '../../../../frontend/src/features/rentals/ReturnSuccessModal.vue'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// Beispielhafte Rückgabeinformationen aus der API
const details = {
  skateId: 6,
  type: 'Eishockey',
  category: 'Damen',
  color: 'Rot',
  size: 32,
  storageLocation: 'A3.1',
}

describe('ReturnSuccessModal', () => {
  // Rückgabeinformationen und möglichen Aktualisierungsfehler anzeigen
  it('zeigt die Rückgabeinformationen einschließlich des aktuellen Regalfachs', async () => {
    const wrapper = mount(ReturnSuccessModal, {
      props: { details },
    })

    expect(wrapper.get('#return-success-title').text())
      .toContain('Rückgabe erfolgreich!')

    expect(wrapper.get('.return-location-display strong').text())
      .toBe('A3.1')

    expect(wrapper.get('.return-skate-details').text())
      .toContain('Bestand #6')

    expect(wrapper.get('.return-skate-details').text())
      .toContain('Eishockey · Damen · Rot')

    expect(wrapper.get('.return-skate-details').text())
      .toContain('Größe 32')

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    // Rückgabebestätigung auch bei einem Ladefehler erhalten
    await wrapper.setProps({
      error: 'Anzeige konnte nicht aktualisiert werden.',
    })

    expect(wrapper.get('[role="alert"]').text())
      .toBe('Anzeige konnte nicht aktualisiert werden.')

    expect(wrapper.get('.return-location-display strong').text())
      .toBe('A3.1')
  })

  // Nativen Rückgabedialog öffnen und Schließen an die View melden
  it('öffnet und schließt die Rückgabebestätigung', async () => {
    const wrapper = mount(ReturnSuccessModal, {
      props: { details },
    })

    const dialog = wrapper.get('dialog').element

    // Native Dialogmethoden für die Testumgebung simulieren
    dialog.showModal = vi.fn(() => {
      dialog.setAttribute('open', '')
    })

    dialog.close = vi.fn(() => {
      dialog.removeAttribute('open')
      dialog.dispatchEvent(new Event('close'))
    })

    wrapper.vm.open()

    expect(dialog.showModal).toHaveBeenCalledOnce()
    expect(dialog.open).toBe(true)

    // Bereits geöffneten Dialog nicht erneut öffnen
    wrapper.vm.open()

    expect(dialog.showModal).toHaveBeenCalledOnce()

    const button = wrapper.get('button')

    expect(button.text()).toBe('Verstanden')

    await button.trigger('click')

    expect(dialog.close).toHaveBeenCalledOnce()
    expect(dialog.open).toBe(false)
    expect(wrapper.emitted('close')).toEqual([[]])
  })
})