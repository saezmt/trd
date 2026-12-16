/* Módulo C: Ordenar letras.
   Las piezas de una palabra aparecen desordenadas y se tocan en el orden correcto.
   Progresión: sílabas → letras con modelo → letras sin modelo → palabras de una frase. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;
  const C = App.contenido;

  function plan(nivel) {
    switch (nivel) {
      case 1: return { modo: 'silabas', min: 4, max: 7, modelo: true };
      case 2: return { modo: 'letras', min: 3, max: 4, modelo: true, fijarPrimera: true };
      case 3: return { modo: 'letras', min: 4, max: 5, modelo: true };
      case 4: return { modo: 'letras', min: 4, max: 5, modelo: false };
      case 5: return { modo: 'letras', min: 5, max: 8, modelo: false };
      default: return { modo: 'palabras', modelo: false };
    }
  }

  App.registrarModulo({
    id: 'C',
    titulo: 'Ordenar letras',
    icono: '🔀',
    adaptativo: true,
    async item(ctx) {
      const nivel = ctx.nivel;
      const p = plan(nivel);
      const apoyo = App.nivel.necesitaApoyo('C');
      let item;
      if (p.modo === 'palabras') {
        item = C.elegirPalabra(C.vocabulario().filter((v) => v.categoria === 'frases' || (v.texto.split(' ').length >= 2 && v.texto.split(' ').length <= 5)));
      } else if (p.modo === 'silabas') {
        item = C.elegirPalabra(C.palabras(p.min, p.max).filter((v) => C.silabasDe(v).length >= 2 && C.silabasDe(v).length <= 3));
      } else item = C.elegirPalabra(C.palabras(p.min, p.max));
      if (!item) item = C.elegirPalabra(C.palabras(3, 6));
      const dicho = item.texto.toLowerCase();
      const que = p.modo === 'silabas' ? 'los trozos' : p.modo === 'palabras' ? 'las palabras' : 'las letras';
      App.ui.instruccion(ctx.area, 'Toca ' + que + ' en orden', { voz: dicho + '. Toca ' + que + ' en orden para formar ' + (p.modo === 'palabras' ? 'la frase.' : 'la palabra.') });
      if (p.modo !== 'palabras' || item.dibujo) ctx.area.appendChild(el('div', { class: 'fila-dibujo' }, App.ui.dibujo(item, 'dibujo-mediano')));
      const zona = el('div', { class: 'zona-ordenar' });
      ctx.area.appendChild(zona);
      const inicio = Date.now();
      const r = await App.comp.ordenar(zona, ctx.acciones, item, { modo: p.modo, modelo: p.modelo || apoyo, fijarPrimera: p.fijarPrimera || (apoyo && p.modo === 'letras') });
      if (!ctx.vivo()) return;
      const correcto = r.errores === 0 && r.pistas === 0;
      App.registrar({ modulo: 'C', nivel, modo: p.modo, item: item.texto, personal: !!item.personal, correcto, errores: r.errores, pistas: r.pistas, ms: Date.now() - inicio });
      await App.ui.exito(C.mostrar(item.texto), { detalle: App.ui.elogio(), voz: dicho + '. ' + App.ui.elogio().replace(/¡|!/g, '') });
      return { exito: r.errores <= 1 && r.pistas === 0 };
    },
  });
})();
