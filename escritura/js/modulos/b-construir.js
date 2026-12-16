/* Módulo B: Construir palabras.
   Se ve un dibujo (o una foto personal) y se forma su nombre pulsando letras
   en un teclado grande. Solo se colocan letras correctas (aprendizaje sin errores):
   si se pulsa otra, la tecla tiembla y, al segundo intento, se ilumina la correcta. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;
  const C = App.contenido;

  function plan(nivel) {
    switch (nivel) {
      case 1: return { min: 3, max: 4, modelo: true, teclado: 'reducido', distractores: 2 };
      case 2: return { min: 4, max: 5, modelo: true, teclado: 'reducido', distractores: 4 };
      case 3: return { min: 3, max: 5, modelo: false, teclado: 'reducido', distractores: 4 };
      case 4: return { min: 4, max: 6, modelo: false, teclado: 'completo' };
      default: return { min: 4, max: 10, modelo: false, teclado: 'completo', personales: true };
    }
  }

  App.registrarModulo({
    id: 'B',
    titulo: 'Formar palabras',
    icono: '🔤',
    adaptativo: true,
    async item(ctx) {
      const nivel = ctx.nivel;
      const p = plan(nivel);
      const apoyo = App.nivel.necesitaApoyo('B');
      let lista = C.palabras(p.min, p.max);
      if (!lista.length) lista = C.palabras(3, 6);
      const item = C.elegirPalabra(lista);
      const dicho = item.texto.toLowerCase();
      App.ui.instruccion(ctx.area, p.modelo || apoyo ? 'Escribe la palabra con las letras' : '¿Cómo se escribe?', {
        voz: (p.modelo || apoyo ? 'Escribe ' : 'Escribe la palabra ') + dicho + '. Pulsa las letras en orden.',
      });
      const fila = el('div', { class: 'fila-dibujo' }, App.ui.dibujo(item, 'dibujo-mediano'));
      ctx.area.appendChild(fila);
      const zona = el('div', { class: 'zona-construir' });
      ctx.area.appendChild(zona);
      const inicio = Date.now();
      const r = await App.comp.construir(zona, ctx.acciones, item, {
        modelo: p.modelo || apoyo,
        teclado: apoyo && p.teclado === 'completo' ? 'reducido' : p.teclado,
        distractores: apoyo ? 2 : p.distractores,
      });
      if (!ctx.vivo()) return;
      const correcto = r.errores === 0 && r.pistas === 0;
      App.registrar({ modulo: 'B', nivel, item: item.texto, personal: !!item.personal, correcto, errores: r.errores, pistas: r.pistas, ms: Date.now() - inicio });
      await App.ui.exito(C.mostrar(item.texto), { detalle: App.ui.elogio(), voz: dicho + '. ' + App.ui.elogio().replace(/¡|!/g, '') });
      return { exito: r.errores <= 1 && r.pistas === 0 };
    },
  });
})();
