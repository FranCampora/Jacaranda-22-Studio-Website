<script setup>
/**
 * =============================================================================
 * COMPONENTE: IntroLogoLoader.vue
 * =============================================================================
 * ¿Qué hace este componente?
 * Implementa la pantalla de inicio con la animación completa de construcción y
 * revelado del logo de Jacarandá 22 Studio.
 * Sigue la mecánica cíclica de 5600ms:
 *   1. DIBUJO (0ms - 3100ms): Los contornos vectoriales SVG se autoconstruyen
 *      progresivamente mediante stroke-dashoffset con curva cosenoidal.
 *   2. CROSSFADE (3100ms - 3800ms): Transición cruzada suave de 700ms donde la
 *      línea se desvanece y el logo con colores originales y la imagen se revelan.
 *   3. SOSTÉN / HOLD (3800ms - 5000ms): El logo completo se mantiene estático y visible.
 *   4. DESVANECIMIENTO / RESET (5000ms - 5600ms): Fade-out para reiniciar el ciclo
 *      o dar paso a la consola del estudio.
 *
 * PALABRAS RESERVADAS Y CARACTERÍSTICAS UTILIZADAS:
 * - import / from: Palabra reservada de ECMAScript para importar dependencias y utilidades de módulos.
 * - ref: Función de reactividad de Vue 3. Encapsula un valor reactivo primitivo u objeto accesible vía .value.
 * - onMounted: Hook de ciclo de vida de Vue que se ejecuta cuando el componente se ha insertado en el DOM.
 * - onUnmounted: Hook de ciclo de vida que se ejecuta al destruir el componente para liberar memoria y recursos.
 * - defineEmits: Macro del compilador de Vue para declarar los eventos personalizados que el componente emite hacia el padre.
 * - defineProps: Macro del compilador de Vue para declarar las propiedades (parámetros) recibidas desde el padre.
 * - const / let: Palabras reservadas para declarar variables inmutables (const) o reasignables (let) con ámbito de bloque.
 * - function / return: Palabras reservadas para declarar funciones y retornar un resultado de la ejecución.
 * - async / await: Palabras reservadas para gestionar promesas asíncronas de manera secuencial y legible.
 * - try / catch: Estructura para captura y control de excepciones en tiempo de ejecución.
 * =============================================================================
 */

import { ref, onMounted, onUnmounted } from 'vue';
import logoUrl from '../assets/logo.png'; // Ruta al activo raster del logo

// Eventos emitidos hacia el componente padre (App.vue)
const emit = defineEmits(['finish', 'continue']);

// Propiedades recibidas desde el componente padre
const props = defineProps({
  autoAdvance: {
    type: Boolean,
    default: false // Si es true, avanza automáticamente a la consola al terminar un ciclo completo
  }
});

// -----------------------------------------------------------------------------
// VARIABLES REACTIVAS (ref)
// Cada una mantiene un estado reactivo que actualiza la UI al cambiar su .value
// -----------------------------------------------------------------------------
const sectionRef = ref(null);         // Referencia al elemento <section> en el DOM
const svgRef = ref(null);             // Referencia al elemento <svg> en el DOM
const isPaused = ref(false);          // Estado booleano: indica si la animación está en pausa
const isReducedMotion = ref(false);   // Estado booleano: indica si el usuario activó "movimiento reducido"
const rasterLoaded = ref(false);      // Estado booleano: true cuando logo.png se decodificó con éxito
const rasterError = ref(false);       // Estado booleano: fallback en caso de error al cargar el raster

// -----------------------------------------------------------------------------
// CONSTANTES DE CRONOGRAMA Y TIEMPOS (en milisegundos)
// -----------------------------------------------------------------------------
const CYCLE_DURATION = 5600;     // Duración total de un ciclo de animación
const DRAW_DURATION = 2650;      // Tiempo individual que tarda cada contorno en dibujarse
const CROSSFADE_START = 3100;    // Instante en que comienza el fundido cruzado a color
const CROSSFADE_DURATION = 700;  // Duración del fundido cruzado (de línea a relleno)
const HOLD_END = 5000;           // Instante en que finaliza el tiempo de sostén del logo
const FADE_OUT_DURATION = 600;   // Duración del desvanecimiento final antes del reseteo

// Variables internas del bucle de animación
let rafId = null;        // Identificador numérico retornado por requestAnimationFrame para poder cancelarlo
let lastTimestamp = 0;   // Marca de tiempo del frame anterior para calcular delta time sin desfasajes
let elapsed = 0;         // Milisegundos transcurridos en el ciclo actual (de 0 a 5600)
let cycleCount = 0;      // Contador de ciclos completados
let contours = [];       // Array en memoria con la información de los trazados SVG (elemento, longitud, delay)

/**
 * FUNCIÓN: ease(v)
 * ¿Qué hace?
 * Aplica la función de suavizado cosenoidal: ease(v) = 0.5 - 0.5 * cos(π * clamp(v, 0, 1))
 * Produce un inicio suave, aceleración central y desaceleración elegante en los extremos.
 *
 * Palabras reservadas usadas:
 * - function: Declara la función.
 * - const: Declara la variable clamped.
 * - return: Devuelve el valor numérico calculado entre 0 y 1.
 */
function ease(v) {
  const clamped = Math.min(Math.max(v, 0), 1); // Math.min y Math.max restringen el valor al rango [0, 1]
  return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
}

/**
 * FUNCIÓN: initContours()
 * ¿Qué hace?
 * Busca todos los elementos SVG con la clase .draw-contour, calcula su longitud total
 * mediante la función nativa del navegador getTotalLength(), y asigna los atributos
 * CSS strokeDasharray y strokeDashoffset para prepararlos para la animación de dibujo.
 *
 * Métodos nativos usados:
 * - querySelectorAll(): Selecciona todos los nodos coincidentes en el árbol del SVG.
 * - Array.from(): Convierte la NodeList en un arreglo de JavaScript estándar.
 * - getTotalLength(): Método de SVGPathElement que retorna el perímetro exacto en píxeles de trazado.
 * - parseFloat(): Convierte la cadena del atributo data-delay a un número decimal.
 */
function initContours() {
  if (!svgRef.value) return; // 'return' detiene la función si el SVG aún no está disponible en el DOM
  const pathElements = svgRef.value.querySelectorAll('.draw-contour');
  contours = Array.from(pathElements).map((el) => {
    let length = 100;
    try {
      length = el.getTotalLength() || 100; // 'try/catch' protege por si algún navegador antiguo no soporta getTotalLength
    } catch {
      length = 100;
    }
    const delay = parseFloat(el.getAttribute('data-delay') || '0');
    el.style.strokeDasharray = `${length}`;
    el.style.strokeDashoffset = `${length}`;
    return { el, length, delay };
  });
}

/**
 * FUNCIÓN: updateFrame(timeMs)
 * ¿Qué hace?
 * Renderiza el estado visual exacto del logo para un instante de tiempo específico (timeMs).
 * Modifica en tiempo real:
 *   - strokeDashoffset de cada contorno (según su delay y progreso de dibujo).
 *   - Opacidad del grupo de líneas (.outline-group) y del grupo relleno (.filled-group).
 *   - Opacidad global del ensamble (.logo-lockup) durante el desvanecimiento.
 */
function updateFrame(timeMs) {
  if (!svgRef.value) return;

  const outlineGroup = svgRef.value.querySelector('.outline-group');
  const filledGroup = svgRef.value.querySelector('.filled-group');
  const logoLockup = svgRef.value.querySelector('.logo-lockup');

  // Si el usuario tiene activado "movimiento reducido", muestra directamente el logo terminado
  if (isReducedMotion.value) {
    if (outlineGroup) outlineGroup.style.opacity = '0';
    if (filledGroup) filledGroup.style.opacity = '1';
    if (logoLockup) logoLockup.style.opacity = '1';
    contours.forEach(({ el }) => {
      el.style.strokeDashoffset = '0';
    });
    return;
  }

  // FASE 1: DIBUJO DE CONTORNOS (0 a 3100ms)
  // Desplaza el strokeDashoffset desde la longitud total hasta 0 conforme avanza el tiempo
  contours.forEach(({ el, length, delay }) => {
    if (timeMs < delay) {
      el.style.strokeDashoffset = `${length}`;
    } else if (timeMs >= delay + DRAW_DURATION) {
      el.style.strokeDashoffset = '0';
    } else {
      const p = (timeMs - delay) / DRAW_DURATION;
      const easedP = ease(p);
      el.style.strokeDashoffset = `${length * (1 - easedP)}`;
    }
  });

  // FASE 2: CROSSFADE DE LÍNEAS A RELLENO (3100 a 3800ms)
  // Sube gradualmente la opacidad del logo relleno y desvanece las líneas de contorno
  if (timeMs < CROSSFADE_START) {
    if (outlineGroup) outlineGroup.style.opacity = '1';
    if (filledGroup) filledGroup.style.opacity = '0';
  } else if (timeMs < CROSSFADE_START + CROSSFADE_DURATION) {
    const fadeP = ease((timeMs - CROSSFADE_START) / CROSSFADE_DURATION);
    if (outlineGroup) outlineGroup.style.opacity = `${1 - fadeP}`;
    if (filledGroup) filledGroup.style.opacity = `${fadeP}`;
  } else {
    if (outlineGroup) outlineGroup.style.opacity = '0';
    if (filledGroup) filledGroup.style.opacity = '1';
  }

  // FASE 3: DESVANECIMIENTO / RESET (5000 a 5600ms)
  // Al llegar al final del ciclo de 5600ms, desvanece todo el logo suavemente antes de reiniciar
  if (timeMs >= HOLD_END && timeMs <= CYCLE_DURATION) {
    const exitP = ease((timeMs - HOLD_END) / FADE_OUT_DURATION);
    if (logoLockup) logoLockup.style.opacity = `${1 - exitP}`;
  } else {
    if (logoLockup) logoLockup.style.opacity = '1';
  }
}

/**
 * FUNCIÓN: loop(timestamp)
 * ¿Qué hace?
 * Es el bucle de renderizado por cuadro mediante requestAnimationFrame.
 * Calcula el delta time (tiempo real transcurrido entre cuadros) para garantizar
 * que la velocidad sea idéntica en pantallas de 60Hz, 120Hz o 144Hz.
 *
 * Funciones del navegador usadas:
 * - requestAnimationFrame: Solicita al navegador programar el repintado antes del próximo cuadro.
 */
function loop(timestamp) {
  if (!lastTimestamp) lastTimestamp = timestamp;
  const delta = timestamp - lastTimestamp;
  lastTimestamp = timestamp;

  // Solo avanza si no está pausado y no hay preferencia de movimiento reducido
  if (!isPaused.value && !isReducedMotion.value) {
    elapsed += delta;
    if (elapsed >= CYCLE_DURATION) {
      elapsed = elapsed % CYCLE_DURATION; // Reinicia el cronómetro del ciclo a 0
      cycleCount++;
      if (props.autoAdvance && cycleCount >= 1) {
        emit('continue');
        return;
      }
    }
    updateFrame(elapsed);
  }

  rafId = requestAnimationFrame(loop);
}

/**
 * FUNCIONES DE CONTROL DE USUARIO (Play / Pause / Replay / Continuar)
 */
function togglePause() {
  if (isReducedMotion.value) return;
  isPaused.value = !isPaused.value;
  lastTimestamp = 0; // Evita acumular tiempo suspendido durante la pausa
}

function replay() {
  if (isReducedMotion.value) return;
  elapsed = 0;
  lastTimestamp = 0;
  isPaused.value = false;
  updateFrame(0);
}

function handleContinue() {
  emit('continue'); // Notifica a App.vue que se oculte la intro y dé paso a la consola
}

/**
 * CONTROL DE PESTAÑA ACTIVA / SEGUNDO PLANO
 * Si el usuario cambia de pestaña en el navegador, se congela el timestamp
 * para que la animación no salte bruscamente al regresar.
 */
function handleVisibilityChange() {
  if (document.hidden) {
    lastTimestamp = 0;
  }
}

/**
 * ESCUCHA DE PREFERENCIA DE ACCESIBILIDAD (prefers-reduced-motion)
 */
function handleReducedMotionChange(e) {
  isReducedMotion.value = e.matches;
  if (isReducedMotion.value) {
    updateFrame(CYCLE_DURATION);
  } else {
    replay();
  }
}

/**
 * HOOK: onMounted
 * ¿Qué hace?
 * Se dispara automáticamente cuando el componente se monta en la pantalla.
 * 1. Comprueba si el usuario tiene activado 'prefers-reduced-motion'.
 * 2. Pre-carga y decodifica la imagen del logo raster con Image.decode() antes de arrancar.
 * 3. Inicializa las longitudes de los trazados SVG.
 * 4. Inicia el bucle requestAnimationFrame.
 * 5. Registra listeners de visibilidad.
 */
onMounted(async () => {
  // Detector de movimiento reducido
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  isReducedMotion.value = motionQuery.matches;
  motionQuery.addEventListener('change', handleReducedMotionChange);

  // Pre-carga y decodificación asíncrona del archivo de imagen
  const img = new Image();
  img.src = logoUrl;
  try {
    await img.decode(); // 'await' espera a que la imagen esté lista en GPU/memoria
    rasterLoaded.value = true;
  } catch {
    rasterError.value = true;
  }

  initContours();

  if (isReducedMotion.value) {
    updateFrame(CYCLE_DURATION);
  } else {
    updateFrame(0);
    rafId = requestAnimationFrame(loop);
  }

  document.addEventListener('visibilitychange', handleVisibilityChange);
});

/**
 * HOOK: onUnmounted
 * ¿Qué hace?
 * Se dispara cuando el componente es destruido o retirado de la pantalla.
 * Cancela el bucle de animación con cancelAnimationFrame y elimina los event listeners
 * para evitar fugas de memoria (memory leaks).
 */
onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  motionQuery.removeEventListener('change', handleReducedMotionChange);
});
</script>

<template>
  <!--
    SECCIÓN PRINCIPAL DE LA INTRODUCCIÓN
    - aria-label: Atributo de accesibilidad WAI-ARIA que describe la sección a lectores de pantalla.
  -->
  <section
    ref="sectionRef"
    class="intro-logo-loader"
    aria-label="Animación de bienvenida e isotipo Jacarandá 22 Studio"
  >
    <div class="loader-stage">
      <!--
        ELEMENTO SVG DEL LOGO
        - viewBox="0 0 740 240": Coordenadas de espacio vectorial del lienzo.
        - role="img": Semántica accesible.
      -->
      <svg
        ref="svgRef"
        class="loader-svg"
        viewBox="0 0 740 240"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Jacarandá 22 Studio Logo"
      >
        <defs>
          <!-- clipPath: Recorte para encuadrar la imagen del logo con esquinas redondeadas -->
          <clipPath id="jacaranda-silhouette-clip">
            <rect x="20" y="20" width="200" height="200" rx="28" />
          </clipPath>
        </defs>

        <g class="logo-lockup">
          <!-- ==============================================================
               GRUPO 1: OUTLINES (Trazado progresivo con stroke-dashoffset)
               Trazos en crema cálido (#f5edde) con terminaciones redondas.
               NOTA PARA EL USUARIO:
               Cuando tengas tu logo en formato SVG definitivo, puedes reemplazar
               los <path> de aquí abajo manteniendo la clase 'draw-contour' y
               el atributo 'data-delay' con los milisegundos de retardo deseados.
               ============================================================== -->
          <g class="outline-group">
            <!-- Icono Jacarandá: 5 contornos de ondas armónicas (delays: 0ms, 90ms, 180ms, 270ms, 360ms) -->
            <g class="symbol-contours" stroke="#f5edde" stroke-linecap="round" stroke-linejoin="round">
              <!-- Contorno 1: Silueta circular exterior armónica -->
              <path
                class="draw-contour"
                data-delay="0"
                stroke-width="3.5"
                d="M 120,32 C 168,32 208,72 208,120 C 208,168 168,208 120,208 C 72,208 32,168 32,120 C 32,72 72,32 120,32 Z"
              />
              <!-- Contorno 2: Cinta fluida Jacarandá superior -->
              <path
                class="draw-contour"
                data-delay="90"
                stroke-width="3.2"
                d="M 75,135 C 85,95 105,75 125,75 C 145,75 160,90 155,115 C 150,140 120,150 100,165 C 85,175 110,185 135,175"
              />
              <!-- Contorno 3: Cinta y onda sonora central -->
              <path
                class="draw-contour"
                data-delay="180"
                stroke-width="3"
                d="M 60,120 Q 90,85 120,120 T 180,120"
              />
              <!-- Contorno 4: Rama / Pliegue floral Jacarandá -->
              <path
                class="draw-contour"
                data-delay="270"
                stroke-width="2.8"
                d="M 120,60 C 130,85 140,110 120,145 C 105,120 105,95 120,60 Z"
              />
              <!-- Contorno 5: Corona y núcleo acústico -->
              <path
                class="draw-contour"
                data-delay="360"
                stroke-width="2.5"
                d="M 100,120 A 20,20 0 1 0 140,120 A 20,20 0 1 0 100,120"
              />
            </g>

            <!-- Tipografía: Línea 1 "JACARANDÁ 22" (delays 120ms - 310ms) -->
            <g class="wordmark-contours-title" stroke="#f5edde" stroke-linecap="round" stroke-linejoin="round">
              <path class="draw-contour" data-delay="120" stroke-width="2.4" d="M 270,72 L 270,110 C 270,124 258,128 248,122" />
              <path class="draw-contour" data-delay="135" stroke-width="2.4" d="M 285,125 L 300,72 L 315,125 M 290,110 L 310,110" />
              <path class="draw-contour" data-delay="150" stroke-width="2.4" d="M 350,85 C 340,72 324,72 324,98 C 324,124 340,126 350,114" />
              <path class="draw-contour" data-delay="165" stroke-width="2.4" d="M 360,125 L 375,72 L 390,125 M 365,110 L 385,110" />
              <path class="draw-contour" data-delay="180" stroke-width="2.4" d="M 400,125 L 400,72 L 420,72 C 430,72 432,88 420,95 L 400,95 M 415,95 L 430,125" />
              <path class="draw-contour" data-delay="195" stroke-width="2.4" d="M 440,125 L 455,72 L 470,125 M 445,110 L 465,110" />
              <path class="draw-contour" data-delay="210" stroke-width="2.4" d="M 480,125 L 480,72 L 505,125 L 505,72" />
              <path class="draw-contour" data-delay="225" stroke-width="2.4" d="M 518,125 L 518,72 L 536,72 C 552,72 552,125 536,125 Z" />
              <path class="draw-contour" data-delay="240" stroke-width="2.4" d="M 562,125 L 577,72 L 592,125 M 567,110 L 587,110 M 580,66 L 588,58" />
              <path class="draw-contour" data-delay="280" stroke-width="2.6" d="M 620,85 C 620,72 642,72 642,86 C 642,98 620,112 620,125 L 646,125" />
              <path class="draw-contour" data-delay="310" stroke-width="2.6" d="M 658,85 C 658,72 680,72 680,86 C 680,98 658,112 658,125 L 684,125" />
            </g>

            <!-- Tipografía: Línea 2 "RECORDING & MIXING STUDIO" -->
            <g class="wordmark-contours-sub" stroke="#e5983b" stroke-linecap="round" stroke-linejoin="round">
              <path class="draw-contour" data-delay="200" stroke-width="1.4" d="M 250,165 L 700,165" />
            </g>
          </g>

          <!-- ==============================================================
               GRUPO 2: FILLED (Relleno completo con imagen original y textos)
               Fundido cruzado entre 3100ms y 3800ms
               NOTA PARA EL USUARIO:
               Aquí se ubica la imagen raster actual de logo.png. Si luego tienes
               tu logo en trazados SVG rellenos, puedes colocarlos directamente
               dentro de <g class="filled-symbol"> reemplazando el <image>.
               ============================================================== -->
          <g class="filled-group" opacity="0">
            <!-- Imagen raster del logo Jacarandá original encuadrada con el clip-path -->
            <g class="filled-symbol" clip-path="url(#jacaranda-silhouette-clip)">
              <rect x="20" y="20" width="200" height="200" fill="#171513" />
              <image
                v-if="!rasterError"
                :href="logoUrl"
                x="20"
                y="20"
                width="200"
                height="200"
                preserveAspectRatio="xMidYMid meet"
              />
              <!-- En caso de fallback sin imagen, se dibuja un círculo estilizado -->
              <circle v-else cx="120" cy="120" r="88" fill="#9370db" fill-opacity="0.25" stroke="#e5983b" stroke-width="3" />
            </g>

            <!-- Textos con colores de marca: crema cálido (#faf6f9) y acento ámbar (#e5983b) -->
            <g class="filled-wordmark">
              <text
                x="250"
                y="118"
                class="brand-title"
                fill="#faf6f9"
                font-family="'Cinzel', serif"
                font-size="44"
                font-weight="700"
                letter-spacing="5"
              >
                JACARANDÁ <tspan fill="#e5983b">22</tspan>
              </text>
              <text
                x="252"
                y="160"
                class="brand-subtitle"
                fill="#a89c8d"
                font-family="'JetBrains Mono', monospace"
                font-size="14"
                font-weight="600"
                letter-spacing="6"
              >
                RECORDING &amp; MIXING STUDIO
              </text>
              <line x1="250" y1="174" x2="695" y2="174" stroke="#e5983b" stroke-width="1.5" stroke-opacity="0.6" />
            </g>
          </g>
        </g>
      </svg>
    </div>

    <!-- CONTROLES ACCESIBLES EN LA ESQUINA INFERIOR DERECHA -->
    <div class="loader-controls" aria-label="Controles de animación">
      <!-- Botón de Pausa / Reanudación -->
      <button
        type="button"
        class="control-btn"
        :aria-label="isPaused ? 'Reanudar animación' : 'Pausar animación'"
        :disabled="isReducedMotion"
        @click="togglePause"
      >
        <span v-if="isPaused" aria-hidden="true">▶ Play</span>
        <span v-else aria-hidden="true">⏸ Pause</span>
      </button>

      <!-- Botón de Reinicio desde cero -->
      <button
        type="button"
        class="control-btn"
        aria-label="Reiniciar animación desde el principio"
        :disabled="isReducedMotion"
        @click="replay"
      >
        <span aria-hidden="true">↺ Replay</span>
      </button>

      <!-- Botón para ingresar inmediatamente a la consola -->
      <button
        type="button"
        class="control-btn enter-btn"
        aria-label="Entrar a la consola del estudio"
        @click="handleContinue"
      >
        <span>Entrar al Estudio →</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
/*
  ESTILOS DEL COMPONENTE (scoped: limitados exclusivamente a este componente)
*/
.intro-logo-loader {
  position: relative;
  width: 100%;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-app, #0e0d0c);
  overflow: hidden;
  user-select: none;
}

/* Fondo acústico ambiental */
.intro-logo-loader::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(
    circle at center,
    rgba(229, 152, 59, 0.08) 0%,
    rgba(147, 112, 219, 0.04) 40%,
    rgba(14, 13, 12, 0.95) 75%
  );
  pointer-events: none;
}

.loader-stage {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2rem;
  width: 100%;
}

.loader-svg {
  width: clamp(280px, 58vw, 680px);
  max-width: 84vw;
  height: auto;
  overflow: visible;
  filter: drop-shadow(0 12px 32px rgba(0, 0, 0, 0.7));
}

@media (max-width: 500px) {
  .loader-svg {
    width: 84vw;
  }
}

.logo-lockup {
  transition: opacity 0.1s linear;
}

/* Barra de controles */
.loader-controls {
  position: absolute;
  bottom: 2rem;
  right: 2.2rem;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  z-index: 10;
}

.control-btn {
  background: rgba(23, 21, 19, 0.85);
  color: var(--text-muted, #a89c8d);
  border: 1px solid var(--border-color, #2e2822);
  border-radius: 6px;
  padding: 0.5rem 0.85rem;
  font-family: var(--font-mono, monospace);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  backdrop-filter: blur(8px);
  transition: all 0.2s ease;
  letter-spacing: 0.04em;
}

.control-btn:hover:not(:disabled) {
  color: var(--text-main, #f5ece1);
  background: rgba(31, 28, 25, 0.95);
  border-color: var(--accent-warm, #e5983b);
  box-shadow: 0 0 12px var(--accent-glow, rgba(229, 152, 59, 0.22));
}

.control-btn:focus-visible {
  outline: 2px solid var(--accent-warm, #e5983b);
  outline-offset: 2px;
}

.control-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.enter-btn {
  background: rgba(229, 152, 59, 0.15);
  color: var(--accent-warm, #e5983b);
  border-color: var(--accent-warm, #e5983b);
  margin-left: 0.5rem;
}

.enter-btn:hover {
  background: var(--accent-warm, #e5983b);
  color: #0e0d0c;
  box-shadow: 0 0 16px rgba(229, 152, 59, 0.4);
}

@media (max-width: 600px) {
  .loader-controls {
    bottom: 1.25rem;
    right: 1.25rem;
    left: 1.25rem;
    justify-content: flex-end;
    flex-wrap: wrap;
  }
}
</style>
