import { createRequire } from 'node:module'

// Playwright aus dem Frontend-Projekt verwenden
const require = createRequire(process.cwd() + '/package.json')
const { test, expect } = require('@playwright/test')

test('Schlittschuhe mit Regalfachauswahl erfassen und Bestandsmengen ändern', async ({ page }) => {
  let skates = []
  let nextId = 1

  // Testdaten für alle 27 Regalfächer erzeugen
  const allSlots = ['A', 'B', 'C'].flatMap(shelf =>
    [1, 2, 3].flatMap(row =>
      [1, 2, 3].map(column => `${shelf}${row}.${column}`)
    )
  )

  // Testdaten ohne echte DB bereitstellen
  await page.route('**/api/**', async route => {
    const request = route.request()
    const method = request.method()
    const path = new URL(request.url()).pathname

    const json = (data, status = 200) =>
      route.fulfill({ status, json: data })

    // Schlittschuhbestand laden
    if (path === '/api/skates' && method === 'GET') {
      return json(skates)
    }

    // Regalübersicht laden
    if (path === '/api/storage' && method === 'GET') {
      return json(allSlots.map((code, index) => {
        const occupiedPairs = skates
          .filter(skate => skate.storageLocation === code)
          .reduce(
            (sum, skate) => sum + skate.totalQuantity,
            0
          )

        return {
          id: index + 1,
          code,
          maxCapacity: 10,
          occupiedPairs,
          freeCapacity: 10 - occupiedPairs,
        }
      }))
    }

    // Schlittschuhe hinzufügen
    if (path === '/api/skates' && method === 'POST') {
      const data = request.postDataJSON()

      const skate = {
        id: nextId++,
        type: data.type,
        category: data.category,
        color: data.color,
        size: data.size,
        totalQuantity: data.quantity,
        availableQuantity: data.quantity,
        storageLocation: data.storageLocation,
      }

      skates.push(skate)

      return json(skate, 201)
    }

    // Bestand erhöhen oder reduzieren
    const quantityMatch = path.match(/^\/api\/skates\/(\d+)\/quantity$/)

    if (quantityMatch && method === 'PATCH') {
      const skate = skates.find(
        item => item.id === Number(quantityMatch[1])
      )

      // Nicht vorhandene Bestände ablehnen
      if (!skate) {
        return json({
          title: 'Schlittschuhe nicht gefunden',
          detail: `Schlittschuh-ID #${quantityMatch[1]} existiert nicht.`,
          status: 404,
        }, 404)
      }

      const { amount, action } = request.postDataJSON()

      // Ungültige Änderungsdaten ablehnen
      if (
        !Number.isInteger(amount) ||
        amount < 1 ||
        !['increase', 'decrease'].includes(action)
      ) {
        return json({
          title: 'Ungültige Eingabedaten',
          detail: 'Ungültige Bestandsänderung.',
          status: 400,
        }, 400)
      }

      // Lagerkapazität bei Bestandserhöhungen berücksichtigen
      if (action === 'increase') {
        const occupiedPairs = skates
          .filter(item => item.storageLocation === skate.storageLocation)
          .reduce((sum, item) => sum + item.totalQuantity, 0)

        if (occupiedPairs + amount > 10) {
          return json({
            title: 'Bestandskonflikt',
            detail: 'Das Regalfach hat nicht genügend freie Slots.',
            status: 409,
          }, 409)
        }
      }

      // Mindestbestand und verfügbare Menge bei Reduzierungen berücksichtigen
      if (
        action === 'decrease' &&
        (
          skate.totalQuantity - amount < 1 ||
          skate.availableQuantity - amount < 0
        )
      ) {
        return json({
          title: 'Bestandskonflikt',
          detail: 'Die Menge kann nicht reduziert werden. Mindestens ein Paar muss im Gesamtbestand bleiben und die Reduktionsmenge darf den verfügbaren Bestand nicht überschreiten.',
          status: 409,
        }, 409)
      }

      // Bestandsmengen erst nach erfolgreicher Prüfung verändern
      const change = action === 'increase' ? amount : -amount

      skate.totalQuantity += change
      skate.availableQuantity += change

      return json(skate)
    }

    return route.fulfill({
      status: 404,
      body: 'Nicht gefunden',
    })
  })

  // Anwendung öffnen
  await page.goto('/')

  // Navbar-Buttons
  const navbar = page.locator('.navbar')

  const bestandButton = navbar.getByRole('button', {
    name: /Schlittschuhbestand/,
  })

  const regaleButton = navbar.getByRole('button', {
    name: /Regalübersicht/,
  })

  // ==================================================
  // 1. FORMULAR AUSFÜLLEN
  // ==================================================

  // Startseite: Schlittschuhbestand
  await expect(page).toHaveURL(/\/skates$/)
  await expect(bestandButton).toHaveClass(/active/)

  await expect(
    page.getByText('Keine Schlittschuhe vorhanden.', {
      exact: true,
    })
  ).toBeVisible()

  const stats = page.locator('.stat-card strong')

  await expect(stats.nth(0)).toHaveText('0')
  await expect(stats.nth(1)).toHaveText('0')

  // Schlittschuhmodell und Bestandsmenge eingeben
  await page.locator('#type').selectOption('Eishockey')
  await page.locator('#category').selectOption('Herren')
  await page.locator('#size').fill('42')
  await page.locator('#quantity').fill('4')

  await expect(page.locator('#color')).toHaveValue('Rot')

  // ==================================================
  // 2. REGALFACHAUSWAHL
  // ==================================================

  // Neue Regalfachauswahl öffnen
  await page.getByRole('button', {
    name: 'Regalfach wählen',
  }).click()

  // Regalübersicht erscheint
  await expect(page).toHaveURL(/\/storage$/)
  await expect(regaleButton).toHaveClass(/active/)

  await expect(
    page.getByText('Wähle ein Regalfach mit mindestens', {
      exact: false,
    })
  ).toBeVisible()

  // Freies Regalfach A1.1 auswählen
  const storageSlot = page.locator('.storage-slot').filter({
    has: page.getByText('A1.1', { exact: true }),
  })

  await expect(storageSlot).toBeEnabled()

  await expect(storageSlot).toHaveClass(
    /storage-slot--selectable/
  )

  await storageSlot.click()

  // Automatische Rückkehr zum Formular
  await expect(page).toHaveURL(/\/skates$/)
  await expect(bestandButton).toHaveClass(/active/)

  // Ausgewähltes Regalfach wurde übernommen
  await expect(
    page.locator('#storage-location')
  ).toHaveValue('A1.1')

  // Vorherige Formulareingaben sind erhalten geblieben
  await expect(page.locator('#type')).toHaveValue('Eishockey')
  await expect(page.locator('#category')).toHaveValue('Herren')
  await expect(page.locator('#color')).toHaveValue('Rot')
  await expect(page.locator('#size')).toHaveValue('42')
  await expect(page.locator('#quantity')).toHaveValue('4')

  // ==================================================
  // 3. SCHLITTSCHUHE HINZUFÜGEN
  // ==================================================

  // POST-Anfrage zur Überprüfung der übermittelten Daten erfassen
  const creationRequest = page.waitForRequest(request =>
    new URL(request.url()).pathname === '/api/skates' &&
    request.method() === 'POST'
  )

  // Schlittschuhe hinzufügen
  await page.getByRole('button', {
    name: 'Hinzufügen',
    exact: true,
  }).click()

  const request = await creationRequest

  expect(request.postDataJSON()).toEqual({
    type: 'Eishockey',
    category: 'Herren',
    color: 'Rot',
    size: 42,
    quantity: 4,
    storageLocation: 'A1.1',
  })

  // Erfolgreiche Bestandserfassung bestätigen
  await expect(page.locator('.toast-success'))
    .toContainText('Schlittschuhe erfolgreich hinzugefügt!')

  // Neu erfassten Schlittschuhbestand überprüfen
  const row = page.locator('#bestand tbody tr')

  await expect(row).toHaveCount(1)

  const cells = row.locator('td')

  await expect(cells.nth(1)).toHaveText('#1')
  await expect(cells.nth(2)).toHaveText('Eishockey')
  await expect(cells.nth(3)).toHaveText('Herren')
  await expect(cells.nth(4)).toHaveText('42')
  await expect(cells.nth(5)).toHaveText('Rot')
  await expect(cells.nth(6)).toHaveText('4')
  await expect(cells.nth(7)).toHaveText('4')
  await expect(cells.nth(8)).toHaveText('A1.1')

  // Aktualisierte Bestandskennzahlen überprüfen
  await expect(stats.nth(0)).toHaveText('4')
  await expect(stats.nth(1)).toHaveText('4')

  // Formular-Reset bei Erhaltung der gültigen Modellkombination überprüfen
  await expect(page.locator('#type')).toHaveValue('Eishockey')
  await expect(page.locator('#category')).toHaveValue('Herren')
  await expect(page.locator('#color')).toHaveValue('Rot')

  await expect(page.locator('#size')).toHaveValue('')
  await expect(page.locator('#quantity')).toHaveValue('1')
  await expect(page.locator('#storage-location')).toHaveValue('')

  // ==================================================
  // 4. AKTUALISIERTE LAGERKAPAZITÄT PRÜFEN
  // ==================================================

  // Zur Regalübersicht wechseln
  await regaleButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  // Belegung des verwendeten Regalfachs überprüfen
  await expect(storageSlot).toHaveClass(
    /storage-slot--partial/
  )

  await expect(page.locator('.storage-summary'))
    .toContainText('4 / 90 Slot(s) belegt')

  // ==================================================
  // 5. KAPAZITÄTSABHÄNGIGE REGALFACHAUSWAHL
  // ==================================================

  // Zum Schlittschuhbestand zurückkehren
  await bestandButton.click()

  await expect(page).toHaveURL(/\/skates$/)

  // Weiteren Bestand mit höherem Kapazitätsbedarf vorbereiten
  await page.locator('#size').fill('44')
  await page.locator('#quantity').fill('7')

  await page.getByRole('button', {
    name: 'Regalfach wählen',
  }).click()

  await expect(page).toHaveURL(/\/storage$/)

  // A1.1 besitzt nur noch sechs freie Slots
  await expect(storageSlot).toBeDisabled()

  await expect(storageSlot)
    .toContainText('Nicht genügend freie Slots')

  // Leeres Regalfach A1.2 bleibt auswählbar
  const alternativeSlot = page.locator('.storage-slot').filter({
    has: page.getByText('A1.2', { exact: true }),
  })

  await expect(alternativeSlot).toBeEnabled()

  // Regalfachauswahl abbrechen
  await page.getByRole('button', {
    name: /abbrechen/i,
  }).click()

  await expect(page).toHaveURL(/\/skates$/)

  // Formulardaten bleiben auch beim Abbrechen erhalten
  await expect(page.locator('#size')).toHaveValue('44')
  await expect(page.locator('#quantity')).toHaveValue('7')
  await expect(page.locator('#storage-location')).toHaveValue('')

  // Bestand bleibt durch die abgebrochene Erfassung unverändert
  await expect(row).toHaveCount(1)
  await expect(stats.nth(0)).toHaveText('4')
  await expect(stats.nth(1)).toHaveText('4')

  // ==================================================
  // 6. BESTAND ERHÖHEN UND LAGERKAPAZITÄT PRÜFEN
  // ==================================================

  const increaseButton = row.getByRole('button', {
    name: 'Bestand #1 erhöhen',
    exact: true,
  })

  const decreaseButton = row.getByRole('button', {
    name: 'Bestand #1 reduzieren',
    exact: true,
  })

  // Bestandsmengen und Kennzahlen gemeinsam überprüfen
  async function expectQuantity(quantity) {
    await expect(cells.nth(6)).toHaveText(String(quantity))
    await expect(cells.nth(7)).toHaveText(String(quantity))
    await expect(stats.nth(0)).toHaveText(String(quantity))
    await expect(stats.nth(1)).toHaveText(String(quantity))
  }

  // Bestandsänderung auslösen und übermittelte API-Daten überprüfen
  async function changeQuantity(button, action, expectedQuantity) {
    const quantityRequest = page.waitForRequest(request =>
      new URL(request.url()).pathname === '/api/skates/1/quantity' &&
      request.method() === 'PATCH'
    )

    await button.click()

    const request = await quantityRequest

    expect(request.postDataJSON()).toEqual({
      amount: 1,
      action,
    })

    await expectQuantity(expectedQuantity)

    await expect(page.locator('.toast-success'))
      .toContainText('Bestand #1 erfolgreich angepasst!')
  }

  // Bestand zunächst um ein Paar erhöhen
  await expect(increaseButton).toBeEnabled()
  await expect(decreaseButton).toBeEnabled()

  await changeQuantity(increaseButton, 'increase', 5)

  // Bestand bis zur maximalen Regalfachkapazität erhöhen
  for (let quantity = 6; quantity <= 10; quantity++) {
    await changeQuantity(increaseButton, 'increase', quantity)
  }

  // Weitere Erhöhung bei ausgeschöpfter Lagerkapazität ablehnen
  await increaseButton.click()

  await expect(page.locator('.toast-error'))
    .toContainText('Das Regalfach hat nicht genügend freie Slots.')

  await expectQuantity(10)

  // Fehlermeldung vor dem Navigationswechsel schließen
  await page.locator('.toast-error').getByRole('button', {
    name: 'Benachrichtigung schließen',
  }).click()

  await expect(page.locator('.toast-error')).toHaveCount(0)

  // Vollständig belegtes Regalfach in der Lagerübersicht überprüfen
  await regaleButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  await expect(storageSlot).toHaveClass(/storage-slot--full/)

  await expect(page.locator('.storage-summary'))
    .toContainText('10 / 90 Slot(s) belegt')

  // ==================================================
  // 7. BESTAND REDUZIEREN UND MINDESTBESTAND PRÜFEN
  // ==================================================

  await bestandButton.click()

  await expect(page).toHaveURL(/\/skates$/)

  // Bestand schrittweise bis zum zulässigen Mindestbestand reduzieren
  for (let quantity = 9; quantity >= 1; quantity--) {
    await changeQuantity(decreaseButton, 'decrease', quantity)
  }

  // Weitere Reduzierungen bei erreichtem Mindestbestand verhindern
  await expect(decreaseButton).toBeDisabled()
  await expect(increaseButton).toBeEnabled()

  await expectQuantity(1)

  // Bestand erneut erhöhen und Reduzierung wieder ermöglichen
  await changeQuantity(increaseButton, 'increase', 2)

  await expect(decreaseButton).toBeEnabled()

  await changeQuantity(increaseButton, 'increase', 3)

  // Aktualisierte Lagerkapazität nach den Bestandsänderungen überprüfen
  await regaleButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  await expect(storageSlot).toHaveClass(/storage-slot--partial/)

  await expect(page.locator('.storage-summary'))
    .toContainText('3 / 90 Slot(s) belegt')

  await bestandButton.click()

  await expect(page).toHaveURL(/\/skates$/)

  await expectQuantity(3)

  // Bereits eingegebene Formulardaten trotz Bestandsänderungen erhalten
  await expect(page.locator('#type')).toHaveValue('Eishockey')
  await expect(page.locator('#category')).toHaveValue('Herren')
  await expect(page.locator('#color')).toHaveValue('Rot')
  await expect(page.locator('#size')).toHaveValue('44')
  await expect(page.locator('#quantity')).toHaveValue('7')
  await expect(page.locator('#storage-location')).toHaveValue('')

  // ==================================================
  // 8. ERNEUTES LADEN DER ANWENDUNG
  // ==================================================

  // Anwendung neu laden und geänderten Bestand erneut abrufen
  await page.reload()

  await expect(page).toHaveURL(/\/skates$/)

  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Eishockey')
  await expect(row).toContainText('A1.1')

  await expectQuantity(3)

  await expect(page.locator('.toast-error')).toHaveCount(0)
})

