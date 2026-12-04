<script setup>
/**
 * =============================================================================
 * COMPONENTE: IntroLogoLoader.vue
 * =============================================================================
 * ¿Qué hace este componente?
 * Implementa la pantalla de carga e introducción (loading animation) de entrada
 * con la animación completa de construcción del logo de Jacarandá 22 Studio y
 * una barra de progreso entre corchetes con porcentaje en tiempo real debajo del logo.
 *
 * Sigue la mecánica cíclica de 5600ms sobre una paleta clara marfil-lavanda:
 *   1. DIBUJO Y PROGRESO (0ms - 3100ms): Los contornos vectoriales SVG se dibujan
 *      progresivamente mediante stroke-dashoffset con curva cosenoidal mientras la
 *      barra de progreso avanza suavemente de 0% hacia 100%.
 *   2. CROSSFADE (3100ms - 3800ms): Transición cruzada suave de 700ms donde la
 *      línea se desvanece, se revela el logo a color y la barra alcanza el 100%.
 *   3. SOSTÉN / HOLD (3800ms - 5000ms): El logo completo y el [100%] permanecen visibles
 *      dando margen a que todos los recursos y datos de la página terminen de cargar.
 *   4. DESVANECIMIENTO / ENTRADA (5000ms - 5600ms): Fade-out uniforme del conjunto
 *      para entrar automáticamente al estudio (en la carga inicial) o reiniciar el ciclo.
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
    default: false // Si es true (carga inicial), entra automáticamente al estudio al completar 1 ciclo
  }
});

// -----------------------------------------------------------------------------
// VARIABLES REACTIVAS (ref)
// Cada una mantiene un estado reactivo que actualiza la UI al cambiar su .value
// -----------------------------------------------------------------------------
const sectionRef = ref(null);         // Referencia al elemento <section> en el DOM
const stageContentRef = ref(null);    // Referencia al contenedor del logo + barra para animar su opacidad conjunta
const svgRef = ref(null);             // Referencia al elemento <svg> en el DOM
const isPaused = ref(false);          // Estado booleano: indica si la animación está en pausa
const isReducedMotion = ref(false);   // Estado booleano: indica si el sistema prefiere movimiento reducido
const rasterLoaded = ref(false);      // Estado booleano: true cuando logo.png se decodificó con éxito
const rasterError = ref(false);       // Estado booleano: fallback en caso de error al cargar el raster
const assetsReady = ref(false);       // Estado booleano: true cuando imagen, fuentes y documento están listos
const progressPercent = ref(0);       // Valor reactivo (0 a 100) para la barra de progreso y porcentaje

// -----------------------------------------------------------------------------
// CONSTANTES DE CRONOGRAMA Y TIEMPOS (en milisegundos)
// -----------------------------------------------------------------------------
const CYCLE_DURATION = 5600;     // Duración total de un ciclo de animación
const DRAW_DURATION = 2650;      // Tiempo individual que tarda cada contorno en dibujarse
const CROSSFADE_START = 3100;    // Instante en que comienza el fundido cruzado a color
const CROSSFADE_DURATION = 700;  // Duración del fundido cruzado (de línea a relleno)
const PROGRESS_END = 3800;       // Instante en que la barra de progreso alcanza el 100%
const HOLD_END = 5000;           // Instante en que finaliza el tiempo de sostén del logo
const FADE_OUT_DURATION = 600;   // Duración del desvanecimiento final antes del reseteo o entrada
const MAX_FRAME_DELTA = 50;      // Tope por cuadro (ms) para evitar saltos bruscos si la pestaña se traba al cargar
const FONTS_TIMEOUT_MS = 2500;   // Límite máximo de espera por fuentes externas

// Variables internas del bucle de animación
let rafId = null;               // Identificador numérico retornado por requestAnimationFrame para cancelarlo
let lastTimestamp = 0;          // Marca de tiempo del frame anterior para calcular delta time sin desfasajes
let elapsed = 0;                // Milisegundos transcurridos en el ciclo actual (de 0 a 5600)
let cycleCount = 0;             // Contador de ciclos completados
let contours = [];              // Array en memoria con la información de los trazados SVG (elemento, longitud, delay)

/**
 * FUNCIÓN: ease(v)
 * ¿Qué hace?
 * Aplica la función de suavizado cosenoidal: ease(v) = 0.5 - 0.5 * cos(π * clamp(v, 0, 1))
 * Produce un inicio suave, aceleración central y desaceleración elegante en los extremos.
 */
function ease(v) {
  const clamped = Math.min(Math.max(v, 0), 1); // Math.min y Math.max restringen el valor al rango [0, 1]
  return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
}

/**
 * FUNCIÓN: initContours()
 * ¿Qué hace?
 * Busca todos los elementos SVG con la clase .draw-contour, calcula su longitud total
 * mediante getTotalLength() y configura strokeDasharray / strokeDashoffset.
 */
function initContours() {
  if (!svgRef.value) return;
  const pathElements = svgRef.value.querySelectorAll('.draw-contour');
  contours = Array.from(pathElements).map((el) => {
    let length = 100;
    try {
      length = el.getTotalLength() || 100;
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
 * Actualiza el logo y la barra de progreso para el instante timeMs (en ms).
 * Nota importante: incluso si el sistema operativo tiene "movimiento reducido",
 * mantenemos la progresión real de la barra de carga (0% -> 100%) para evitar que
 * salte instantáneamente a 100% y dar tiempo a que la página cargue por completo.
 */
function updateFrame(timeMs) {
  if (!svgRef.value) return;

  const outlineGroup = svgRef.value.querySelector('.outline-group');
  const filledGroup = svgRef.value.querySelector('.filled-group');

  // En modo movimiento reducido, mostramos el logo completo suavemente sin trazado veloz,
  // pero dejamos correr la barra de progreso de 0% a 100% con normalidad.
  if (isReducedMotion.value) {
    if (outlineGroup) outlineGroup.style.opacity = '0';
    if (filledGroup) filledGroup.style.opacity = '1';
    contours.forEach(({ el }) => {
      el.style.strokeDashoffset = '0';
    });
  } else {
    // FASE 1: DIBUJO DE CONTORNOS (0 a 3100ms)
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
  }

  // CÁLCULO CONTINUO DE LA BARRA DE PROGRESO (0% -> 100% entre 0ms y 3800ms)
  // Se calcula siempre en base a timeMs para que se vea avanzar gradualmente.
  // Si los recursos aún no terminaron de cargar, se retiene en 94% hasta confirmarse.
  const rawProgress = Math.min(Math.max(timeMs / PROGRESS_END, 0), 1);
  const easedProgress = ease(rawProgress) * 100;
  if (!assetsReady.value && easedProgress > 94) {
    progressPercent.value = 94;
  } else {
    progressPercent.value = Math.round(easedProgress);
  }

  // FASE 3: DESVANECIMIENTO / RESET (5000 a 5600ms)
  if (timeMs >= HOLD_END && timeMs <= CYCLE_DURATION) {
    const exitP = ease((timeMs - HOLD_END) / FADE_OUT_DURATION);
    if (stageContentRef.value) stageContentRef.value.style.opacity = `${1 - exitP}`;
  } else {
    if (stageContentRef.value) stageContentRef.value.style.opacity = '1';
  }
}

/**
 * FUNCIÓN: loop(timestamp)
 * ¿Qué hace?
 * Bucle continuo mediante requestAnimationFrame. Limita delta a MAX_FRAME_DELTA (50ms)
 * para impedir que un pico de carga inicial haga saltar el progreso directo al 100%.
 */
function loop(timestamp) {
  if (!lastTimestamp) lastTimestamp = timestamp;
  const rawDelta = Math.max(timestamp - lastTimestamp, 0);
  const delta = Math.min(rawDelta, MAX_FRAME_DELTA);
  lastTimestamp = timestamp;

  if (!isPaused.value) {
    elapsed += delta;

    // Retiene antes de finalizar el 100% si los activos todavía están decodificando
    if (!assetsReady.value && elapsed > PROGRESS_END) {
      elapsed = PROGRESS_END;
    }

    if (elapsed >= CYCLE_DURATION) {
      elapsed = elapsed % CYCLE_DURATION;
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
  isPaused.value = !isPaused.value;
  lastTimestamp = 0; // Evita acumular tiempo suspendido durante la pausa
}

function replay() {
  elapsed = 0;
  lastTimestamp = 0;
  isPaused.value = false;
  progressPercent.value = 0;
  updateFrame(0);
}

function handleContinue() {
  emit('continue');
}

/**
 * CONTROL DE PESTAÑA ACTIVA / SEGUNDO PLANO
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
  updateFrame(elapsed);
}

/**
 * HOOK: onMounted
 * ¿Qué hace?
 * 1. Detecta la preferencia de movimiento reducido.
 * 2. Inicializa los trazados SVG en 0% y arranca de inmediato el bucle requestAnimationFrame
 *    para que la barra de progreso comience a avanzar visiblemente desde 0%.
 * 3. Pre-carga en paralelo logo.png y fuentes del sistema con un timeout máximo de respaldo.
 */
onMounted(async () => {
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  isReducedMotion.value = motionQuery.matches;
  motionQuery.addEventListener('change', handleReducedMotionChange);

  initContours();
  updateFrame(0);
  rafId = requestAnimationFrame(loop);

  document.addEventListener('visibilitychange', handleVisibilityChange);

  // Pre-carga paralela del raster y las fuentes tipográficas del documento
  const img = new Image();
  img.src = logoUrl;

  const decodePromise = img.decode()
    .then(() => {
      rasterLoaded.value = true;
    })
    .catch(() => {
      rasterError.value = true;
    });

  const fontsTimeout = new Promise((resolve) => setTimeout(resolve, FONTS_TIMEOUT_MS));
  const fontsPromise = Promise.race([
    document.fonts?.ready ?? Promise.resolve(),
    fontsTimeout
  ]);

  await Promise.allSettled([decodePromise, fontsPromise]);
  assetsReady.value = true;
});

/**
 * HOOK: onUnmounted
 * ¿Qué hace? Libera el bucle de animación y listeners al desmontar.
 */
onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  motionQuery.removeEventListener('change', handleReducedMotionChange);
});
</script>

<template>
  <section
    ref="sectionRef"
    class="intro-logo-loader"
    aria-label="Pantalla de carga y bienvenida de Jacarandá 22 Studio"
  >
    <div ref="stageContentRef" class="loader-stage">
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
          <!-- clipPath: Recorte suave para el emblema del logo -->
          <clipPath id="jacaranda-silhouette-clip">
            <rect x="20" y="20" width="200" height="200" rx="28" />
          </clipPath>
        </defs>

        <g class="logo-lockup">
          <!-- ==============================================================
               GRUPO 1: OUTLINES (Trazado progresivo con stroke-dashoffset)
               Trazos en violeta Jacarandá profundo (#5b3fa8) sobre fondo claro.
               NOTA PARA EL USUARIO:
               Cuando tengas tu logo en formato SVG definitivo, puedes reemplazar
               los <path> de aquí abajo manteniendo la clase 'draw-contour' y
               el atributo 'data-delay' con los milisegundos de retardo deseados.
               ============================================================== -->
          <g class="outline-group">
            <!-- Icono Jacarandá: 5 contornos armónicos (delays: 0ms, 90ms, 180ms, 270ms, 360ms) -->
            <g class="symbol-contours" stroke="#5b3fa8" stroke-linecap="round" stroke-linejoin="round">
              <path
                class="draw-contour"
                data-delay="0"
                stroke-width="3.5"
                d="M 120,32 C 168,32 208,72 208,120 C 208,168 168,208 120,208 C 72,208 32,168 32,120 C 32,72 72,32 120,32 Z"
              />
              <path
                class="draw-contour"
                data-delay="90"
                stroke-width="3.2"
                d="M 75,135 C 85,95 105,75 125,75 C 145,75 160,90 155,115 C 150,140 120,150 100,165 C 85,175 110,185 135,175"
              />
              <path
                class="draw-contour"
                data-delay="180"
                stroke-width="3"
                d="M 60,120 Q 90,85 120,120 T 180,120"
              />
              <path
                class="draw-contour"
                data-delay="270"
                stroke-width="2.8"
                d="M 120,60 C 130,85 140,110 120,145 C 105,120 105,95 120,60 Z"
              />
              <path
                class="draw-contour"
                data-delay="360"
                stroke-width="2.5"
                d="M 100,120 A 20,20 0 1 0 140,120 A 20,20 0 1 0 100,120"
              />
            </g>

            <!-- Tipografía: Línea 1 "JACARANDÁ 22" (delays 120ms - 310ms) -->
            <g class="wordmark-contours-title" stroke="#1f1b2e" stroke-linecap="round" stroke-linejoin="round">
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
            <g class="wordmark-contours-sub" stroke="#7c5cdb" stroke-linecap="round" stroke-linejoin="round">
              <path class="draw-contour" data-delay="200" stroke-width="1.6" d="M 250,165 L 700,165" />
            </g>
          </g>

          <!-- ==============================================================
               GRUPO 2: FILLED (Relleno completo con imagen original y textos)
               Fundido cruzado entre 3100ms y 3800ms.
               mix-blend-mode: multiply integra el fondo blanco de logo.png
               directamente sobre el lienzo claro sin bordes ni recuadros oscuros.
               ============================================================== -->
          <g class="filled-group" opacity="0">
            <g class="filled-symbol" clip-path="url(#jacaranda-silhouette-clip)">
              <image
                v-if="!rasterError"
                :href="logoUrl"
                x="20"
                y="20"
                width="200"
                height="200"
                preserveAspectRatio="xMidYMid meet"
                style="mix-blend-mode: multiply;"
              />
              <circle v-else cx="120" cy="120" r="88" fill="#efeafd" stroke="#6b4fbb" stroke-width="3" />
            </g>

            <!-- Textos en tinta pizarra (#1f1b2e) y acento Jacarandá (#6b4fbb) -->
            <g class="filled-wordmark">
              <text
                x="250"
                y="118"
                class="brand-title"
                fill="#1f1b2e"
                font-family="'Cinzel', serif"
                font-size="44"
                font-weight="700"
                letter-spacing="5"
              >
                JACARANDÁ <tspan fill="#6b4fbb">22</tspan>
              </text>
              <text
                x="252"
                y="160"
                class="brand-subtitle"
                fill="#5a5270"
                font-family="'JetBrains Mono', monospace"
                font-size="14"
                font-weight="600"
                letter-spacing="6"
              >
                RECORDING &amp; MIXING STUDIO
              </text>
              <line x1="250" y1="174" x2="695" y2="174" stroke="#7c5cdb" stroke-width="1.5" stroke-opacity="0.55" />
            </g>
          </g>
        </g>
      </svg>

      <!--
        ======================================================================
        BARRA DE PROGRESO ENTRE CORCHETES DEBAJO DEL LOGO
        - Muestra el avance real de carga entre corchetes [ ... ] acompañado
          del porcentaje numérico en tiempo real (0% a 100%).
        ======================================================================
      -->
      <div
        class="loader-progress"
        role="progressbar"
        :aria-valuenow="progressPercent"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label="Progreso de carga del estudio"
      >
        <span class="progress-bracket" aria-hidden="true">[</span>
        <div class="progress-track">
          <div
            class="progress-fill"
            :style="{ width: `${progressPercent}%` }"
          ></div>
        </div>
        <span class="progress-bracket" aria-hidden="true">]</span>
        <span class="progress-percent">{{ progressPercent }}%</span>
      </div>
    </div>

    <!-- CONTROLES ACCESIBLES EN LA ESQUINA INFERIOR DERECHA -->
    <div class="loader-controls" aria-label="Controles de animación">
      <button
        type="button"
        class="control-btn"
        :aria-label="isPaused ? 'Reanudar animación' : 'Pausar animación'"
        @click="togglePause"
      >
        <span v-if="isPaused" aria-hidden="true">▶ Play</span>
        <span v-else aria-hidden="true">⏸ Pause</span>
      </button>

      <button
        type="button"
        class="control-btn"
        aria-label="Reiniciar animación desde el principio"
        @click="replay"
      >
        <span aria-hidden="true">↺ Replay</span>
      </button>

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
/* =============================================================================
   ESTILOS CLAROS DEL LOADING DE ENTRADA (PALETA JACARANDÁ LUMINOSA)
   ============================================================================= */
.intro-logo-loader {
  position: relative;
  width: 100%;
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--bg-app, #f7f5fb);
  overflow: hidden;
  user-select: none;
}

/* Halo ambiental claro en tonos lavanda y crema cálida */
.intro-logo-loader::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(
    circle at center,
    rgba(124, 92, 219, 0.11) 0%,
    rgba(239, 234, 253, 0.45) 42%,
    rgba(247, 245, 251, 0.96) 78%
  );
  pointer-events: none;
}

.loader-stage {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.75rem;
  padding: 2rem;
  width: 100%;
}

.loader-svg {
  width: clamp(280px, 58vw, 680px);
  max-width: 84vw;
  height: auto;
  overflow: visible;
  filter: drop-shadow(0 8px 22px rgba(31, 27, 46, 0.08));
}

@media (max-width: 500px) {
  .loader-svg {
    width: 84vw;
  }
}

/* =============================================================================
   BARRA DE PROGRESO ENTRE CORCHETES
   ============================================================================= */
.loader-progress {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.65rem;
  width: clamp(240px, 44vw, 450px);
  max-width: 82vw;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
}

.progress-bracket {
  font-size: 1.15rem;
  font-weight: 700;
  color: var(--accent, #6b4fbb);
  line-height: 1;
}

.progress-track {
  flex: 1;
  height: 10px;
  background-color: #eae4f5;
  border: 1px solid #d2c7e8;
  border-radius: 3px;
  overflow: hidden;
  padding: 1.5px;
}

.progress-fill {
  height: 100%;
  width: 0%;
  border-radius: 2px;
  background: linear-gradient(90deg, #8f74e3 0%, #6b4fbb 60%, #4c3391 100%);
  box-shadow: 0 0 8px rgba(107, 79, 187, 0.35);
  will-change: width;
}

.progress-percent {
  min-width: 3.8ch;
  text-align: right;
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text-main, #1f1b2e);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
}

/* Barra de controles claros */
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
  background: rgba(255, 255, 255, 0.9);
  color: var(--text-muted, #5a5270);
  border: 1px solid var(--border-color, #e3ddf0);
  border-radius: 6px;
  padding: 0.5rem 0.85rem;
  font-family: var(--font-mono, monospace);
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  backdrop-filter: blur(8px);
  box-shadow: 0 2px 6px rgba(31, 27, 46, 0.05);
  transition: all 0.2s ease;
  letter-spacing: 0.04em;
}

.control-btn:hover:not(:disabled) {
  color: var(--accent, #6b4fbb);
  background: #ffffff;
  border-color: var(--accent, #6b4fbb);
  box-shadow: 0 4px 12px rgba(107, 79, 187, 0.14);
}

.control-btn:focus-visible {
  outline: 2px solid var(--accent, #6b4fbb);
  outline-offset: 2px;
}

.enter-btn {
  background: #efeafd;
  color: var(--accent, #6b4fbb);
  border-color: #c7b8ee;
  margin-left: 0.5rem;
}

.enter-btn:hover {
  background: var(--accent, #6b4fbb);
  color: #ffffff;
  border-color: var(--accent, #6b4fbb);
  box-shadow: 0 4px 14px rgba(107, 79, 187, 0.28);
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
