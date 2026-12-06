import { apiRequest } from './httpClient'

// Alle aktiven Schlittschuhausleihen abrufen
export function getAllRentals() {
  return apiRequest('/rentals')
}

// Schlittschuhe ausleihen und Rückgabecode erhalten
export function createRental(data) {
  return apiRequest('/rentals', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

// Schlittschuhe anhand des Rückgabecodes zurückgeben
export function returnSkate(data) {
  return apiRequest('/rentals/return', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}