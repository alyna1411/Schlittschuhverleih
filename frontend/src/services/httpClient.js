// Verständliche Fehlermeldung aus der Backend-Antwort ermitteln
function getErrorMessage(problem, status) {
  // Konkrete fachliche Fehlermeldung bevorzugen
  if (typeof problem?.detail === 'string' && problem.detail.trim()) {
    return problem.detail
  }

  // Meldungen der automatischen DTO-Validierung zusammenführen
  if (problem?.errors && typeof problem.errors === 'object') {
    const messages = Object.values(problem.errors)
      .flat()
      .filter(message =>
        typeof message === 'string' && message.trim()
      )

    if (messages.length > 0) {
      return [...new Set(messages)].join(' ')
    }
  }

  // Allgemeinen Problemtitel verwenden, wenn keine Details vorliegen
  if (typeof problem?.title === 'string' && problem.title.trim()) {
    return problem.title
  }

  // Standardmeldung bei fehlenden oder ungültigen Fehlerinformationen
  return `API-Anfrage fehlgeschlagen (HTTP ${status}).`
}

// Zentrale Funktion für HTTP-Anfragen an REST-API
export async function apiRequest(endpoint, options = {}) {
  const headers = new Headers(options.headers)

  // Content-Type nur setzen, wenn ein JSON-Request-Body gesendet wird
  if (
    options.body !== undefined &&
    options.body !== null &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json')
  }

  let response

  // Anfrage ans Backend senden und Netzwerkfehler verständlich melden
  try {
    response = await fetch(`/api${endpoint}`, {
      ...options,
      headers,
    })
  } catch {
    throw new Error(
      'Keine Verbindung zum Server möglich. Bitte versuche es erneut.'
    )
  }

  // Fehlermeldungen des Backends auslesen
  if (!response.ok) {
    const problem = await response.json().catch(() => null)

    throw new Error(getErrorMessage(problem, response.status))
  }

  // Erfolgreiche Antworten ohne Inhalt verarbeiten
  if (response.status === 204) {
    return null
  }

  // JSON-Antwort verarbeiten und ungültige Antworten verständlich melden
  try {
    return await response.json()
  } catch {
    throw new Error(
      'Der Server hat eine ungültige Antwort zurückgegeben.'
    )
  }
}