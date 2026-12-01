import { createRouter, createWebHistory } from 'vue-router'
import SkatesView from '../views/SkatesView.vue'
import StorageView from '../views/StorageView.vue'

// Router und verfügbare Anwendungsrouten konfigurieren
const router = createRouter({
  history: createWebHistory(),
  routes: [
    // Startseite zur Schlittschuhverwaltung weiterleiten
    { path: '/', redirect: '/skates' },

    // Schlittschuhbestand und Bestandserfassung
    { path: '/skates', name: 'bestand', component: SkatesView },

    // Regalübersicht und Regalfachauswahl
    { path: '/storage', name: 'regale', component: StorageView },
  ],
})

export default router