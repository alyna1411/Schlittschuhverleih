import { createRouter, createWebHistory } from 'vue-router'
import SkatesView from '../views/SkatesView.vue'
import RentalsView from '../views/RentalsView.vue'
import StorageView from '../views/StorageView.vue'

// Router und verfügbare Anwendungsrouten konfigurieren
const router = createRouter({
  history: createWebHistory(),
  routes: [
    // Startseite zur Schlittschuhverwaltung weiterleiten
    { path: '/', redirect: '/skates' },

    // Schlittschuhbestand und Bestandserfassung
    { path: '/skates', name: 'bestand', component: SkatesView },

    // Übersicht und Suche aktiver Ausleihen
    { path: '/rentals', name: 'ausleihe', component: RentalsView },

    // Regalübersicht und Regalfachauswahl
    { path: '/storage', name: 'regale', component: StorageView },
  ],
})

export default router