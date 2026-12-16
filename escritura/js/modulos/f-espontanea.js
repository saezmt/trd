/* Módulo F: Escritura espontánea.
   Ejercicios abiertos, sin puntuación ni tiempo: escribir el nombre, una palabra que guste,
   completar una frase o un mensaje corto. A mano (lienzo) o con el teclado grande.
   Todo lo escrito se guarda en la galería para ver la evolución. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;
  const C = App.contenido;

  const TAREAS = [
    { id: 'nombre', nombre: 'Escribir mi nombre', icono: '🪪' },
    { id: 'palabra', nombre: 'Una palabra que me guste', icono: '💛' },
    { id: 'frase', nombre: 'Completar una frase', icono: '💬' },
    { id: 'mensaje', nombre: 'Un mensaje corto', icono: '✉️' },
  ];
  const estado = { tarea: null, forma: null, frase: null };

  function menu(ctx) {
    return new Promise((ok) => {
      App.ui.instruccion(ctx.area, '¿Qué te apetece escribir?', { voz: '¿Qué te apetece escribir? Aquí no hay fallos.' });
      ctx.area.appendChild(el('div', { class: 'rejilla-categorias cuatro' },
        TAREAS.map((t) => el('button', { class: 'tarjeta-categoria', onclick: () => { estado.tarea = t.id; ok(); } },
          el('span', { class: 'cat-icono', 'aria-hidden': 'true', text: t.icono }), el('span', { class: 'cat-nombre', text: t.nombre })))));
    });
  }
  function forma(ctx) {
    return new Promise((ok) => {
      App.ui.instruccion(ctx.area, '¿Cómo quieres escribir?');
      ctx.area.appendChild(el('div', { class: 'rejilla-categorias dos' },
        el('button', { class: 'tarjeta-categoria', onclick: () => { estado.forma = 'mano'; ok(); } }, el('span', { class: 'cat-icono', text: '✍️' }), el('span', { class: 'cat-nombre', text: 'A mano' })),
        el('button', { class: 'tarjeta-categoria', onclick: () => { estado.forma = 'teclado'; ok(); } }, el('span', { class: 'cat-icono', text: '⌨️' }), el('span', { class: 'cat-nombre', text: 'Con el teclado' }))));
      ctx.acciones.appendChild(el('button', { class: 'btn btn-secundario', onclick: () => { estado.tarea = null; ok(); } }, '← Volver'));
    });
  }

  function enunciado() {
    const P = App.datos.perfil;
    switch (estado.tarea) {
      case 'nombre': return { titulo: 'Escribe tu nombre', voz: 'Escribe tu nombre, con calma.', modelo: (P.nombre || '').trim() || null };
      case 'palabra': return { titulo: 'Escribe una palabra que te guste', voz: 'Escribe una palabra que te guste. La que tú quieras.' };
      case 'frase': {
        const f = estado.frase;
        return { titulo: 'Completa: «' + f.inicio + '…»', voz: 'Completa la frase: ' + f.inicio + '...', inicio: f.inicio, ideas: f.ideas };
      }
      default: {
        const fam = (P.familiares || []).map((f) => f.nombre).filter(Boolean);
        return { titulo: 'Escribe un mensaje corto', voz: 'Escribe un mensaje corto' + (fam.length ? ', por ejemplo para ' + fam[0] : '') + '.', lineas: 2, ideas: ['HOLA', 'TE QUIERO', 'GRACIAS', 'ESTOY BIEN'] };
      }
    }
  }

  function ideasFrase(f) {
    if (f.ideas) return f.ideas;
    const fam = (App.datos.perfil.familiares || []).map((x) => x.nombre.toUpperCase()).filter(Boolean);
    return fam.length ? fam.slice(0, 5) : ['MI FAMILIA', 'MIS NIETOS', 'MIS AMIGOS'];
  }

  /* Ideas: al tocarlas se escuchan y se ven como modelo */
  function cajaIdeas(ideas, alElegir) {
    if (!ideas || !ideas.length) return null;
    return el('div', { class: 'ideas' }, el('span', { class: 'ideas-titulo', text: 'Ideas:' }),
      ideas.map((i) => el('button', { class: 'idea', onclick: () => { App.voz.decir(i.toLowerCase()); alElegir(i); } }, C.mostrar(i))));
  }

  async function aMano(ctx, e) {
    const cab = el('div', { class: 'cabecera-libre' });
    if (e.inicio) cab.appendChild(el('div', { class: 'frase-inicio', text: e.inicio + '…' }));
    const modeloIdea = el('div', { class: 'modelo-idea' });
    const ideas = cajaIdeas(e.ideas, (i) => { modeloIdea.textContent = C.mostrar(i); });
    if (ideas) cab.append(ideas, modeloIdea);
    const res = await App.escribir(ctx, {
      modulo: 'F', modo: 'libre', texto: e.modelo || null, instruccion: e.titulo, voz: e.voz, lineas: e.lineas,
      cabecera: cab.childNodes.length ? cab : null, etiqueta: estado.tarea + (e.inicio ? ': ' + e.inicio : ''),
    });
    return res;
  }

  function aTeclado(ctx, e) {
    return new Promise((ok) => {
      App.ui.instruccion(ctx.area, e.titulo, { voz: e.voz });
      let texto = '';
      let tildes = false;
      const caja = el('div', { class: 'caja-texto', 'aria-live': 'polite' });
      const pintar = () => {
        caja.innerHTML = '';
        if (e.inicio) caja.appendChild(el('span', { class: 'caja-inicio', text: e.inicio + ' ' }));
        caja.append(el('span', { class: 'caja-escrito', text: C.mostrar(texto) }), el('span', { class: 'cursor', 'aria-hidden': 'true' }));
      };
      const filaTildes = el('div', { class: 'teclado-fila tildes oculto' },
        ['Á', 'É', 'Í', 'Ó', 'Ú', 'Ü'].map((l) => el('button', { class: 'tecla', onclick: () => pulsar(l) }, C.mostrar(l))));
      const pulsar = (l) => {
        if (l === '⌫') texto = texto.slice(0, -1);
        else if (l === ' ') texto = texto && !texto.endsWith(' ') ? texto + ' ' : texto;
        else if (texto.length < 120) {
          texto += l;
          App.sonido.toque();
        }
        pintar();
      };
      const teclado = App.comp.teclado(null, pulsar, { espacio: true, borrar: true, tildes: () => { tildes = !tildes; filaTildes.classList.toggle('oculto', !tildes); } });
      teclado.insertBefore(filaTildes, teclado.lastChild);
      pintar();
      const ideas = cajaIdeas(e.ideas, (i) => { texto = (texto && !texto.endsWith(' ') ? texto + ' ' : texto) + i; pintar(); });
      U.anadir(ctx.area, caja, ideas, teclado);
      U.anadir(ctx.acciones, 
        el('button', { class: 'btn btn-suave', onclick: () => App.voz.decir(((e.inicio || '') + ' ' + texto).toLowerCase()) }, '🔊 Leer en voz alta'),
        el('button', {
          class: 'btn btn-primario btn-listo', onclick: () => {
            if (!texto.trim()) return App.ui.animo('Escribe primero alguna letra.');
            ok({ texto: ((e.inicio ? e.inicio + ' ' : '') + texto).trim() });
          },
        }, '✓ Terminado'));
    });
  }

  App.registrarModulo({
    id: 'F',
    titulo: 'Escribir libre',
    icono: '💬',
    adaptativo: false,
    alEmpezar(o) {
      estado.tarea = (o && o.tarea) || null;
      estado.forma = (o && o.forma) || null;
    },
    async item(ctx) {
      if (!estado.tarea) {
        await menu(ctx);
        return { sinRegistro: true };
      }
      if (!estado.forma) {
        await forma(ctx);
        return { sinRegistro: true };
      }
      if (estado.tarea === 'frase') estado.frase = Object.assign({}, U.elegir(C.FRASES_COMPLETAR));
      if (estado.frase) estado.frase.ideas = ideasFrase(estado.frase);
      const e = enunciado();
      const inicio = Date.now();
      let res;
      if (estado.forma === 'mano') res = await aMano(ctx, e);
      else res = await aTeclado(ctx, e);
      if (!ctx.vivo() || !res) return;
      App.registrar({ modulo: 'F', tarea: estado.tarea, forma: estado.forma, item: res.texto || e.titulo, correcto: null, ms: Date.now() - inicio, pistas: res.pistas || 0 });
      if (estado.forma === 'teclado') {
        App.datos.muestras.push({ id: 't' + U.uid(), t: Date.now(), modulo: 'F', modo: 'teclado', texto: res.texto, etiqueta: estado.tarea });
        App.almacen.guardar('muestras');
        await App.ui.exito('¡Qué bien escrito!', { detalle: C.mostrar(res.texto), voz: 'Qué bien. Has escrito: ' + res.texto.toLowerCase() });
      }
      if (ctx.guiada) return { salir: true, exito: null };
      estado.tarea = null;
      estado.forma = null;
      return { exito: null };
    },
  });
})();
