/* Módulo D: Coordinación y trazado.
   Actividades: trazos de preescritura, repasar el contorno, repasar letras punteadas,
   copiar con modelo, escribir sin modelo, números y palabras cortas.
   El nivel decide qué letras se practican y qué actividad se recomienda.
   Solo la actividad recomendada cuenta para subir o bajar de nivel. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;
  const C = App.contenido;

  const ACTIVIDADES = [
    { id: 'trazos', nombre: 'Trazos y círculos', detalle: 'Líneas, olas y círculos para soltar la mano', icono: '〰️', umbral: 0.6 },
    { id: 'contorno', nombre: 'Repasar el contorno', detalle: 'Escribe dentro de la letra grande', icono: '🅰️', umbral: 0.62 },
    { id: 'punteado', nombre: 'Repasar punteado', detalle: 'Pasa por encima de los puntos', icono: '⋯', umbral: 0.62 },
    { id: 'copiar', nombre: 'Copiar con modelo', detalle: 'Mira el modelo y escríbelo al lado', icono: '👀', umbral: 0.5 },
    { id: 'libre', nombre: 'Escribir sin modelo', detalle: 'Escucha la letra y escríbela', icono: '✍️', umbral: 0.5 },
    { id: 'numeros', nombre: 'Números', detalle: 'Repasar y copiar del 0 al 9', icono: '🔢', umbral: 0.6 },
    { id: 'palabras', nombre: 'Palabras cortas', detalle: 'Repasar palabras sencillas', icono: '📝', umbral: 0.6 },
  ];
  const RECOMENDADA = { 1: 'trazos', 2: 'contorno', 3: 'punteado', 4: 'copiar', 5: 'punteado', 6: 'palabras', 7: 'libre' };

  function letrasDelNivel(nivel) {
    if (nivel <= 2) return C.VOCALES;
    if (nivel === 3) return C.VOCALES.concat(C.FRECUENTES);
    if (nivel === 4) return C.ABC;
    if (nivel === 5) return C.VOCALES.concat(C.FRECUENTES).map((l) => l.toLowerCase());
    return C.ABC.concat(C.ABC.map((l) => l.toLowerCase()));
  }

  const estado = { actividad: null, indiceTrazo: 0, ultima: null, numero: 0, alterna: false };

  function menu(ctx) {
    return new Promise((ok) => {
      const nivel = ctx.nivel;
      const rec = ACTIVIDADES.find((a) => a.id === RECOMENDADA[nivel]) || ACTIVIDADES[0];
      App.ui.instruccion(ctx.area, 'Vamos a practicar la escritura', { voz: 'Vamos a practicar la escritura. Te propongo: ' + rec.nombre });
      const elegir = (a) => {
        estado.actividad = a.id;
        ok({ sinRegistro: true });
      };
      const grande = el('button', { class: 'tarjeta-recomendada', onclick: () => elegir(rec) },
        el('span', { class: 'rec-icono', 'aria-hidden': 'true', text: rec.icono }),
        el('span', { class: 'rec-textos' }, el('span', { class: 'rec-etiqueta', text: 'Para hoy' }), el('span', { class: 'rec-nombre', text: rec.nombre }), el('span', { class: 'rec-detalle', text: rec.detalle })),
        el('span', { class: 'rec-ir', 'aria-hidden': 'true', text: '→' }));
      const otras = el('div', { class: 'rejilla-actividades oculto' },
        ACTIVIDADES.filter((a) => a !== rec).map((a) =>
          el('button', { class: 'tarjeta-actividad', onclick: () => elegir(a) },
            el('span', { class: 'act-icono', 'aria-hidden': 'true', text: a.icono }), el('span', { class: 'act-nombre', text: a.nombre }))));
      const ver = el('button', { class: 'btn btn-secundario', onclick: () => { otras.classList.remove('oculto'); ver.remove(); } }, 'Elegir otra actividad');
      ctx.area.append(grande, ver, otras);
    });
  }

  App.registrarModulo({
    id: 'D',
    titulo: 'Trazar y escribir',
    icono: '✎',
    adaptativo: true,
    ACTIVIDADES,
    RECOMENDADA,
    alEmpezar(o) {
      estado.actividad = o && o.actividad ? o.actividad : null;
    },
    async item(ctx) {
      const nivel = ctx.nivel;
      if (ctx.guiada && !estado.actividad) estado.actividad = RECOMENDADA[nivel];
      if (!estado.actividad) {
        await App.asegurarDispositivo();
        if (!ctx.vivo()) return;
        return menu(ctx);
      }
      const act = ACTIVIDADES.find((a) => a.id === estado.actividad);
      const cuentaNivel = act.id === RECOMENDADA[nivel];
      let o;
      if (act.id === 'trazos') {
        const t = C.TRAZOS[estado.indiceTrazo % C.TRAZOS.length];
        estado.indiceTrazo++;
        o = { modo: 'trazo', trazo: t, instruccion: t.nombre + ': sigue el camino', voz: t.voz + '. Empieza en el punto verde.' };
      } else if (act.id === 'palabras') {
        const it = C.elegirPalabra(C.palabras(3, nivel >= 6 ? 6 : 4));
        o = { modo: 'punteado', texto: it.texto, dibujo: it, instruccion: 'Repasa la palabra', voz: 'Repasa la palabra ' + it.texto.toLowerCase() + ' por encima de los puntos.' };
      } else if (act.id === 'numeros') {
        const n = C.NUMEROS[estado.numero % 10];
        estado.alterna = !estado.alterna;
        if (!estado.alterna) estado.numero++;
        const modo = estado.alterna ? 'punteado' : 'copiar';
        o = { modo, texto: n, instruccion: modo === 'punteado' ? 'Repasa el número ' + n : 'Copia el número ' + n, voz: (modo === 'punteado' ? 'Repasa el número ' : 'Ahora cópialo tú. El número ') + App.nombreLetra(n) };
      } else {
        let letras = letrasDelNivel(nivel);
        if (nivel === 1 && act.id !== 'trazos') letras = C.VOCALES;
        let l;
        do l = U.elegir(letras);
        while (l === estado.ultima && letras.length > 1);
        estado.ultima = l;
        const nombre = App.nombreLetra(l);
        const cual = l === l.toLowerCase() ? ' minúscula' : '';
        const textos = {
          contorno: ['Escribe la letra por dentro', 'Escribe la ' + nombre + cual + ' por dentro de la letra grande.'],
          punteado: ['Repasa los puntos', 'Repasa la ' + nombre + cual + ' por encima de los puntos.'],
          copiar: ['Copia la letra del modelo', 'Mira el modelo y escribe la ' + nombre + cual + ' en el cuaderno.'],
          libre: ['Escribe la letra que oyes', 'Escribe la ' + nombre + cual + '. Si lo necesitas, pulsa ver modelo.'],
        }[act.id];
        o = { modo: act.id, texto: l, instruccion: textos[0], voz: textos[1], textoVoz: 'la ' + nombre + cual, literal: true };
      }
      const res = await App.escribir(ctx, Object.assign({ modulo: 'D' }, o));
      if (!ctx.vivo() || !res) return;
      const punt = res.eval ? res.eval.puntuacion : null;
      const exito = punt === null ? null : punt >= act.umbral && res.pistas === 0;
      App.registrar({
        modulo: 'D', nivel, actividad: act.id, item: o.texto || (o.trazo && o.trazo.nombre), correcto: exito,
        cobertura: res.eval ? Math.round(res.eval.cobertura * 100) : null,
        precision: res.eval ? Math.round(res.eval.precision * 100) : null,
        puntuacion: punt === null ? null : Math.round(punt * 100), pistas: res.pistas, ms: res.ms,
      });
      return { exito: cuentaNivel ? exito : null };
    },
  });
})();
