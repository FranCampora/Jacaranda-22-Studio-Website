<script setup>
/**
 * =============================================================================
 * VISTA PRINCIPAL: App.vue
 * =============================================================================
 * ¿Qué hace esta parte del código?
 * Coordina la visualización de la aplicación Jacarandá 22 Studio:
 *   1. Muestra la pantalla de bienvenida con la animación del logo al ingresar.
 *   2. Permite revivir la animación en cualquier momento haciendo clic sobre el
 *      logo superior izquierdo, el cual ahora cuenta con animación propia
 *      (respiración analógica, ondas acústicas concéntricas y resplandor de válvula).
 *   3. Mantiene la consola de grabación y mezcla principal con sus 3 módulos:
 *      - Proyectos & Sesiones
 *      - Integrantes & Músicos
 *      - Reportes & Métricas
 *
 * PALABRAS RESERVADAS Y CARACTERÍSTICAS DE VUE/JS EMPLEADAS:
 * - import / from: Palabra reservada de JS para importar módulos y recursos externos.
 * - ref(): Función reactiva de Vue 3.
 * - const: Declara variables inmutables en su enlace.
 * - function: Declara funciones manipuladoras de eventos.
 * - true / false: Literales booleanos.
 * - v-if / v-show: Directivas condicionales de renderizado.
 * - @click, @keydown: Directivas para escuchar eventos de ratón y teclado de manera accesible.
 * - :class: Directiva para clases dinámicas reactivas.
 * - <Transition>: Componente integrado de Vue para transiciones fluidas de salida.
 * =============================================================================
 */

import { ref } from 'vue';
import ProyectosView from './components/ProyectosView.vue';
import IntegrantesView from './components/IntegrantesView.vue';
import ReportesView from './components/ReportesView.vue';
import IntroLogoLoader from './components/IntroLogoLoader.vue';
import logoUrl from './assets/logo.png';

// -----------------------------------------------------------------------------
// ESTADO REACTIVO: Control de la pantalla de carga / animación de entrada
// - mostrandoIntro (ref booleano): inicia en true para exhibir el loading al abrir el sitio.
// - esCargaInicial (ref booleano): true solo en la primera apertura para avanzar
//   automáticamente al completar la carga (100%). Al reabrir desde el logo queda en false.
// -----------------------------------------------------------------------------
const mostrandoIntro = ref(true);
const esCargaInicial = ref(true);

/**
 * FUNCIÓN: finalizarIntro()
 * ¿Qué hace? Cambia el estado reactivo 'mostrandoIntro' a false para ocultar la
 * pantalla de carga/animación y dar paso a la consola del estudio.
 * También marca esCargaInicial en false para futuras visualizaciones manuales.
 */
function finalizarIntro() {
  mostrandoIntro.value = false;
  esCargaInicial.value = false;
}

/**
 * FUNCIÓN: verIntro()
 * ¿Qué hace? Activa nuevamente la animación en pantalla completa
 * cuando el usuario hace clic o presiona Enter/Espacio en el logo superior izquierdo.
 */
function verIntro() {
  mostrandoIntro.value = true;
}

// -----------------------------------------------------------------------------
// ESTADO REACTIVO: Módulo o consola activa en la cabecera
// -----------------------------------------------------------------------------
const seccionActual = ref('proyectos');

/**
 * FUNCIÓN: cambiarSeccion(nuevaSeccion)
 * ¿Qué hace? Actualiza la pestaña activa para alternar entre Proyectos, Integrantes y Reportes.
 */
function cambiarSeccion(nuevaSeccion) {
  seccionActual.value = nuevaSeccion;
}
</script>

<template>
  <!--
    TRANSICIÓN: <Transition name="fade-intro">
    ¿Qué hace? Componente nativo de Vue que aplica una transición de desvanecimiento
    suave (fade-out) cuando 'mostrandoIntro' pasa de true a false.
  -->
  <Transition name="fade-intro">
    <!--
      COMPONENTE DE ANIMACIÓN / LOADING: <IntroLogoLoader>
      - v-if="mostrandoIntro": Se inserta en el DOM cuando mostrandoIntro es true.
      - :auto-advance="esCargaInicial": En la carga inicial entra automáticamente al llegar al 100%.
      - @continue="finalizarIntro": Escucha el evento 'continue' al finalizar la carga o presionar "Entrar al Estudio".
    -->
    <IntroLogoLoader
      v-if="mostrandoIntro"
      :auto-advance="esCargaInicial"
      @continue="finalizarIntro"
    />
  </Transition>

  <!--
    CONTENEDOR DE LA CONSOLA PRINCIPAL
    - v-show="!mostrandoIntro": Permanece disponible en el DOM y se visualiza
      cuando la animación introductoria se oculta.
  -->
  <div v-show="!mostrandoIntro" class="app-contenedor">
    <header class="barra-superior">
      <!--
        LOGO SUPERIOR IZQUIERDO Y MARCA (INTERACTIVO Y CON ANIMACIÓN PROPIA)
        - Al hacer clic (o presionar Enter/Espacio), ejecuta verIntro() para reproducir la animación.
        - Posee animación de respiración analógica, ondas acústicas y resplandor continuo.
      -->
      <div
        class="marca marca-interactiva"
        role="button"
        tabindex="0"
        aria-label="Jacarandá 22 Studio - Clic para ver la animación de bienvenida"
        title="Clic para ver la animación completa del logo"
        @click="verIntro"
        @keydown.enter="verIntro"
        @keydown.space.prevent="verIntro"
      >
        <div class="logo-contenedor-animado">
          <!-- Ondas acústicas concéntricas que pulsan periódicamente -->
          <span class="onda-acustica onda-1" aria-hidden="true"></span>
          <span class="onda-acustica onda-2" aria-hidden="true"></span>

          <!-- Imagen del logo con animación continua de respiración analógica y brillo -->
          <img :src="logoUrl" alt="Jacarandá 22 Studio" class="logo logo-vivo" />

          <!-- Resplandor de filamento/válvula analógica -->
          <span class="brillo-filamento" aria-hidden="true"></span>
        </div>

        <div class="marca-info">
          <div class="marca-titulo-contenedor">
            <span class="titulo-sitio">Jacarandá 22</span>
            <span class="badge-en-vivo" title="Consola activa">● LIVE</span>
          </div>
          <span class="subtitulo-sitio">Recording &amp; Mixing Studio</span>
        </div>
      </div>

      <!-- Navegación por consolas/módulos -->
      <nav class="navegacion" aria-label="Consola de navegación">
        <button
          type="button"
          :class="['pestaña', { activa: seccionActual === 'proyectos' }]"
          @click="cambiarSeccion('proyectos')"
        >
          <span>🎙️</span> Sesiones &amp; Proyectos
        </button>
        <button
          type="button"
          :class="['pestaña', { activa: seccionActual === 'integrantes' }]"
          @click="cambiarSeccion('integrantes')"
        >
          <span>🎚️</span> Equipo &amp; Músicos
        </button>
        <button
          type="button"
          :class="['pestaña', { activa: seccionActual === 'reportes' }]"
          @click="cambiarSeccion('reportes')"
        >
          <span>📊</span> Reportes &amp; Métricas
        </button>
      </nav>
    </header>

    <!-- Contenido principal según consola seleccionada -->
    <main class="contenido-principal">
      <ProyectosView v-if="seccionActual === 'proyectos'" />
      <IntegrantesView v-if="seccionActual === 'integrantes'" />
      <ReportesView v-if="seccionActual === 'reportes'" />
    </main>

    <!-- Pie de página original limpio -->
    <footer class="footer-estudio">
      <span>Jacarandá 22 Studio</span>
      <span>Panel</span>
    </footer>
  </div>
</template>

<style scoped>
/*
  TRANSICIONES Y ANIMACIONES DE LA PÁGINA
*/
.fade-intro-leave-active {
  transition: opacity 0.45s cubic-bezier(0.4, 0, 0.2, 1);
}
.fade-intro-leave-to {
  opacity: 0;
}

/* =============================================================================
   ESTILOS Y ANIMACIONES DEL LOGO SUPERIOR IZQUIERDO (PALETA CLARA JACARANDÁ)
   ============================================================================= */
.marca-interactiva {
  cursor: pointer;
  outline: none;
  border-radius: var(--radius-sm, 6px);
  padding: 0.25rem 0.5rem;
  transition: background-color 0.2s ease;
  user-select: none;
}

.marca-interactiva:hover {
  background-color: rgba(107, 79, 187, 0.08);
}

.marca-interactiva:focus-visible {
  outline: 2px solid var(--accent, #6b4fbb);
  outline-offset: 2px;
}

/* Contenedor relativo para alojar el logo y sus capas animadas */
.logo-contenedor-animado {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
}

/* Imagen del logo con respiración suave y fusión limpia sobre fondo claro */
.logo.logo-vivo {
  position: relative;
  z-index: 2;
  height: 40px;
  width: auto;
  object-fit: contain;
  display: block;
  mix-blend-mode: multiply;
  animation: logo-respiracion 3.6s ease-in-out infinite;
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.25s ease;
}

/* Ondas acústicas concéntricas en violeta Jacarandá */
.onda-acustica {
  position: absolute;
  inset: 0px;
  border-radius: 50%;
  border: 1.5px solid var(--accent-warm, #7c5cdb);
  opacity: 0;
  pointer-events: none;
  z-index: 1;
}

.onda-1 {
  animation: onda-expansion 3.6s ease-out infinite;
}

.onda-2 {
  animation: onda-expansion 3.6s ease-out infinite 1.8s;
}

/* Halo suave lavanda detrás del logo */
.brillo-filamento {
  position: absolute;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(124, 92, 219, 0.26) 0%, rgba(192, 132, 39, 0.1) 55%, transparent 100%);
  filter: blur(6px);
  z-index: 0;
  animation: brillo-valvular 3.6s ease-in-out infinite alternate;
  pointer-events: none;
}

/* Efecto al pasar el cursor (hover) por la marca */
.marca-interactiva:hover .logo.logo-vivo {
  transform: scale(1.12) rotate(-2deg);
  filter: drop-shadow(0 0 10px rgba(107, 79, 187, 0.45));
}

.marca-interactiva:hover .titulo-sitio {
  color: var(--accent, #6b4fbb);
  transition: color 0.2s ease;
}

.marca-interactiva:active .logo.logo-vivo {
  transform: scale(0.94);
}

/* Indicador de estado acústico LIVE */
.marca-titulo-contenedor {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.badge-en-vivo {
  font-family: var(--font-mono, monospace);
  font-size: 0.58rem;
  font-weight: 700;
  color: #047857;
  background: #ecfdf5;
  border: 1px solid #6ee7b7;
  padding: 0.1rem 0.35rem;
  border-radius: 4px;
  letter-spacing: 0.08em;
  display: inline-flex;
  align-items: center;
  animation: pulso-en-vivo 2s infinite ease-in-out;
}

/* =============================================================================
   KEYFRAMES DE ANIMACIÓN
   ============================================================================= */

@keyframes logo-respiracion {
  0%, 100% {
    transform: scale(1);
    filter: drop-shadow(0 2px 6px rgba(107, 79, 187, 0.18));
  }
  50% {
    transform: scale(1.05);
    filter: drop-shadow(0 4px 12px rgba(107, 79, 187, 0.36));
  }
}

@keyframes onda-expansion {
  0% {
    transform: scale(0.7);
    opacity: 0.65;
  }
  60% {
    opacity: 0.22;
  }
  100% {
    transform: scale(1.55);
    opacity: 0;
  }
}

@keyframes brillo-valvular {
  0% {
    opacity: 0.35;
    transform: scale(0.85);
  }
  100% {
    opacity: 0.85;
    transform: scale(1.2);
  }
}

@keyframes pulso-en-vivo {
  0%, 100% {
    opacity: 0.78;
  }
  50% {
    opacity: 1;
    box-shadow: 0 0 6px rgba(16, 185, 129, 0.3);
  }
}
</style>
