import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../../../frontend/src/services/httpClient.js'
import {
  getAllRentals,
  createRental,
} from '../../../../frontend/src/services/rentalApi.js'

// Zentralen HTTP-Client durch einen Mock ersetzen
vi.mock('../../../../frontend/src/services/httpClient.js', () => ({
  apiRequest: vi.fn(),
}))

// Mock-Funktionen vor jedem Test zurücksetzen
beforeEach(() => {
  vi.resetAllMocks()
})

describe('rentalApi', () => {
  // Aktive Ausleihen über den korrekten API-Endpunkt abrufen
  it('ruft alle aktiven Ausleihen ab', async () => {
    const rentals = [
      {
        id: 2,
        skateId: 6,
        type: 'Eishockey',
        category: 'Damen',
        color: 'Rot',
        size: 32,
        rentedAt: '2026-12-03T14:30:00Z',
        returnCode: 'ABCD-EFGH',
      },
      {
        id: 1,
        skateId: 3,
        type: 'Eiskunstlauf',
        category: 'Herren',
        color: 'Schwarz',
        size: 45,
        rentedAt: '2026-12-03T14:15:00Z',
        returnCode: 'JKLM-NPQR',
      },
    ]

    apiRequest.mockResolvedValue(rentals)

    const result = await getAllRentals()

    expect(apiRequest).toHaveBeenCalledOnce()
    expect(apiRequest).toHaveBeenCalledWith('/rentals')
    expect(result).toEqual(rentals)
  })

  // Leere Ausleihliste unverändert zurückgeben
  it('gibt eine leere Liste zurück, wenn keine aktiven Ausleihen vorliegen', async () => {
    apiRequest.mockResolvedValue([])

    const result = await getAllRentals()

    expect(apiRequest).toHaveBeenCalledOnce()
    expect(apiRequest).toHaveBeenCalledWith('/rentals')
    expect(result).toEqual([])
  })

  // Neue Ausleihe mittels POST und serialisierter Bestands-ID erstellen
  it('erstellt eine neue Schlittschuhausleihe', async () => {
    const data = {
      skateId: 6,
    }

    const createdRental = {
      id: 1,
      skateId: 6,
      type: 'Eishockey',
      category: 'Damen',
      color: 'Rot',
      size: 32,
      rentedAt: '2026-12-03T14:30:00Z',
      returnCode: 'ABCD-EFGH',
    }

    apiRequest.mockResolvedValue(createdRental)

    const result = await createRental(data)

    // Korrekten Endpunkt, HTTP-Methode und Anfrageinhalt überprüfen
    expect(apiRequest).toHaveBeenCalledOnce()
    expect(apiRequest).toHaveBeenCalledWith('/rentals', {
      method: 'POST',
      body: JSON.stringify(data),
    })

    // Ausleihdaten einschließlich Rückgabecode unverändert zurückgeben
    expect(result).toEqual(createdRental)
  })

  // Fehler beim Abrufen aktiver Ausleihen weitergeben
  it('gibt Fehler beim Abrufen aktiver Ausleihen weiter', async () => {
    apiRequest.mockRejectedValue(
      new Error('Ausleihen konnten nicht geladen werden.')
    )

    await expect(getAllRentals()).rejects.toThrow(
      'Ausleihen konnten nicht geladen werden.'
    )
  })

  // Fachliche Fehlermeldungen bei einer Ausleihe weitergeben
  it.each([
    'Schlittschuhe aktuell nicht verfügbar.',
    'Schlittschuhe existieren nicht.',
  ])('gibt Fehler beim Erstellen einer Ausleihe weiter: %s', async (message) => {
    const data = {
      skateId: 6,
    }

    apiRequest.mockRejectedValue(new Error(message))

    await expect(createRental(data)).rejects.toThrow(message)
  })
})