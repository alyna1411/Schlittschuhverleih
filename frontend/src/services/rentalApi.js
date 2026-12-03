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