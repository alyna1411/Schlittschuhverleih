import { createRequire } from 'node:module'

// Playwright aus dem Frontend-Projekt verwenden
const require = createRequire(process.cwd() + '/package.json')
const { test, expect } = require('@playwright/test')

// Testdaten für vorhandene Schlittschuhbestände
const skates = [
  {
    id: 1,
    type: 'Eiskunstlauf',
    category: 'Damen',
    color: 'Weiß',
    size: 38,
    totalQuantity: 2,
    availableQuantity: 2,
    storageLocation: 'A1.1',
  },
]

// Testdaten für alle 27 Regalfächer erzeugen
const storageLocations = ['A', 'B', 'C'].flatMap(shelf =>
  [1, 2, 3].flatMap(row =>
    [1, 2, 3].map(column => ({
      code: `${shelf}${row}.${column}`,
      maxCapacity: 10,
      occupiedPairs: shelf === 'A' && row === 1 && column === 1 ? 2 : 0,
      freeCapacity: shelf === 'A' && row === 1 && column === 1 ? 8 : 10,
    }))
  )
).map((location, index) => ({
  id: index + 1,
  ...location,
}))

test('Navbar wechselt zwischen den drei Ansichten und bleibt beim Scrollen sichtbar', async ({ page }) => {
  // Testdaten ohne Backend bereitstellen
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname

    if (path === '/api/skates') {
      return route.fulfill({ json: skates })
    }

    if (path === '/api/rentals') {
      return route.fulfill({ json: [] })
    }

    if (path === '/api/storage') {
      return route.fulfill({ json: storageLocations })
    }

    return route.fulfill({ status: 404 })
  })

  await page.setViewportSize({ width: 1100, height: 480 })
  await page.goto('/')

  const navbar = page.locator('.navbar')

  const bestandButton = navbar.getByRole('button', {
    name: /Schlittschuhbestand/,
  })

  const ausleiheButton = navbar.getByRole('button', {
    name: 'Ausleihe & Rückgabe',
    exact: true,
  })

  const regaleButton = navbar.getByRole('button', {
    name: /Regalübersicht/,
  })

  // Automatische Weiterleitung zum Schlittschuhbestand überprüfen
  await expect(page).toHaveURL(/\/skates$/)

  // Startseite: Schlittschuhbestand
  await expect(navbar).toBeVisible()
  await expect(bestandButton).toBeVisible()
  await expect(ausleiheButton).toBeVisible()
  await expect(regaleButton).toBeVisible()

  await expect(bestandButton).toHaveClass(/active/)
  await expect(bestandButton).toHaveAttribute('aria-current', 'page')
  await expect(ausleiheButton).not.toHaveClass(/active/)
  await expect(regaleButton).not.toHaveClass(/active/)

  await expect(page.locator('#bestand')).toBeVisible()

  await expect(
    page.getByRole('heading', {
      name: 'Neue Schlittschuhe hinzufügen',
    })
  ).toBeVisible()

  await expect(page.locator('#bestand tbody tr')).toHaveCount(1)
  await expect(page.locator('#bestand tbody')).toContainText('Eiskunstlauf')
  await expect(page.locator('#regale')).toHaveCount(0)
  await expect(page.locator('#ausleihen')).toHaveCount(0)

  // Begonnene Bestandserfassung für den Ansichtswechsel vorbereiten
  await page.locator('#size').fill('40')
  await page.locator('#quantity').fill('3')

  // Ausleihübersicht auswählen
  await ausleiheButton.click()

  await expect(page).toHaveURL(/\/rentals$/)
  await expect(ausleiheButton).toHaveClass(/active/)
  await expect(ausleiheButton).toHaveAttribute('aria-current', 'page')
  await expect(bestandButton).not.toHaveClass(/active/)
  await expect(regaleButton).not.toHaveClass(/active/)

  // Ausleihsuche und aktive Ausleihen anzeigen
  await expect(page.locator('#ausleihen')).toBeVisible()
  await expect(page.locator('#rental-search')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ausleihe suchen' })).toBeVisible()

  // Rückgabeformular innerhalb der Ausleihübersicht anzeigen
  await expect(
    page.getByRole('heading', {
      name: 'Schlittschuhe zurückgeben',
    })
  ).toBeVisible()

  await expect(page.locator('#return-code')).toBeVisible()

  await expect(
    page.getByRole('button', {
      name: 'Zurückgeben',
      exact: true,
    })
  ).toBeDisabled()

  await expect(page.locator('#ausleihen')).toContainText(
    'Aktuell sind keine Schlittschuhe ausgeliehen.'
  )

  await expect(page.locator('#bestand')).toHaveCount(0)
  await expect(page.locator('#regale')).toHaveCount(0)

  // Regalübersicht auswählen
  await regaleButton.click()

  await expect(page).toHaveURL(/\/storage$/)
  await expect(regaleButton).toHaveClass(/active/)
  await expect(regaleButton).toHaveAttribute('aria-current', 'page')
  await expect(bestandButton).not.toHaveClass(/active/)
  await expect(ausleiheButton).not.toHaveClass(/active/)
  await expect(page.locator('#bestand')).toHaveCount(0)
  await expect(page.locator('#ausleihen')).toHaveCount(0)

  // Kapazitätsübersicht und Regalfächer anzeigen
  await expect(
    page.getByRole('heading', { name: 'Regalkapazität' })
  ).toBeVisible()

  await expect(page.locator('#regale')).toBeVisible()
  await expect(page.locator('.shelf-capacity-item')).toHaveCount(3)

  // Standardmäßig Regal A mit neun Regalfächern anzeigen
  await expect(page.locator('.storage-slot')).toHaveCount(9)

  await expect(
    page.getByText('A1.1', { exact: true })
  ).toBeVisible()

  await expect(page.locator('.storage-summary'))
    .toContainText('2 / 90 Slot(s) belegt')

  // Zu Regal B wechseln
  const shelfBButton = page.getByRole('button', {
    name: 'Regal B',
    exact: true,
  })

  await shelfBButton.click()

  await expect(shelfBButton).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.storage-slot')).toHaveCount(9)
  await expect(page.getByText('B1.1', { exact: true })).toBeVisible()
  await expect(page.getByText('A1.1', { exact: true })).toHaveCount(0)

  // Zu Regal C wechseln
  const shelfCButton = page.getByRole('button', {
    name: 'Regal C',
    exact: true,
  })

  await shelfCButton.click()

  await expect(shelfCButton).toHaveAttribute('aria-pressed', 'true')
  await expect(shelfBButton).toHaveAttribute('aria-pressed', 'false')

  await expect(page.locator('.storage-slot')).toHaveCount(9)
  await expect(page.getByText('C1.1', { exact: true })).toBeVisible()
  await expect(page.getByText('B1.1', { exact: true })).toHaveCount(0)

  // Navbar bleibt beim Scrollen am oberen Bildschirmrand
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight)
  })

  await expect(navbar).toHaveCSS('position', 'sticky')

  await expect.poll(async () => {
    return await page.evaluate(() => window.scrollY)
  }).toBeGreaterThan(0)

  await expect.poll(async () => {
    const rect = await navbar.boundingBox()
    return Math.round(rect?.y ?? -999)
  }).toBe(0)

  // Wieder zum Schlittschuhbestand wechseln
  await bestandButton.click()

  await expect(page).toHaveURL(/\/skates$/)
  await expect(bestandButton).toHaveClass(/active/)
  await expect(bestandButton).toHaveAttribute('aria-current', 'page')
  await expect(regaleButton).not.toHaveClass(/active/)
  await expect(ausleiheButton).not.toHaveClass(/active/)

  await expect(page.locator('#bestand')).toBeVisible()
  await expect(page.locator('#bestand tbody tr')).toHaveCount(1)
  await expect(page.locator('#regale')).toHaveCount(0)
  await expect(page.locator('#ausleihen')).toHaveCount(0)

  // Begonnene Bestandserfassung nach Ansichtswechseln erhalten
  await expect(page.locator('#size')).toHaveValue('40')
  await expect(page.locator('#quantity')).toHaveValue('3')
  await expect(page.locator('.toast-error')).toHaveCount(0)
})