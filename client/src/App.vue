<template>
  <div id="app">
    <UiToastHost />
    <router-view v-slot="{ Component, route }">
      <div v-if="errorOccurred" class="error-screen">
        <div class="error-container">
          <div class="error-icon">
            <i class="bi bi-exclamation-triangle-fill"></i>
          </div>
          <h2>Application Error</h2>
          <p>We encountered an unexpected issue. Please try again.</p>
          <button @click="reloadApp" class="reload-button">
            <i class="bi bi-arrow-clockwise"></i> Reload Application
          </button>
        </div>
      </div>

      <component :is="Component" v-else-if="route.meta.layout === 'blank'" />

      <PublicLayout v-else-if="route.meta.layout === 'public'">
        <component :is="Component" :key="route.path" />
      </PublicLayout>
    </router-view>
  </div>
</template>

<script>
import PublicLayout from "@/components/PublicLayout.vue";
import UiToastHost from "@/ui/UiToastHost.vue";

export default {
  components: {
    PublicLayout,
    UiToastHost,
  },
  data() {
    return {
      errorOccurred: false,
    };
  },
  errorCaptured(err, vm, info) {
    this.errorOccurred = true;
    console.error("Captured error:", err, "Component:", vm, "Info:", info);
    return false;
  },
  methods: {
    reloadApp() {
      window.location.reload();
    },
  },
};
</script>

<style>
/* App-level helpers kept intentionally small; most styling lives in src/styles */
select option {
  background-color: rgba(15, 23, 42, 0.95);
  color: #f3f4f6;
  padding: 10px;
}

/* Custom scrollbar */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

::-webkit-scrollbar-track {
  background: rgba(15, 23, 42, 0.6);
}

::-webkit-scrollbar-thumb {
  background: rgba(59, 130, 246, 0.6);
  border-radius: 4px;
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(59, 130, 246, 0.8);
}

/* Glow selection */
::selection {
  background: rgba(59, 130, 246, 0.3);
  color: #ffffff;
}

/* Error screen */
.error-screen {
  display: flex;
  justify-content: center;
  align-items: center;
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(9, 12, 20, 0.95);
  z-index: 9999;
}

.error-container {
  background: rgba(15, 23, 42, 0.8);
  border-radius: 12px;
  padding: 2.5rem;
  text-align: center;
  box-shadow: 0 0 40px rgba(59, 130, 246, 0.2);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(59, 130, 246, 0.2);
  max-width: 400px;
}

.error-icon {
  font-size: 3rem;
  color: #ef4444;
  margin-bottom: 1rem;
}

.error-container h2 {
  font-size: 1.5rem;
  margin-bottom: 0.5rem;
  color: #f3f4f6;
}

.error-container p {
  color: #94a3b8;
  margin-bottom: 1.5rem;
}

.reload-button {
  background: linear-gradient(90deg, #3b82f6, #60a5fa);
  color: white;
  border: none;
  border-radius: 8px;
  padding: 0.75rem 1.5rem;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  margin: 0 auto;
  transition: transform 0.2s, box-shadow 0.2s;
}

.reload-button:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.4);
}

</style>
