import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../../../frontend/src/services/httpClient.js'

// Globale Mock-Funktionen nach jedem Test zurücksetzen
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('httpClient', () => {
  // GET-Anfrage an den korrekten API-Pfad senden
  it('ruft JSON-Daten über den API-Pfad ab', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
        },
      })
    )

    vi.stubGlobal('fetch', fetchMock)

    const result = await apiRequest('/storage')

    expect(result).toEqual([])
    expect(fetchMock).toHaveBeenCalledOnce()

    const [url, options] = fetchMock.mock.calls[0]

    expect(url).toBe('/api/storage')
    expect(options.headers.has('Content-Type')).toBe(false)
  })

  // POST-Anfrage mit JSON-Body und automatisch gesetztem Content-Type senden
  it('sendet JSON an den API-Pfad', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 7 }), {
        status: 201,
        headers: {
          'Content-Type': 'application/json',
        },
      })
    )

    vi.stubGlobal('fetch', fetchMock)

    const body = JSON.stringify({ size: 38 })

    const result = await apiRequest('/skates', {
      method: 'POST',
      body,
    })

    expect(result).toEqual({ id: 7 })
    expect(fetchMock).toHaveBeenCalledOnce()

    const [url, options] = fetchMock.mock.calls[0]

    expect(url).toBe('/api/skates')
    expect(options.method).toBe('POST')
    expect(options.body).toBe(body)
    expect(options.headers.get('Content-Type')).toBe('application/json')
  })

  // Explizit gesetzte HTTP-Header nicht überschreiben
  it('behält bereits gesetzte HTTP-Header bei', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 7 }), {
        status: 201,
        headers: {
          'Content-Type': 'application/json',
        },
      })
    )

    vi.stubGlobal('fetch', fetchMock)

    await apiRequest('/skates', {
      method: 'POST',
      body: JSON.stringify({ size: 38 }),
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Accept': 'application/json',
      },
    })

    expect(fetchMock).toHaveBeenCalledOnce()

    const [, options] = fetchMock.mock.calls[0]

    expect(options.headers.get('Content-Type'))
      .toBe('application/json; charset=utf-8')

    expect(options.headers.get('Accept'))
      .toBe('application/json')
  })

  // Fehlermeldung aus der Backend-Antwort übernehmen
  it('zeigt die Fehlermeldung des Backends', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({
          detail: 'Lagerorte konnten nicht geladen werden.',
        }), {
          status: 500,
          headers: {
            'Content-Type': 'application/problem+json',
          },
        })
      )
    )

    await expect(
      apiRequest('/storage')
    ).rejects.toThrow('Lagerorte konnten nicht geladen werden.')
  })

  // Standardfehlermeldung bei fehlender JSON-Fehlerantwort verwenden
  it('zeigt eine Standardfehlermeldung bei HTTP-Fehlern', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, { status: 502 })
      )
    )

    await expect(
      apiRequest('/storage')
    ).rejects.toThrow('API-Anfrage fehlgeschlagen (HTTP 502).')
  })
})