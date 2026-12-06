import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getAllSkates,
  createSkate,
  updateSkateQuantity,
  updateSkateStorage,
  deleteSkate,
} from '../../../../frontend/src/services/skateApi.js'
import { apiRequest } from '../../../../frontend/src/services/httpClient.js'

// Zentralen HTTP-Client durch einen Mock ersetzen
vi.mock('../../../../frontend/src/services/httpClient.js', () => ({
  apiRequest: vi.fn(),
}))

// Mock-Funktionen vor jedem Test zurücksetzen
beforeEach(() => {
  vi.resetAllMocks()
})

describe('skateApi', () => {
  // Vorhandene Schlittschuhbestände über den korrekten API-Endpunkt abrufen
  it('ruft alle Schlittschuhbestände ab', async () => {
    const skates = [
      {
        id: 1,
        type: 'Eiskunstlauf',
        category: 'Damen',
        color: 'Weiß',
        size: 38,
        totalQuantity: 4,
        availableQuantity: 4,
        storageLocation: 'A1.1',
      },
    ]

    apiRequest.mockResolvedValue(skates)

    const result = await getAllSkates()

    expect(apiRequest).toHaveBeenCalledOnce()
    expect(apiRequest).toHaveBeenCalledWith('/skates')
    expect(result).toEqual(skates)
  })

  // Neue Schlittschuhe mittels POST und serialisierten Formulardaten anlegen
  it('erstellt einen neuen Schlittschuhbestand', async () => {
    const data = {
      type: 'Eishockey',
      category: 'Herren',
      color: 'Rot',
      size: 42,
      quantity: 3,
      storageLocation: 'A1.3',
    }

    const createdSkate = {
      id: 2,
      type: 'Eishockey',
      category: 'Herren',
      color: 'Rot',
      size: 42,
      totalQuantity: 3,
      availableQuantity: 3,
      storageLocation: 'A1.3',
    }

    apiRequest.mockResolvedValue(createdSkate)

    const result = await createSkate(data)

    expect(apiRequest).toHaveBeenCalledOnce()
    expect(apiRequest).toHaveBeenCalledWith('/skates', {
      method: 'POST',
      body: JSON.stringify(data),
    })
    expect(result).toEqual(createdSkate)
  })

  // Fehler beim Abrufen der Schlittschuhbestände weitergeben
  it('gibt Fehler beim Abrufen der Schlittschuhbestände weiter', async () => {
    apiRequest.mockRejectedValue(
      new Error('Schlittschuhbestände konnten nicht geladen werden.')
    )

    await expect(getAllSkates()).rejects.toThrow(
      'Schlittschuhbestände konnten nicht geladen werden.'
    )
  })

  // Fachliche Fehlermeldungen bei der Bestandserfassung weitergeben
  it('gibt Fehler beim Erstellen eines Schlittschuhbestands weiter', async () => {
    const data = {
      type: 'Eiskunstlauf',
      category: 'Damen',
      color: 'Weiß',
      size: 38,
      quantity: 1,
      storageLocation: 'A1.1',
    }

    apiRequest.mockRejectedValue(
      new Error('Schlittschuhe existieren bereits im Regalfach.')
    )

    await expect(createSkate(data)).rejects.toThrow(
      'Schlittschuhe existieren bereits im Regalfach.'
    )
  })

  // Bestandsänderungen mittels PATCH und serialisierten Daten übermitteln
  it.each([
    ['increase', 2, 6],
    ['decrease', 2, 2],
  ])('ändert einen Schlittschuhbestand mittels %s', async (
    action,
    amount,
    expectedQuantity,
  ) => {
    const data = {
      amount,
      action,
    }

    const updatedSkate = {
      id: 1,
      type: 'Eiskunstlauf',
      category: 'Damen',
      color: 'Weiß',
      size: 38,
      totalQuantity: expectedQuantity,
      availableQuantity: expectedQuantity,
      storageLocation: 'A1.1',
    }

    apiRequest.mockResolvedValue(updatedSkate)

    const result = await updateSkateQuantity(1, data)

    // Korrekten Endpunkt, HTTP-Methode und Anfrageinhalt überprüfen
    expect(apiRequest).toHaveBeenCalledOnce()
    expect(apiRequest).toHaveBeenCalledWith('/skates/1/quantity', {
      method: 'PATCH',
      body: JSON.stringify(data),
    })

    // Aktualisierte Bestandsdaten unverändert zurückgeben
    expect(result).toEqual(updatedSkate)
  })

  // Fachliche Fehlermeldungen bei Bestandsänderungen weitergeben
  it('gibt Fehler bei einer Bestandsänderung weiter', async () => {
    const data = {
      amount: 1,
      action: 'increase',
    }

    apiRequest.mockRejectedValue(
      new Error('Das Regalfach hat nicht genügend freie Slots.')
    )

    await expect(updateSkateQuantity(1, data)).rejects.toThrow(
      'Das Regalfach hat nicht genügend freie Slots.'
    )
  })

  // Lagerortwechsel mittels PATCH und serialisierten Daten übermitteln
  it('aktualisiert den Lagerort eines Schlittschuhbestands', async () => {
    const data = {
      storageLocation: 'B1.1',
    }

    const updatedSkate = {
      id: 1,
      type: 'Eiskunstlauf',
      category: 'Damen',
      color: 'Weiß',
      size: 38,
      totalQuantity: 4,
      availableQuantity: 2,
      storageLocation: 'B1.1',
    }

    apiRequest.mockResolvedValue(updatedSkate)

    const result = await updateSkateStorage(1, data)

    // Korrekten Endpunkt, HTTP-Methode und Anfrageinhalt überprüfen
    expect(apiRequest).toHaveBeenCalledOnce()
    expect(apiRequest).toHaveBeenCalledWith('/skates/1/storage', {
      method: 'PATCH',
      body: JSON.stringify(data),
    })

    // Aktualisierte Bestandsdaten unverändert zurückgeben
    expect(result).toEqual(updatedSkate)
  })

  // Fachliche Fehlermeldungen beim Lagerortwechsel weitergeben
  it.each([
    'Das Regalfach hat nicht genügend freie Slots.',
    'Schlittschuhe existieren bereits im Regalfach.',
  ])('gibt Fehler beim Lagerortwechsel weiter: %s', async (message) => {
    const data = {
      storageLocation: 'B1.1',
    }

    apiRequest.mockRejectedValue(new Error(message))

    await expect(updateSkateStorage(1, data)).rejects.toThrow(message)
  })

  // Schlittschuhbestand mittels DELETE ohne Anfrageinhalt löschen
  it('löscht einen Schlittschuhbestand', async () => {
    apiRequest.mockResolvedValue(null)

    const result = await deleteSkate(1)

    expect(apiRequest).toHaveBeenCalledOnce()
    expect(apiRequest).toHaveBeenCalledWith('/skates/1', {
      method: 'DELETE',
    })

    expect(result).toBeNull()
  })

  // Fachliche Fehlermeldung bei unzulässiger Löschung weitergeben
  it('gibt Fehler bei einer Bestandslöschung weiter', async () => {
    const message =
      'Schlittschuhe können nur gelöscht werden, wenn alle Paare verfügbar sind.'

    apiRequest.mockRejectedValue(new Error(message))

    await expect(deleteSkate(1)).rejects.toThrow(message)
  })
})