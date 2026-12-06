import { apiRequest } from './httpClient'

// Alle Schlittschuhe aus dem Bestand abrufen
export function getAllSkates() {
  return apiRequest('/skates')
}

// Neue Schlittschuhe zum Bestand hinzufügen
export function createSkate(data) {
  return apiRequest('/skates', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

// Schlittschuhpaare erhöhen oder reduzieren
export function updateSkateQuantity(id, data) {
  return apiRequest(`/skates/${id}/quantity`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

// Schlittschuhe in ein anderes Regalfach verschieben
export function updateSkateStorage(id, data) {
  return apiRequest(`/skates/${id}/storage`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

// Schlittschuhe aus dem Bestand löschen
export function deleteSkate(id) {
  return apiRequest(`/skates/${id}`, {
    method: 'DELETE',
  })
}