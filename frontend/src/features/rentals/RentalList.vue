<script setup>
// Aktive Ausleihen und Zustand der Suchfunktion übernehmen
defineProps({
  rentals: {
    type: Array,
    required: true,
  },
  isFiltered: {
    type: Boolean,
    default: false,
  },
})

// Datumsformatierung für die deutsche Ortszeit vorbereiten
const rentalDateFormatter = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

// UTC-Zeitstempel auf deutsche Ortszeit formatieren
function formatRentalDate(utcDate) {
  return rentalDateFormatter.format(new Date(utcDate))
}
</script>

<template>
  <!-- Zwischen fehlenden Ausleihen und erfolgloser Suche unterscheiden -->
  <p v-if="rentals.length === 0" class="empty-message">
    {{ isFiltered
      ? 'Keine passenden Ausleihen gefunden.'
      : 'Aktuell sind keine Schlittschuhe ausgeliehen.'
    }}
  </p>

  <!-- Aktive Ausleihen mit zugehörigen Schlittschuhdaten anzeigen -->
  <div v-else class="table-wrapper">
    <table class="data-table">
      <thead>
        <tr>
          <th>Ausleih #</th>
          <th>Bestand #</th>
          <th>Typ</th>
          <th>Kategorie</th>
          <th>Größe</th>
          <th>Farbe</th>
          <th>Datum / Uhrzeit</th>
          <th>Rückgabecode</th>
        </tr>
      </thead>

      <tbody>
        <tr v-for="rental in rentals" :key="rental.id">
          <td>#{{ rental.id }}</td>
          <td>#{{ rental.skateId }}</td>
          <td>{{ rental.type }}</td>
          <td>{{ rental.category }}</td>
          <td>{{ rental.size }}</td>
          <td>{{ rental.color }}</td>
          <td>{{ formatRentalDate(rental.rentedAt) }} Uhr</td>
          <td>
            <span class="return-code">{{ rental.returnCode }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>