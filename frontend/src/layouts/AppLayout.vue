<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'
import AppNavbar from './AppNavbar.vue'
import ToastNotification from '../components/ui/ToastNotification.vue'
import { useRentalSystem } from '../composables/useRentalSystem'

// Zugriff auf die Navigation und den zentralen Anwendungszustand
const route = useRoute()
const router = useRouter()
const system = useRentalSystem()

// Aktiven Navigationsbereich anhand der Route ermitteln
const activeSection = computed(() => {
  if (route.name === 'bestand') return 'bestand'
  if (route.name === 'ausleihe') return 'ausleihe'
  if (route.name === 'regale') return 'regale'
  return ''
})

// Fehlermeldungen gegenüber Erfolgsmeldungen priorisieren
const toastMessage = computed(() =>
  system.error.value || system.success.value
)

const toastType = computed(() =>
  system.error.value ? 'error' : 'success'
)

// Auswahlmodus beim Verlassen der Regalübersicht beenden
watch(() => route.name, (currentRoute, previousRoute) => {
  if (previousRoute === 'regale' &&
      currentRoute !== 'regale' &&
      system.selectingStorageLocation.value) {
    system.cancelStorageSelection()
  }
})

// Zum ausgewählten Navigationsbereich wechseln
async function selectSection(section) {
  const paths = {
    bestand: '/skates',
    ausleihe: '/rentals',
    regale: '/storage',
  }

  if (!paths[section]) return

  // Normale Navigation beendet eine laufende Regalfachauswahl
  system.cancelStorageSelection()

  await router.push(paths[section])
  window.scrollTo({ top: 0, behavior: 'instant' })
}

</script>

<template>
  <div class="app-layout">
    <!-- Hauptnavigation mit Hervorhebung des aktiven Bereichs -->
    <AppNavbar
      :active-section="activeSection"
      @select-section="selectSection"
    />

    <!-- Seiteninhalt und Erhalt des Erfassungsformulars -->
    <main class="main-content">
      <RouterView v-slot="{ Component }">
        <KeepAlive include="SkatesView">
          <component :is="Component" />
        </KeepAlive>
      </RouterView>
    </main>

    <!-- Zentrale Anzeige von Erfolgs- und Fehlermeldungen -->
    <ToastNotification
      :message="toastMessage"
      :type="toastType"
      @close="system.closeToast()"
    />
  </div>
</template>