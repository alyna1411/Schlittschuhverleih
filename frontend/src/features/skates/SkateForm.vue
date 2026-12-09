<script setup>
import { ref, computed, watch } from 'vue'

// Ausgewähltes Regalfach und Zustand der Bestandserfassung übernehmen
const props = defineProps({
  selectedStorageLocation: { type: String, default: '' },
  isSubmitting: { type: Boolean, default: false },
})

// Bestandserfassung und Regalfachauswahl an die übergeordnete Ansicht weitergeben
const emit = defineEmits(['add-skate', 'choose-storage'])

// Formulardaten
const type = ref('Eiskunstlauf')
const category = ref('Damen')
const color = ref('Weiß')
const size = ref('')
const quantity = ref(1)
const storageLocation = computed(() => props.selectedStorageLocation)
const storageError = ref(false)
const quantityInput = ref(null)

// Fehlermeldung nach erfolgreicher Regalfachauswahl zurücksetzen
watch(storageLocation, (location) => {
  if (location) {
    storageError.value = false
  }
})

// Passende Farben zum gewählten Modell bestimmen
const availableColors = computed(() => {
  if (type.value === 'Eishockey') {
    return ['Rot']
  }

  if (type.value === 'Freizeit') {
    return ['Blau']
  }

  if (type.value === 'Eiskunstlauf') {
    if (category.value === 'Damen') {
      return ['Weiß']
    }

    if (category.value === 'Herren') {
      return ['Schwarz']
    }

    if (category.value === 'Kinder') {
      return ['Weiß', 'Schwarz']
    }
  }

  return []
})

// Kategorie bei Typwechsel anpassen
watch(type, (newType) => {
  if (newType === 'Freizeit') {
    category.value = 'Unisex'
  } else if (category.value === 'Unisex') {
    category.value = 'Damen'
  }
})

// Passende Farbe automatisch auswählen
watch([type, category], () => {
  if (!availableColors.value.includes(color.value)) {
    color.value = availableColors.value.length === 1
      ? availableColors.value[0]
      : ''
  }
})

// Benötigte Lagerkapazität vor der Regalfachauswahl prüfen
function chooseStorage() {
  if (props.isSubmitting) {
    return
  }

  if (!quantityInput.value?.reportValidity()) {
    return
  }

  emit('choose-storage', Number(quantity.value))
}

// Eingaben prüfen und Schlittschuhdaten weitergeben
function submitForm() {
  if (props.isSubmitting) {
    return
  }

  storageError.value = !storageLocation.value.trim()

  if (storageError.value) {
    return
  }

  const skateData = {
    type: type.value,
    category: category.value,
    color: color.value.trim(),
    size: Number(size.value),
    quantity: Number(quantity.value),
    storageLocation: storageLocation.value.trim().toUpperCase(),
  }

  if (
    !availableColors.value.includes(skateData.color) ||
    !Number.isInteger(skateData.size) ||
    skateData.size < 20 ||
    skateData.size > 55 ||
    !Number.isInteger(skateData.quantity) ||
    skateData.quantity < 1 ||
    skateData.quantity > 10 ||
    !/^[ABC][1-3]\.[1-3]$/.test(skateData.storageLocation)
  ) {
    return
  }

  emit('add-skate', skateData)
}

// Formular nach erfolgreichem Hinzufügen leeren
function resetForm() {
  // Gültige Modellkombination für weitere Bestandserfassungen beibehalten
  size.value = ''
  quantity.value = 1
  storageError.value = false
}

// Zurücksetzen des Formulars für die übergeordnete Ansicht bereitstellen
defineExpose({ resetForm })
</script>

<template>
  <form @submit.prevent="submitForm">
    <!-- Schlittschuhtyp -->
    <div class="form-group">
      <label for="type">Typ</label>
      <select id="type" v-model="type" :disabled="isSubmitting" required>
        <option value="Eiskunstlauf">Eiskunstlauf</option>
        <option value="Eishockey">Eishockey</option>
        <option value="Freizeit">Freizeit</option>
      </select>
    </div>

    <!-- Kategorie -->
    <div class="form-group">
      <label for="category">Kategorie</label>
      <select
        id="category"
        v-model="category"
        :disabled="type === 'Freizeit' || isSubmitting"
        required
      >
        <template v-if="type === 'Freizeit'">
          <option value="Unisex">Unisex</option>
        </template>
        <template v-else>
          <option value="Damen">Damen</option>
          <option value="Herren">Herren</option>
          <option value="Kinder">Kinder</option>
        </template>
      </select>
    </div>

    <!-- Farbe -->
    <div class="form-group">
      <label for="color">Farbe</label>
      <select
        id="color"
        v-model="color"
        :disabled="availableColors.length === 0 || isSubmitting"
        required
      >
        <option disabled value="">Bitte auswählen</option>
        <option
          v-for="availableColor in availableColors"
          :key="availableColor"
          :value="availableColor"
        >
          {{ availableColor }}
        </option>
      </select>
    </div>

    <!-- Schuhgröße -->
    <div class="form-group">
      <label for="size">Größe</label>
      <input
        id="size"
        v-model="size"
        type="number"
        min="20"
        max="55"
        step="1"
        placeholder="20–55"
        :disabled="isSubmitting"
        required
      />
    </div>

    <!-- Anzahl der Paare -->
    <div class="form-group">
      <label for="quantity">Anzahl</label>
      <input
        id="quantity"
        ref="quantityInput"
        v-model="quantity"
        type="number"
        min="1"
        max="10"
        step="1"
        placeholder="1–10"
        :disabled="isSubmitting"
        required
      />
    </div>

    <!-- Physisches Regalfach über die Regalübersicht auswählen -->
    <div class="form-group">
      <label for="storage-location">Regalfach</label>
      <div class="storage-picker-control">
        <input
          id="storage-location"
          class="return-input storage-picker-display"
          type="text"
          :value="storageLocation"
          placeholder="↗"
          readonly
          tabindex="-1"
          :aria-required="true"
          :aria-invalid="storageError"
          :aria-describedby="storageError ? 'storage-error' : undefined"
        />
        <button
          type="button"
          class="btn btn-secondary"
          :disabled="isSubmitting"
          @click="chooseStorage"
        >
          Regalfach wählen
        </button>
      </div>
      <p
        v-if="storageError"
        id="storage-error"
        class="storage-validation-error"
        role="alert"
      >
        Bitte wähle ein Regalfach aus.
      </p>
    </div>

    <!-- Hinzufügen-Button -->
    <button
      type="submit"
      class="btn btn-primary btn-full"
      :disabled="isSubmitting"
    >
      {{ isSubmitting ? 'Wird hinzugefügt …' : 'Hinzufügen' }}
    </button>
  </form>
</template>