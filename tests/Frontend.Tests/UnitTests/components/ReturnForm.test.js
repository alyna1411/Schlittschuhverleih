import { afterEach, describe, expect, it } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import ReturnForm from '../../../../frontend/src/features/rentals/ReturnForm.vue'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

describe('ReturnForm', () => {
  // Rückgabecode automatisch formatieren und vollständig übermitteln
  it('formatiert und übermittelt einen gültigen Rückgabecode', async () => {
    const wrapper = mount(ReturnForm)

    const input = wrapper.get('#return-code')
    const button = wrapper.get('button[type="submit"]')

    expect(button.element.disabled).toBe(true)

    await input.setValue('ab!cd1234')

    expect(input.element.value).toBe('ABCD-1234')
    expect(button.element.disabled).toBe(false)

    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('return-rental')).toEqual([
      ['ABCD-1234'],
    ])
  })

  // Unvollständige Rückgabecodes nicht übermitteln
  it('verhindert die Rückgabe mit unvollständigem Rückgabecode', async () => {
    const wrapper = mount(ReturnForm)

    await wrapper.get('#return-code').setValue('abc')

    expect(wrapper.get('#return-code').element.value).toBe('ABC')
    expect(wrapper.get('button[type="submit"]').element.disabled)
      .toBe(true)

    // Auch direkte Formularübermittlung muss verhindert werden
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('return-rental')).toBeUndefined()
  })

  // Laufende Anfrage absichern und Formular anschließend zurücksetzen
  it('sperrt das Formular während einer Rückgabe und ermöglicht das Zurücksetzen', async () => {
    const wrapper = mount(ReturnForm)

    const input = wrapper.get('#return-code')
    const button = wrapper.get('button[type="submit"]')

    await input.setValue('ABCDEFGH')

    await wrapper.setProps({ isSubmitting: true })

    expect(input.element.disabled).toBe(true)
    expect(button.element.disabled).toBe(true)
    expect(button.text()).toBe('Wird zurückgegeben …')

    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('return-rental')).toBeUndefined()

    // Eingabe nach Abschluss der Anfrage wieder freigeben
    await wrapper.setProps({ isSubmitting: false })

    expect(input.element.disabled).toBe(false)
    expect(button.element.disabled).toBe(false)
    expect(input.element.value).toBe('ABCD-EFGH')

    // Formular nach erfolgreicher Rückgabe zurücksetzen
    wrapper.vm.resetForm()

    await wrapper.vm.$nextTick()

    expect(input.element.value).toBe('')
    expect(button.element.disabled).toBe(true)
  })
})