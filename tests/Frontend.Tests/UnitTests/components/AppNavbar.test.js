import { afterEach, describe, expect, it } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import AppNavbar from '../../../../frontend/src/layouts/AppNavbar.vue'

// Gemountete Komponenten nach jedem Test entfernen
enableAutoUnmount(afterEach)

// Zuordnung der Navigationsbereiche zu ihren Beschriftungen
const sections = [
  ['bestand', 'Schlittschuhbestand'],
  ['ausleihe', 'Ausleihe & Rückgabe'],
  ['regale', 'Regalübersicht'],
]

// Navigationsbutton anhand seiner Beschriftung ermitteln
function getNavButton(wrapper, label) {
  return wrapper.findAll('.nav-link')
    .find(button => button.text().includes(label))
}

describe('AppNavbar', () => {
  // Sämtliche verfügbaren Navigationsbereiche darstellen
  it('zeigt alle drei Navigationsbereiche an', () => {
    const wrapper = mount(AppNavbar, {
      props: {
        activeSection: 'bestand',
      },
    })

    expect(wrapper.findAll('.nav-link')).toHaveLength(3)

    for (const [, label] of sections) {
      expect(getNavButton(wrapper, label)).toBeDefined()
    }

    // Darstellung allein darf keine Navigation auslösen
    expect(wrapper.emitted('select-section')).toBeUndefined()
  })

  // Aktiven Navigationsbereich visuell und semantisch hervorheben
  it.each(sections)(
    'kennzeichnet den Navigationsbereich %s als aktiv',
    (section, label) => {
      const wrapper = mount(AppNavbar, {
        props: {
          activeSection: section,
        },
      })

      const activeButton = getNavButton(wrapper, label)

      expect(activeButton.classes()).toContain('active')
      expect(activeButton.attributes('aria-current')).toBe('page')

      // Ausschließlich den aktuellen Navigationsbereich hervorheben
      expect(wrapper.findAll('.nav-link.active')).toHaveLength(1)

      expect(wrapper.findAll('.nav-link[aria-current="page"]'))
        .toHaveLength(1)

      // Inaktive Navigationsbereiche nicht als aktuelle Seite kennzeichnen
      for (const [otherSection, otherLabel] of sections) {
        if (otherSection === section) continue

        const button = getNavButton(wrapper, otherLabel)

        expect(button.classes()).not.toContain('active')
        expect(button.attributes('aria-current')).not.toBe('page')
      }
    }
  )

  // Gewählten Navigationsbereich an das übergeordnete Layout weitergeben
  it.each(sections)(
    'meldet die Navigation zum Bereich %s',
    async (section, label) => {
      const wrapper = mount(AppNavbar, {
        props: {
          activeSection: section === 'bestand'
            ? 'ausleihe'
            : 'bestand',
        },
      })

      const button = getNavButton(wrapper, label)

      await button.trigger('click')

      expect(wrapper.emitted('select-section')).toEqual([
        [section],
      ])
    }
  )

  // Aktiven Navigationsbereich bei geänderten Props aktualisieren
  it('aktualisiert den aktiven Navigationsbereich reaktiv', async () => {
    const wrapper = mount(AppNavbar, {
      props: {
        activeSection: 'bestand',
      },
    })

    const inventoryButton = getNavButton(
      wrapper,
      'Schlittschuhbestand'
    )

    const rentalButton = getNavButton(wrapper, 'Ausleihe & Rückgabe')
    const storageButton = getNavButton(wrapper, 'Regalübersicht')

    // Initialen Navigationszustand überprüfen
    expect(inventoryButton.classes()).toContain('active')
    expect(inventoryButton.attributes('aria-current')).toBe('page')

    // Wechsel zur Ausleihübersicht abbilden
    await wrapper.setProps({
      activeSection: 'ausleihe',
    })

    expect(inventoryButton.classes()).not.toContain('active')
    expect(inventoryButton.attributes('aria-current')).not.toBe('page')

    expect(rentalButton.classes()).toContain('active')
    expect(rentalButton.attributes('aria-current')).toBe('page')

    expect(wrapper.findAll('.nav-link.active')).toHaveLength(1)

    // Wechsel zur Regalübersicht abbilden
    await wrapper.setProps({
      activeSection: 'regale',
    })

    expect(rentalButton.classes()).not.toContain('active')
    expect(rentalButton.attributes('aria-current')).not.toBe('page')

    expect(storageButton.classes()).toContain('active')
    expect(storageButton.attributes('aria-current')).toBe('page')

    expect(wrapper.findAll('.nav-link.active')).toHaveLength(1)

    // Externe Zustandsänderungen dürfen keine Navigation auslösen
    expect(wrapper.emitted('select-section')).toBeUndefined()
  })

  // Bei unbekanntem Navigationszustand keinen Bereich hervorheben
  it('kennzeichnet ohne bekannten Navigationsbereich keinen Button als aktiv', () => {
    const wrapper = mount(AppNavbar, {
      props: {
        activeSection: '',
      },
    })

    expect(wrapper.findAll('.nav-link')).toHaveLength(3)
    expect(wrapper.findAll('.nav-link.active')).toHaveLength(0)

    expect(wrapper.findAll('.nav-link[aria-current="page"]'))
      .toHaveLength(0)
  })
})