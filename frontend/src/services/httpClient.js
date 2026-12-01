// Zentrale Funktion für HTTP-Anfragen an REST-API
export async function apiRequest(endpoint, options = {}) {
  const headers = new Headers(options.headers)

  // Content-Type nur setzen, wenn ein JSON-Request-Body gesendet wird
  if (options.body !== undefined && options.body !== null &&
      !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  // Anfrage ans Backend senden
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers,
  })

  // Fehlermeldungen des Backends auslesen
  if (!response.ok) {
    const error = await response.json().catch(() => null)

    throw new Error(
      error?.detail || `API-Anfrage fehlgeschlagen (HTTP ${response.status}).`
    )
  }

  // JSON-Antwort verarbeiten
  return response.json()
}