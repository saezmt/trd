/* Adaptación de la dificultad.
   - Cada módulo tiene niveles. Se sube solo tras varios aciertos seguidos en el mismo nivel
     (5 de los últimos 6), nunca por un único acierto.
   - Se baja si hay muchas dificultades (2 o menos de los últimos 6).
   - Antes de bajar de nivel, se dan apoyos: menos alternativas, modelos y pistas.
   - El familiar o terapeuta puede fijar el nivel a mano y desactivar los cambios automáticos. */
(function () {
  'use strict';
  const App = window.App;

  App.NIVELES = {
    A: [
      'Vocales y letras muy distintas (MAYÚSCULAS)',
      'Todo el abecedario (MAYÚSCULAS)',
      'Letras minúsculas y escuchar letras',
      'Letras parecidas (MAYÚSCULAS)',
      'Letras parecidas (minúsculas)',
      'Unir MAYÚSCULA con minúscula',
      'Letras en distintos tipos de letra',
    ],
    B: [
      'Palabras cortas con modelo y pocas letras',
      'Palabras de 4-5 letras con modelo',
      'Palabras sin modelo, pocas letras',
      'Palabras sin modelo, teclado completo',
      'Palabras largas y personales, teclado completo',
    ],
    C: [
      'Ordenar sílabas',
      'Ordenar 3-4 letras con modelo',
      'Ordenar 4-5 letras con modelo',
      'Ordenar 4-5 letras sin modelo',
      'Ordenar palabras largas sin modelo',
      'Ordenar palabras de una frase',
    ],
    D: [
      'Trazos: líneas, curvas y círculos',
      'Repasar vocales grandes',
      'Repasar letras frecuentes (punteadas)',
      'Copiar MAYÚSCULAS con modelo',
      'Minúsculas',
      'Palabras cortas',
      'Escribir letras y palabras sin modelo',
    ],
  };

  const VENTANA = 6;
  const PARA_SUBIR = 5;
  const PARA_BAJAR = 2;

  const N = (App.nivel = {});
  N.estado = function (mod) {
    const p = App.datos.progreso;
    if (!p[mod]) p[mod] = { nivel: 1, auto: true, ventana: [], seguidos: 0, maximo: 1 };
    return p[mod];
  };
  N.de = (mod) => N.estado(mod).nivel;
  N.max = (mod) => (App.NIVELES[mod] ? App.NIVELES[mod].length : 1);
  N.nombre = (mod, n) => (App.NIVELES[mod] ? App.NIVELES[mod][(n || N.de(mod)) - 1] : '');

  /* Apoyo: tras dos fallos seguidos se reducen las alternativas y se dan pistas antes */
  N.necesitaApoyo = (mod) => N.estado(mod).seguidos >= 2;

  /* exito: true/false. Devuelve +1 si sube, -1 si baja, 0 si se queda */
  N.registrar = function (mod, exito) {
    const e = N.estado(mod);
    e.seguidos = exito ? 0 : e.seguidos + 1;
    e.ventana.push(exito ? 1 : 0);
    if (e.ventana.length > VENTANA) e.ventana.shift();
    let cambio = 0;
    if (e.auto && e.ventana.length >= VENTANA) {
      const aciertos = e.ventana.reduce((a, b) => a + b, 0);
      if (aciertos >= PARA_SUBIR && e.nivel < N.max(mod)) cambio = 1;
      else if (aciertos <= PARA_BAJAR && e.nivel > 1) cambio = -1;
    }
    if (cambio) {
      e.nivel += cambio;
      e.ventana = [];
      e.seguidos = 0;
      e.maximo = Math.max(e.maximo || 1, e.nivel);
      if (!e.historial) e.historial = [];
      e.historial.push({ t: Date.now(), nivel: e.nivel, motivo: cambio > 0 ? 'sube' : 'baja' });
    }
    App.almacen.guardar('progreso');
    return cambio;
  };

  /* Cambios manuales (familiar o terapeuta) */
  N.fijar = function (mod, nivel, motivo) {
    const e = N.estado(mod);
    e.nivel = Math.max(1, Math.min(N.max(mod), nivel));
    e.ventana = [];
    e.seguidos = 0;
    e.maximo = Math.max(e.maximo || 1, e.nivel);
    if (!e.historial) e.historial = [];
    e.historial.push({ t: Date.now(), nivel: e.nivel, motivo: motivo || 'manual' });
    App.almacen.guardar('progreso');
  };
  N.automatico = function (mod, si) {
    N.estado(mod).auto = !!si;
    App.almacen.guardar('progreso');
  };
})();
