import { createRequire } from 'node:module'

// Playwright aus dem Frontend-Projekt verwenden
const require = createRequire(process.cwd() + '/package.json')
const { test, expect } = require('@playwright/test')

test('startet die Anwendung und zeigt die Bestandsansicht an', async ({ page }) => {
  // Leere API-Testdaten ohne Backend bereitstellen
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname

    if (
      path === '/api/skates' ||
      path === '/api/storage' ||
      path === '/api/rentals'
    ) {
      return route.fulfill({ json: [] })
    }

    return route.fulfill({ status: 404 })
  })

  // Anwendung starten
  await page.goto('/')

  // Automatische Weiterleitung zur Bestandsansicht überprüfen
  await expect(page).toHaveURL(/\/skates$/)

  // Grundlegende Benutzeroberfläche überprüfen
  await expect(page.locator('.navbar')).toBeVisible()

  await expect(
    page.getByRole('heading', {
      name: 'Schlittschuhbestand',
      level: 1,
    })
  ).toBeVisible()

  await expect(
    page.getByRole('heading', {
      name: 'Neue Schlittschuhe hinzufügen',
    })
  ).toBeVisible()

  // Leeren Schlittschuhbestand korrekt darstellen
  await expect(
    page.getByText('Keine Schlittschuhe vorhanden.', {
      exact: true,
    })
  ).toBeVisible()

  // Keine Fehlermeldung beim Anwendungsstart anzeigen
  await expect(page.locator('.toast-error')).toHaveCount(0)
})