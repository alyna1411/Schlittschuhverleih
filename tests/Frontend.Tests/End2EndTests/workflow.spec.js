import { createRequire } from 'node:module'

// Playwright aus dem Frontend-Projekt verwenden
const require = createRequire(process.cwd() + '/package.json')
const { test, expect } = require('@playwright/test')

// TEST #1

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

    // Aktive Ausleihen laden
    if (path === '/api/rentals' && method === 'GET') {
      return json([])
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
            title: 'Konflikt bei der Verarbeitung',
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
          title: 'Konflikt bei der Verarbeitung',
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
  await expect(cells.nth(8).locator('span')).toHaveText('A1.1')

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

// TEST #2

test('Schlittschuhbestände unter Berücksichtigung der Lagerkapazität verschieben', async ({ page }) => {
  // Vorhandene Bestände für erfolgreiche und abgelehnte Lagerortwechsel
  const skates = [
    {
      id: 1,
      type: 'Eiskunstlauf',
      category: 'Damen',
      color: 'Weiß',
      size: 38,
      totalQuantity: 4,
      availableQuantity: 2,
      storageLocation: 'A1.1',
    },
    {
      id: 2,
      type: 'Eiskunstlauf',
      category: 'Damen',
      color: 'Weiß',
      size: 38,
      totalQuantity: 3,
      availableQuantity: 3,
      storageLocation: 'A1.2',
    },
    {
      id: 3,
      type: 'Eishockey',
      category: 'Herren',
      color: 'Rot',
      size: 42,
      totalQuantity: 7,
      availableQuantity: 7,
      storageLocation: 'A1.3',
    },
  ]

  let storageRequests = 0

  // Testdaten für alle 27 Regalfächer erzeugen
  const allSlots = ['A', 'B', 'C'].flatMap(shelf =>
    [1, 2, 3].flatMap(row =>
      [1, 2, 3].map(column => `${shelf}${row}.${column}`)
    )
  )

  // API-Aufrufe unabhängig von der tatsächlichen Datenbank behandeln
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

    // Aktive Ausleihen des teilweise ausgeliehenen Bestands laden
    if (path === '/api/rentals' && method === 'GET') {
      return json(['ABCD-EFGH', 'JKLM-NPQR'].map((returnCode, index) => ({
        id: index + 1,
        skateId: 1,
        type: skates[0].type,
        category: skates[0].category,
        color: skates[0].color,
        size: skates[0].size,
        rentedAt: '2026-12-03T14:30:00Z',
        returnCode,
      })))
    }

    // Aktuelle Regalfachbelegung anhand der Bestandsdaten berechnen
    if (path === '/api/storage' && method === 'GET') {
      return json(allSlots.map((code, index) => {
        const occupiedPairs = skates
          .filter(skate => skate.storageLocation === code)
          .reduce((sum, skate) => sum + skate.totalQuantity, 0)

        return {
          id: index + 1,
          code,
          maxCapacity: 10,
          occupiedPairs,
          freeCapacity: 10 - occupiedPairs,
        }
      }))
    }

    // Lagerortwechsel eines vorhandenen Bestands behandeln
    const storageMatch = path.match(/^\/api\/skates\/(\d+)\/storage$/)

    if (storageMatch && method === 'PATCH') {
      storageRequests++

      const skate = skates.find(
        item => item.id === Number(storageMatch[1])
      )

      if (!skate) {
        return json({
          title: 'Schlittschuhe nicht gefunden',
          detail: `Schlittschuh-ID #${storageMatch[1]} existiert nicht.`,
          status: 404,
        }, 404)
      }

      const { storageLocation } = request.postDataJSON()

      // Ungültige Zielregalfächer ablehnen
      if (!allSlots.includes(storageLocation)) {
        return json({
          title: 'Ungültige Eingabedaten',
          detail: 'Ungültiger Regalfachcode.',
          status: 400,
        }, 400)
      }

      // Beibehaltung des bisherigen Regalfachs ermöglichen
      if (skate.storageLocation === storageLocation) {
        return json(skate)
      }

      // Gesamten Bestand bei der Kapazitätsprüfung berücksichtigen
      const occupiedPairs = skates
        .filter(item => item.storageLocation === storageLocation)
        .reduce((sum, item) => sum + item.totalQuantity, 0)

      if (occupiedPairs + skate.totalQuantity > 10) {
        return json({
          title: 'Konflikt bei der Verarbeitung',
          detail: 'Das Regalfach hat nicht genügend freie Slots.',
          status: 409,
        }, 409)
      }

      // Identische Schlittschuhmodelle im Zielregalfach verhindern
      const duplicate = skates.some(item =>
        item.id !== skate.id &&
        item.type === skate.type &&
        item.category === skate.category &&
        item.color === skate.color &&
        item.size === skate.size &&
        item.storageLocation === storageLocation
      )

      if (duplicate) {
        return json({
          title: 'Konflikt bei der Verarbeitung',
          detail: 'Schlittschuhe existieren bereits im Regalfach.',
          status: 409,
        }, 409)
      }

      // Ausschließlich den Lagerort des Bestands verändern
      skate.storageLocation = storageLocation

      return json(skate)
    }

    return route.fulfill({
      status: 404,
      body: 'Nicht gefunden',
    })
  })

  // Anwendung öffnen und vorhandene Bestände laden
  await page.goto('/')

  await expect(page).toHaveURL(/\/skates$/)

  const navbar = page.locator('.navbar')

  const bestandButton = navbar.getByRole('button', {
    name: /Schlittschuhbestand/,
  })

  const regaleButton = navbar.getByRole('button', {
    name: /Regalübersicht/,
  })

  const row = page.locator('#bestand tbody tr').filter({
    has: page.getByText('#1', { exact: true }),
  })

  const cells = row.locator('td')
  const stats = page.locator('.stat-card strong')

  const editButton = row.getByRole('button', {
    name: 'Regalfach für Bestand #1 bearbeiten',
    exact: true,
  })

  // Regalfächer anhand ihres eindeutigen Codes ermitteln
  function getSlot(code) {
    return page.locator('.storage-slot').filter({
      has: page.getByText(code, { exact: true }),
    })
  }

  // Unveränderte Bestandsmengen und Kennzahlen überprüfen
  async function expectInventory() {
    await expect(cells.nth(1)).toHaveText('#1')
    await expect(cells.nth(2)).toHaveText('Eiskunstlauf')
    await expect(cells.nth(3)).toHaveText('Damen')
    await expect(cells.nth(4)).toHaveText('38')
    await expect(cells.nth(5)).toHaveText('Weiß')
    await expect(cells.nth(6)).toHaveText('4')
    await expect(cells.nth(7)).toHaveText('2')
    await expect(stats.nth(0)).toHaveText('14')
    await expect(stats.nth(1)).toHaveText('12')
  }

  await expectInventory()
  await expect(cells.nth(8).locator('span')).toHaveText('A1.1')

  // ==================================================
  // 1. BESTANDSERFASSUNG VORBEREITEN
  // ==================================================

  await page.locator('#type').selectOption('Eishockey')
  await page.locator('#category').selectOption('Herren')
  await page.locator('#size').fill('44')
  await page.locator('#quantity').fill('3')

  await page.getByRole('button', {
    name: 'Regalfach wählen',
  }).click()

  await expect(page).toHaveURL(/\/storage$/)

  await getSlot('A2.1').click()

  await expect(page).toHaveURL(/\/skates$/)
  await expect(page.locator('#storage-location')).toHaveValue('A2.1')

  // ==================================================
  // 2. LAGERORTWECHSEL ÖFFNEN
  // ==================================================

  await editButton.click()

  await expect(page).toHaveURL(/\/storage$/)
  await expect(regaleButton).toHaveClass(/active/)

  await expect(page.locator('.storage-selection-guide'))
    .toContainText('Bestand #1')

  await expect(page.locator('.storage-selection-guide'))
    .toContainText('4 freien Slot')

  // Aktuelles Regalfach weiterhin auswählbar darstellen
  await expect(getSlot('A1.1')).toBeEnabled()

  await expect(getSlot('A1.1'))
    .toContainText('Aktuelles Regalfach')

  // Gesamten Bestand statt verfügbarer Menge berücksichtigen
  await expect(getSlot('A1.3')).toBeDisabled()

  await expect(getSlot('A1.3'))
    .toContainText('Nicht genügend freie Slots')

  // ==================================================
  // 3. DUPLIKATKONFLIKT PRÜFEN
  // ==================================================

  // Ausreichende Kapazität, aber identisches Schlittschuhmodell
  await expect(getSlot('A1.2')).toBeEnabled()

  await getSlot('A1.2').click()

  await expect(page.locator('.toast-error'))
    .toContainText('Schlittschuhe existieren bereits im Regalfach.')

  // Regalfachauswahl nach dem Konflikt geöffnet halten
  await expect(page).toHaveURL(/\/storage$/)
  await expect(getSlot('A1.2')).toBeEnabled()

  await expect(getSlot('A1.1').locator('.storage-count'))
    .toHaveText('4/10')

  await expect(getSlot('A1.2').locator('.storage-count'))
    .toHaveText('3/10')

  expect(storageRequests).toBe(1)

  // Fehlermeldung vor der weiteren Auswahl schließen
  await page.locator('.toast-error').getByRole('button', {
    name: 'Benachrichtigung schließen',
  }).click()

  await expect(page.locator('.toast-error')).toHaveCount(0)

  // ==================================================
  // 4. ERFOLGREICHER LAGERORTWECHSEL
  // ==================================================

  await page.getByRole('button', {
    name: 'Regal B',
    exact: true,
  }).click()

  await expect(getSlot('B1.1')).toBeEnabled()

  // PATCH-Anfrage zur Überprüfung der übermittelten Daten erfassen
  const moveRequest = page.waitForRequest(request =>
    new URL(request.url()).pathname === '/api/skates/1/storage' &&
    request.method() === 'PATCH'
  )

  await getSlot('B1.1').click()

  const request = await moveRequest

  expect(request.postDataJSON()).toEqual({
    storageLocation: 'B1.1',
  })

  await expect(page).toHaveURL(/\/skates$/)
  await expect(bestandButton).toHaveClass(/active/)

  await expect(page.locator('.toast-success'))
    .toContainText('Regalfach von Bestand #1 erfolgreich aktualisiert!')

  await expect(cells.nth(8).locator('span')).toHaveText('B1.1')

  await expectInventory()

  expect(storageRequests).toBe(2)

  // Begonnene Bestandserfassung vollständig erhalten
  await expect(page.locator('#type')).toHaveValue('Eishockey')
  await expect(page.locator('#category')).toHaveValue('Herren')
  await expect(page.locator('#color')).toHaveValue('Rot')
  await expect(page.locator('#size')).toHaveValue('44')
  await expect(page.locator('#quantity')).toHaveValue('3')
  await expect(page.locator('#storage-location')).toHaveValue('A2.1')

  // Erfolgsmeldung vor dem Navigationswechsel schließen
  await page.locator('.toast-success').getByRole('button', {
    name: 'Benachrichtigung schließen',
  }).click()

  // ==================================================
  // 5. AKTUALISIERTE LAGERKAPAZITÄTEN PRÜFEN
  // ==================================================

  await regaleButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  await expect(getSlot('A1.1')).toHaveClass(/storage-slot--empty/)

  await expect(getSlot('A1.1').locator('.storage-count'))
    .toHaveText('0/10')

  await expect(page.locator('.storage-summary'))
    .toContainText('10 / 90 Slot(s) belegt')

  await page.getByRole('button', {
    name: 'Regal B',
    exact: true,
  }).click()

  await expect(getSlot('B1.1')).toHaveClass(/storage-slot--partial/)

  await expect(getSlot('B1.1').locator('.storage-count'))
    .toHaveText('4/10')

  await expect(page.locator('.storage-summary'))
    .toContainText('4 / 90 Slot(s) belegt')

  // ==================================================
  // 6. BISHERIGES REGALFACH BEIBEHALTEN
  // ==================================================

  await bestandButton.click()

  await expect(page).toHaveURL(/\/skates$/)

  await editButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  await page.getByRole('button', {
    name: 'Regal B',
    exact: true,
  }).click()

  await expect(getSlot('B1.1'))
    .toContainText('Aktuelles Regalfach')

  await getSlot('B1.1').click()

  await expect(page).toHaveURL(/\/skates$/)
  await expect(cells.nth(8).locator('span')).toHaveText('B1.1')

  // Keine zusätzliche PATCH-Anfrage bei unverändertem Lagerort
  expect(storageRequests).toBe(2)

  // ==================================================
  // 7. LAGERORTWECHSEL ABBRECHEN
  // ==================================================

  await editButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  await page.getByRole('button', {
    name: /abbrechen/i,
  }).click()

  await expect(page).toHaveURL(/\/skates$/)
  await expect(cells.nth(8).locator('span')).toHaveText('B1.1')

  expect(storageRequests).toBe(2)

  // Bestand und begonnenes Formular weiterhin unverändert erhalten
  await expectInventory()

  await expect(page.locator('#size')).toHaveValue('44')
  await expect(page.locator('#quantity')).toHaveValue('3')
  await expect(page.locator('#storage-location')).toHaveValue('A2.1')

  // ==================================================
  // 8. ERNEUTES LADEN DER ANWENDUNG
  // ==================================================

  await page.reload()

  await expect(page).toHaveURL(/\/skates$/)

  await expect(page.locator('#bestand tbody tr')).toHaveCount(3)

  await expect(cells.nth(8).locator('span')).toHaveText('B1.1')

  await expectInventory()

  await expect(page.locator('.toast-error')).toHaveCount(0)

  expect(storageRequests).toBe(2)
})

// TEST #3

test('Schlittschuhe ausleihen, zurückgeben und löschen sowie Lagerkapazität prüfen', async ({ page }) => {
  // Vorhandenen Schlittschuhbestand für den Ausleihvorgang vorbereiten
  const skate = {
    id: 1,
    type: 'Eiskunstlauf',
    category: 'Damen',
    color: 'Weiß',
    size: 38,
    totalQuantity: 2,
    availableQuantity: 2,
    storageLocation: 'A1.1',
  }

  const rentals = []
  const returnCode = 'ABCD-EFGH'

  let rentalRequests = 0
  let returnRequests = 0
  let deleteRequests = 0

  // Löschzustand des simulierten Schlittschuhbestands verwalten
  let skateDeleted = false

  // Testdaten für alle 27 Regalfächer erzeugen
  const allSlots = ['A', 'B', 'C'].flatMap(shelf =>
    [1, 2, 3].flatMap(row =>
      [1, 2, 3].map(column => `${shelf}${row}.${column}`)
    )
  )

  // API-Aufrufe unabhängig von der tatsächlichen Datenbank behandeln
  await page.route('**/api/**', async route => {
    const request = route.request()
    const method = request.method()
    const path = new URL(request.url()).pathname

    const json = (data, status = 200) =>
      route.fulfill({ status, json: data })

    // Vorhandenen Bestand nur bis zur erfolgreichen Löschung zurückgeben
    if (path === '/api/skates' && method === 'GET') {
      return json(skateDeleted ? [] : [skate])
    }

    // Aktive Ausleihen laden
    if (path === '/api/rentals' && method === 'GET') {
      return json(rentals)
    }

    // Reservierte Lagerkapazität anhand der Gesamtmenge berechnen
    if (path === '/api/storage' && method === 'GET') {
      return json(allSlots.map((code, index) => {
        const occupiedPairs = !skateDeleted && code === skate.storageLocation
          ? skate.totalQuantity
          : 0

        return {
          id: index + 1,
          code,
          maxCapacity: 10,
          occupiedPairs,
          freeCapacity: 10 - occupiedPairs,
        }
      }))
    }

    // Ausleihe speichern und vollständige Ausleihdaten zurückgeben
    if (path === '/api/rentals' && method === 'POST') {
      rentalRequests++

      const { skateId } = request.postDataJSON()

      if (skateId !== skate.id || skate.availableQuantity <= 0) {
        return json({
          title: 'Konflikt bei der Verarbeitung',
          detail: 'Schlittschuhe aktuell nicht verfügbar.',
          status: 409,
        }, 409)
      }

      skate.availableQuantity--

      const rental = {
        id: 11,
        skateId: skate.id,
        type: skate.type,
        category: skate.category,
        color: skate.color,
        size: skate.size,
        rentedAt: '2026-12-03T14:30:00Z',
        returnCode,
      }

      rentals.push(rental)

      return json(rental, 201)
    }

    // Rückgabe durchführen und aktuelle Rückgabeinformationen liefern
    if (path === '/api/rentals/return' && method === 'POST') {
      returnRequests++

      const data = request.postDataJSON()

      const rentalIndex = rentals.findIndex(
        rental => rental.returnCode === data.returnCode
      )

      // Unbekannte oder bereits verwendete Rückgabecodes ablehnen
      if (rentalIndex === -1) {
        return json({
          title: 'Ausleihe nicht gefunden',
          detail: 'Kein aktiver Ausleihvorgang mit diesem Rückgabecode gefunden.',
          status: 404,
        }, 404)
      }

      // Verfügbarkeit wiederherstellen und aktive Ausleihe entfernen
      skate.availableQuantity++
      rentals.splice(rentalIndex, 1)

      return json({
        skateId: skate.id,
        type: skate.type,
        category: skate.category,
        color: skate.color,
        size: skate.size,
        storageLocation: skate.storageLocation,
      })
    }

    // Vollständige Bestandslöschung unter Berücksichtigung aktiver Ausleihen
    if (path === `/api/skates/${skate.id}` && method === 'DELETE') {
      deleteRequests++

      // Bereits gelöschten Bestand nicht erneut löschen
      if (skateDeleted) {
        return json({
          title: 'Schlittschuhe nicht gefunden',
          detail: `Schlittschuh-ID #${skate.id} existiert nicht.`,
          status: 404,
        }, 404)
      }

      // Löschung bei fehlender Verfügbarkeit oder aktiver Ausleihe verhindern
      if (
        skate.availableQuantity !== skate.totalQuantity ||
        rentals.some(rental => rental.skateId === skate.id)
      ) {
        return json({
          title: 'Konflikt bei der Verarbeitung',
          detail: 'Schlittschuhe können nur gelöscht werden, wenn alle Paare verfügbar sind.',
          status: 409,
        }, 409)
      }

      // Bestand entfernen und erfolgreiche Löschung ohne Antwortinhalt bestätigen
      skateDeleted = true

      return route.fulfill({
        status: 204,
      })
    }

    return route.fulfill({
      status: 404,
      body: 'Nicht gefunden',
    })
  })

  // Anwendung öffnen und vorhandenen Bestand laden
  await page.goto('/')

  await expect(page).toHaveURL(/\/skates$/)

  const navbar = page.locator('.navbar')
  const row = page.locator('#bestand tbody tr')
  const stats = page.locator('.stat-card strong')
  const dialog = page.locator('.rental-dialog')

  const bestandButton = navbar.getByRole('button', {
    name: 'Schlittschuhbestand',
    exact: true,
  })

  const ausleiheButton = navbar.getByRole('button', {
    name: 'Ausleihe & Rückgabe',
    exact: true,
  })

  const regaleButton = navbar.getByRole('button', {
    name: 'Regalübersicht',
    exact: true,
  })

  // Bestandskennzahlen gemeinsam überprüfen
  async function expectInventory(available, rented) {
    await expect(stats.nth(0)).toHaveText('2')
    await expect(stats.nth(1)).toHaveText(String(available))
    await expect(stats.nth(2)).toHaveText(String(rented))

    await expect(row.locator('.availability'))
      .toHaveText(String(available))
  }

  // Erfolgsmeldung bei Bedarf vor einem Navigationswechsel schließen
  async function closeSuccessToast() {
    const toast = page.locator('.toast-success')

    if (await toast.isVisible()) {
      await toast.getByRole('button', {
        name: 'Benachrichtigung schließen',
      }).click()
    }
  }

  await expect(row).toHaveCount(1)
  await expectInventory(2, 0)

  // ==================================================
  // 1. AUSLEIHDIALOG ÖFFNEN
  // ==================================================

  await row.getByRole('button', {
    name: 'Schlittschuhe aus Bestand #1 ausleihen',
    exact: true,
  }).click()

  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Bestand #1')

  // Öffnen des Dialogs darf noch keine Ausleihe auslösen
  expect(rentalRequests).toBe(0)

  // ==================================================
  // 2. AUSLEIHE BESTÄTIGEN
  // ==================================================

  const rentalRequest = page.waitForRequest(request =>
    new URL(request.url()).pathname === '/api/rentals' &&
    request.method() === 'POST'
  )

  await dialog.getByRole('button', {
    name: 'Ausleihe bestätigen',
    exact: true,
  }).click()

  expect((await rentalRequest).postDataJSON()).toEqual({
    skateId: 1,
  })

  // Erfolgreiche Ausleihe und Rückgabecode anzeigen
  await expect(dialog.locator('.return-code'))
    .toHaveText(returnCode)

  await expect(
    dialog.getByRole('heading', {
      name: 'Ausleihe erfolgreich',
    })
  ).toBeVisible()

  await expect(
    dialog.getByRole('button', {
      name: 'Beleg drucken',
      exact: false,
    })
  ).toBeVisible()

  await dialog.getByRole('button', {
    name: 'Verstanden',
    exact: true,
  }).click()

  await expect(dialog).not.toBeVisible()

  await expectInventory(1, 1)
  await closeSuccessToast()

  // Löschung während einer aktiven Ausleihe verhindern
  const deleteButton = row.getByRole('button', {
    name: 'Bestand #1 löschen',
    exact: true,
  })

  await expect(deleteButton).toBeDisabled()

  expect(deleteRequests).toBe(0)

  // ==================================================
  // 3. AKTIVE AUSLEIHEN ANZEIGEN UND SUCHEN
  // ==================================================

  // Über die Kennzahl zur Ausleihübersicht wechseln
  await page.getByRole('button', {
    name: /Ausgeliehen/,
  }).click()

  await expect(page).toHaveURL(/\/rentals$/)

  await expect(ausleiheButton)
    .toHaveAttribute('aria-current', 'page')

  const rentalRows = page.locator('#ausleihen tbody tr')
  const search = page.locator('#rental-search')

  await expect(rentalRows).toHaveCount(1)

  await expect(rentalRows.first().locator('.return-code'))
    .toHaveText(returnCode)

  // Ausleihe anhand ihrer Ausleih-ID suchen
  await search.fill('11')
  await expect(rentalRows).toHaveCount(1)

  // Ausleihe anhand ihrer Bestands-ID suchen
  await search.fill('1')
  await expect(rentalRows).toHaveCount(1)

  // Nicht vorhandene ID suchen
  await search.fill('999')

  await expect(page.locator('#ausleihen'))
    .toContainText('Keine passenden Ausleihen gefunden.')

  // Suche zurücksetzen und vollständige Ausleihliste anzeigen
  await page.getByRole('button', {
    name: 'Zurücksetzen',
    exact: true,
  }).click()

  await expect(rentalRows).toHaveCount(1)

  // ==================================================
  // 4. RESERVIERTE LAGERKAPAZITÄT PRÜFEN
  // ==================================================

  await regaleButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  const slot = page.locator('.storage-slot').filter({
    has: page.getByText('A1.1', { exact: true }),
  })

  // Ausgeliehene Paare geben keine reservierte Lagerkapazität frei
  await expect(slot.locator('.storage-count'))
    .toHaveText('2/10')

  await expect(slot.locator('.storage-free'))
    .toContainText('8 Slot(s) frei')

  await expect(slot.locator('.storage-rented'))
    .toHaveText('davon 1 Paar(e) aktuell ausgeliehen')

  // Aktive Ausleihe auch nach erneutem Laden erhalten
  await page.reload()

  await expect(slot.locator('.storage-rented'))
    .toHaveText('davon 1 Paar(e) aktuell ausgeliehen')

  // ==================================================
  // 5. SCHLITTSCHUHE ZURÜCKGEBEN
  // ==================================================

  await ausleiheButton.click()

  await expect(page).toHaveURL(/\/rentals$/)

  await expect(rentalRows).toHaveCount(1)

  const returnInput = page.locator('#return-code')

  const returnButton = page.getByRole('button', {
    name: 'Zurückgeben',
    exact: true,
  })

  await expect(returnButton).toBeDisabled()

  // Rückgabecode ohne Bindestrich und mit Kleinbuchstaben eingeben
  await returnInput.fill('abcdefgh')

  await expect(returnInput).toHaveValue(returnCode)
  await expect(returnButton).toBeEnabled()

  // POST-Anfrage zur Überprüfung des Rückgabecodes erfassen
  const returnRequest = page.waitForRequest(request =>
    new URL(request.url()).pathname === '/api/rentals/return' &&
    request.method() === 'POST'
  )

  await returnButton.click()

  expect((await returnRequest).postDataJSON()).toEqual({
    returnCode,
  })

  // Rückgabebestätigung mit aktuellem Regalfach überprüfen
  const returnDialog = page.locator('.return-success-dialog')

  await expect(returnDialog).toBeVisible()

  await expect(returnDialog)
    .toContainText('Rückgabe erfolgreich!')

  await expect(returnDialog.locator('.return-location-display strong'))
    .toHaveText('A1.1')

  await expect(returnDialog.locator('.return-skate-details'))
    .toContainText('Bestand #1')

  // Rückgabebestätigung schließen
  await returnDialog.getByRole('button', {
    name: 'Verstanden',
    exact: true,
  }).click()

  await expect(returnDialog).not.toBeVisible()

  // Formular für die nächste Rückgabe vorbereiten
  await expect(returnInput).toHaveValue('')
  await expect(returnInput).toBeFocused()
  await expect(returnButton).toBeDisabled()

  // Abgeschlossene Ausleihe aus der Ausleihliste entfernen
  await expect(rentalRows).toHaveCount(0)

  await expect(page.locator('#ausleihen'))
    .toContainText('Aktuell sind keine Schlittschuhe ausgeliehen.')

  await expect(page.locator('.search-result-count'))
    .toHaveText('0 von 0 aktiven Ausleihen')

  await closeSuccessToast()

  // ==================================================
  // 6. BESTAND UND LAGERKAPAZITÄT NACH RÜCKGABE PRÜFEN
  // ==================================================

  await bestandButton.click()

  await expect(page).toHaveURL(/\/skates$/)

  // Verfügbarer Bestand muss vollständig wiederhergestellt sein
  await expectInventory(2, 0)

  await regaleButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  // Reservierte Lagerkapazität bleibt durch die Rückgabe unverändert
  await expect(slot.locator('.storage-count'))
    .toHaveText('2/10')

  await expect(slot.locator('.storage-free'))
    .toContainText('8 Slot(s) frei')

  // Hinweis auf ausgeliehene Paare muss verschwunden sein
  await expect(slot.locator('.storage-rented'))
    .toHaveCount(0)

  // ==================================================
  // 7. ERNEUTES LADEN DER ANWENDUNG
  // ==================================================

  await page.reload()

  await expect(slot.locator('.storage-count'))
    .toHaveText('2/10')

  await expect(slot.locator('.storage-rented'))
    .toHaveCount(0)

  await ausleiheButton.click()

  await expect(page).toHaveURL(/\/rentals$/)
  await expect(rentalRows).toHaveCount(0)

  await bestandButton.click()

  await expect(page).toHaveURL(/\/skates$/)
  await expectInventory(2, 0)

  await expect(page.locator('.toast-error')).toHaveCount(0)

  // ==================================================
  // 8. BESTANDSLÖSCHUNG ABBRECHEN
  // ==================================================

  // Vollständig verfügbaren Bestand zur Löschung freigeben
  await expect(deleteButton).toBeEnabled()

  await deleteButton.click()

  const deletionDialog = page.locator('.delete-dialog')

  await expect(deletionDialog).toBeVisible()

  await expect(deletionDialog.getByRole('heading', {
    name: 'Schlittschuhe löschen?',
  })).toBeVisible()

  await expect(deletionDialog.locator('.delete-skate-details'))
    .toContainText('Bestand #1')

  await expect(deletionDialog.locator('.delete-skate-details'))
    .toContainText('Regalfach: A1.1')

  await expect(deletionDialog.locator('.delete-skate-details'))
    .toContainText('Gesamtbestand: 2')

  await expect(deletionDialog.locator('.delete-dialog-warning'))
    .toContainText('Die Löschung kann nicht rückgängig gemacht werden.')

  // Unbeabsichtigte Löschung durch sicheren Standardfokus verhindern
  const cancelDeletionButton = deletionDialog.getByRole('button', {
    name: 'Abbrechen',
    exact: true,
  })

  await expect(cancelDeletionButton).toBeFocused()

  await cancelDeletionButton.click()

  await expect(deletionDialog).not.toBeVisible()
  await expect(row).toHaveCount(1)
  await expectInventory(2, 0)

  expect(deleteRequests).toBe(0)

  // ==================================================
  // 9. BESTAND VOLLSTÄNDIG LÖSCHEN
  // ==================================================

  await deleteButton.click()

  await expect(deletionDialog).toBeVisible()

  const deletionRequest = page.waitForRequest(request =>
    new URL(request.url()).pathname === '/api/skates/1' &&
    request.method() === 'DELETE'
  )

  await deletionDialog.getByRole('button', {
    name: 'Bestand löschen',
    exact: true,
  }).click()

  // Korrekten Löschendpunkt ohne Anfrageinhalt überprüfen
  expect((await deletionRequest).postData()).toBeNull()

  await expect(deletionDialog).not.toBeVisible()

  // Gelöschten Bestand aus der Bestandstabelle entfernen
  await expect(row).toHaveCount(0)

  await expect(page.locator('#bestand'))
    .toContainText('Keine Schlittschuhe vorhanden.')

  // Kennzahlen nach vollständiger Löschung aktualisieren
  await expect(stats.nth(0)).toHaveText('0')
  await expect(stats.nth(1)).toHaveText('0')
  await expect(stats.nth(2)).toHaveText('0')

  await expect(page.locator('.toast-success'))
    .toContainText('Bestand #1 erfolgreich gelöscht!')

  await closeSuccessToast()

  // ==================================================
  // 10. FREIGEGEBENE LAGERKAPAZITÄT ÜBERPRÜFEN
  // ==================================================

  await regaleButton.click()

  await expect(page).toHaveURL(/\/storage$/)

  await expect(slot.locator('.storage-count'))
    .toHaveText('0/10')

  await expect(slot.locator('.storage-free'))
    .toContainText('10 Slot(s) frei')

  await expect(slot.locator('.storage-rented'))
    .toHaveCount(0)

  // ==================================================
  // 11. GELÖSCHTEN ZUSTAND NACH ERNEUTEM LADEN PRÜFEN
  // ==================================================

  await page.reload()

  // Freigegebene Lagerkapazität muss erhalten bleiben
  await expect(slot.locator('.storage-count'))
    .toHaveText('0/10')

  await expect(slot.locator('.storage-free'))
    .toContainText('10 Slot(s) frei')

  // Keine aktiven Ausleihen nach Rückgabe und Bestandslöschung
  await ausleiheButton.click()

  await expect(page).toHaveURL(/\/rentals$/)
  await expect(rentalRows).toHaveCount(0)

  // Gelöschter Bestand darf nach erneutem Laden nicht wieder erscheinen
  await bestandButton.click()

  await expect(page).toHaveURL(/\/skates$/)

  await expect(row).toHaveCount(0)

  await expect(page.locator('#bestand'))
    .toContainText('Keine Schlittschuhe vorhanden.')

  await expect(stats.nth(0)).toHaveText('0')
  await expect(stats.nth(1)).toHaveText('0')
  await expect(stats.nth(2)).toHaveText('0')

  await expect(page.locator('.toast-error')).toHaveCount(0)

  // Genau eine Ausleihe, Rückgabe und Bestandslöschung wurden durchgeführt
  expect(rentalRequests).toBe(1)
  expect(returnRequests).toBe(1)
  expect(deleteRequests).toBe(1)
})