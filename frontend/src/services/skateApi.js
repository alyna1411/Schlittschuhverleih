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