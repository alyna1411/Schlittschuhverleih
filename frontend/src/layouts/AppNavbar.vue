<script setup>
// Aktiven Bereich von AppLayout übernehmen
defineProps({
  activeSection: {
    type: String,
    default: '',
  },
})

// Auswahl des Navigationsbereichs an AppLayout übergeben
const emit = defineEmits(['select-section'])
</script>

<template>
  <header class="navbar">
    <!-- Markenname und Logo -->
    <div class="navbar-brand">
      <span class="brand-icon" aria-hidden="true">❄</span>
      <span class="brand-text">Schlittschuhverleih</span>
    </div>

    <!-- Hauptnavigation der Anwendung -->
    <nav class="navbar-nav" aria-label="Hauptnavigation">
      <!-- Navigation zum Schlittschuhbestand -->
      <button
        type="button"
        class="nav-link"
        :class="{ active: activeSection === 'bestand' }"
        :aria-current="activeSection === 'bestand' ? 'page' : undefined"
        @click="emit('select-section', 'bestand')"
      >
        <span aria-hidden="true">⛸</span>
        Schlittschuhbestand
      </button>

      <!-- Navigation zur Ausleihübersicht und Rückgabe -->
      <button
        type="button"
        class="nav-link"
        :class="{ active: activeSection === 'ausleihe' }"
        :aria-current="activeSection === 'ausleihe' ? 'page' : undefined"
        @click="emit('select-section', 'ausleihe')"
      >
        <span aria-hidden="true">🔄</span>
        Ausleihe &amp; Rückgabe
      </button>

      <!-- Navigation zur Regalübersicht -->
      <button
        type="button"
        class="nav-link nav-link--storage"
        :class="{ active: activeSection === 'regale' }"
        :aria-current="activeSection === 'regale' ? 'page' : undefined"
        @click="emit('select-section', 'regale')"
      >
        <span aria-hidden="true">▤</span>
        Regalübersicht
      </button>
    </nav>
  </header>
</template>