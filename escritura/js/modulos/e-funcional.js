/* Módulo E: Escritura funcional (palabras de la vida diaria).
   Se elige una palabra (su nombre, familia, comidas, lugares, días, frases...) y se trabaja en 6 pasos:
   1 reconocerla · 2 seleccionar sus letras · 3 ordenarlas · 4 repasarla · 5 copiarla · 6 escribirla sin modelo.
   El paso alcanzado se guarda para seguir otro día. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;
  const C = App.contenido;

  const PASOS = [
    { n: 1, nombre: 'Reconocer', icono: '👁' },
    { n: 2, nombre: 'Letras', icono: '🔤' },
    { n: 3, nombre: 'Ordenar', icono: '🔀' },
    { n: 4, nombre: 'Repasar', icono: '⋯' },
    { n: 5, nombre: 'Copiar', icono: '👀' },
    { n: 6, nombre: 'Escribir', icono: '✍️' },
  ];
  const estado = { item: null, paso: 1, categoria: null };

  const progreso = () => {
    const p = App.datos.progreso;
    if (!p.E) p.E = { palabras: {} };
    if (!p.E.palabras) p.E.palabras = {};
    return p.E.palabras;
  };
  App.progresoPalabra = (item) => progreso()[item.texto] || { paso: 0, completas: 0 };

  function barraPasos(paso) {
    return el('ol', { class: 'pasos', 'aria-label': 'Paso ' + paso + ' de 6' },
      PASOS.map((p) => el('li', { class: 'paso' + (p.n < paso ? ' hecho' : p.n === paso ? ' actual' : '') },
        el('span', { class: 'paso-num', text: p.n < paso ? '✓' : String(p.n) }), el('span', { class: 'paso-nombre', text: p.nombre }))));
  }

  function estrellas(item) {
    const pr = App.progresoPalabra(item);
    return el('span', { class: 'estrellas', 'aria-label': 'Paso ' + pr.paso + ' de 6' },
      PASOS.map((p) => el('span', { class: 'estrella' + (p.n <= pr.paso ? ' llena' : ''), 'aria-hidden': 'true' })));
  }

  function elegirCategoria(ctx) {
    return new Promise((ok) => {
      App.ui.instruccion(ctx.area, '¿Qué quieres escribir hoy?');
      const cats = C.CATEGORIAS.filter((c) => C.porCategoria(c.id).length);
      const rejilla = el('div', { class: 'rejilla-categorias' },
        cats.map((c) => el('button', { class: 'tarjeta-categoria', onclick: () => { estado.categoria = c.id; ok(); } },
          el('span', { class: 'cat-icono', 'aria-hidden': 'true', text: c.icono }), el('span', { class: 'cat-nombre', text: c.nombre }))));
      ctx.area.appendChild(rejilla);
      if (!App.datos.perfil.nombre) ctx.area.appendChild(el('p', { class: 'nota-suave', text: 'Consejo para la familia: en «Familia y terapeuta» se puede añadir el nombre, la familia y fotos.' }));
    });
  }

  function elegirPalabra(ctx) {
    return new Promise((ok) => {
      const cat = C.CATEGORIAS.find((c) => c.id === estado.categoria);
      App.ui.instruccion(ctx.area, cat ? cat.nombre : 'Elige una palabra', { voz: 'Elige una palabra' });
      const lista = C.porCategoria(estado.categoria);
      const rejilla = el('div', { class: 'rejilla-palabras' },
        lista.map((v) => el('button', { class: 'tarjeta-palabra', onclick: () => ok(v) },
          App.ui.dibujo(v, 'dibujo-tarjeta'), el('span', { class: 'tp-texto', text: C.mostrar(v.texto) }), estrellas(v))));
      ctx.area.appendChild(rejilla);
      ctx.acciones.appendChild(el('button', { class: 'btn btn-secundario', onclick: () => { estado.categoria = null; ok(null); } }, '← Otro grupo'));
    });
  }

  function palabraAutomatica() {
    const todas = C.vocabulario().filter((v) => v.texto.length <= 14);
    const pend = (l) => l.filter((v) => App.progresoPalabra(v).paso < 6);
    const pers = pend(todas.filter((v) => v.personal));
    const empezadas = pend(todas.filter((v) => App.progresoPalabra(v).paso > 0));
    if (empezadas.length) return U.elegir(empezadas);
    if (pers.length) return U.elegir(pers);
    return C.elegirPalabra(pend(C.palabras(3, 5)).length ? pend(C.palabras(3, 5)) : C.palabras(3, 5));
  }

  async function hacerPaso(ctx, item, paso) {
    const dicho = item.texto.toLowerCase();
    const esFrase = /\s/.test(item.texto);
    ctx.area.appendChild(barraPasos(paso));
    const inicio = Date.now();
    let r = { errores: 0, pistas: 0 };
    let ev = null;
    if (paso === 1) {
      App.ui.instruccion(ctx.area, '¿Dónde pone ' + C.mostrar(item.texto) + '?', { voz: '¿Dónde pone ' + dicho + '?' });
      ctx.area.appendChild(el('div', { class: 'fila-dibujo' }, App.ui.dibujo(item, 'dibujo-mediano')));
      const otras = C.vocabulario().filter((v) => v.texto !== item.texto && /\s/.test(v.texto) === esFrase);
      const cerca = otras.filter((v) => Math.abs(v.texto.length - item.texto.length) <= 2);
      const distractores = U.muestra(cerca.length >= 2 ? cerca : otras, 2).map((v) => v.texto);
      const ops = U.barajar([item.texto].concat(distractores));
      ctx.acciones.appendChild(el('button', { class: 'btn btn-suave', onclick: () => App.voz.decir(dicho) }, '🔊 Escuchar'));
      r = await App.comp.elegir(ctx.area, ops.map((t) => ({ texto: C.mostrar(t), valor: t })), item.texto, { clase: 'opciones-palabras' });
    } else if (paso === 2) {
      App.ui.instruccion(ctx.area, 'Busca las letras de ' + C.mostrar(item.texto), { voz: 'Busca las letras de ' + dicho + ', una a una.' });
      const zona = el('div', { class: 'zona-construir' });
      ctx.area.appendChild(zona);
      r = await App.comp.construir(zona, ctx.acciones, item, { modelo: true, teclado: 'reducido', distractores: 2 });
    } else if (paso === 3) {
      const largo = Array.from(item.texto).filter(U.esLetra).length;
      const modo = esFrase ? 'palabras' : largo > 8 ? 'silabas' : 'letras';
      App.ui.instruccion(ctx.area, 'Ordena para formar ' + C.mostrar(item.texto), { voz: 'Toca las piezas en orden para formar ' + dicho });
      const zona = el('div', { class: 'zona-ordenar' });
      ctx.area.appendChild(zona);
      r = await App.comp.ordenar(zona, ctx.acciones, item, { modo, modelo: true });
    } else {
      const modo = { 4: 'punteado', 5: 'copiar', 6: 'libre' }[paso];
      const ins = { 4: ['Repasa: ', 'Repasa ' + dicho + ' por encima de los puntos'], 5: ['Copia: ', 'Mira el modelo y escribe ' + dicho], 6: ['Escribe sin mirar: ', 'Ahora escribe ' + dicho + ' tú solo, sin modelo. Si lo necesitas, pulsa ver modelo.'] }[paso];
      const res = await App.escribir(ctx, {
        modulo: 'E', modo, texto: item.texto, dibujo: paso === 6 ? item : null,
        instruccion: paso === 6 ? 'Escribe sin modelo' : ins[0] + C.mostrar(item.texto), voz: ins[1], etiqueta: 'E' + paso,
      });
      if (!res) return null;
      ev = res.eval;
      r = { errores: 0, pistas: res.pistas };
    }
    if (!ctx.vivo()) return null;
    const correcto = paso <= 3 ? r.errores === 0 && r.pistas === 0 : null;
    App.registrar({
      modulo: 'E', paso, item: item.texto, personal: !!item.personal, correcto, errores: r.errores, pistas: r.pistas, ms: Date.now() - inicio,
      puntuacion: ev ? Math.round(ev.puntuacion * 100) : null, cobertura: ev ? Math.round(ev.cobertura * 100) : null, precision: ev ? Math.round(ev.precision * 100) : null,
    });
    const pr = progreso();
    const previo = pr[item.texto] || { paso: 0, completas: 0 };
    pr[item.texto] = { paso: Math.max(previo.paso, paso), completas: previo.completas + (paso === 6 ? 1 : 0), t: Date.now() };
    App.almacen.guardar('progreso');
    if (paso <= 3) await App.ui.exito(App.ui.elogio());
    return true;
  }

  App.registrarModulo({
    id: 'E',
    titulo: 'Mis palabras',
    icono: '⭐',
    adaptativo: false,
    PASOS,
    alEmpezar(o) {
      estado.item = (o && o.item) || null;
      estado.categoria = null;
      estado.paso = 1;
      if (estado.item) {
        const pr = App.progresoPalabra(estado.item);
        estado.paso = pr.paso > 0 && pr.paso < 6 ? pr.paso + 1 : 1;
      }
    },
    async item(ctx) {
      if (!estado.item) {
        let v = null;
        if (ctx.guiada) v = palabraAutomatica();
        else {
          if (!estado.categoria) {
            await elegirCategoria(ctx);
            return { sinRegistro: true };
          }
          v = await elegirPalabra(ctx);
          if (!v) return { sinRegistro: true };
        }
        if (!ctx.vivo()) return;
        estado.item = v;
        const pr = App.progresoPalabra(v);
        estado.paso = pr.paso > 0 && pr.paso < 6 ? pr.paso + 1 : 1;
        if (estado.paso > 1 && !ctx.guiada) {
          const r = await App.ui.dialogo({
            icono: '⭐', titulo: C.mostrar(v.texto), texto: 'Ya llegaste al paso ' + pr.paso + '. ¿Seguimos por el paso ' + estado.paso + '?',
            botones: [{ texto: 'Seguir por el paso ' + estado.paso, valor: 'seguir' }, { texto: 'Empezar desde el principio', valor: 'inicio', tipo: 'secundario' }],
          });
          if (r === 'inicio') estado.paso = 1;
        }
        return { sinRegistro: true };
      }
      const item = estado.item;
      const paso = estado.paso;
      const hecho = await hacerPaso(ctx, item, paso);
      if (!hecho || !ctx.vivo()) return;
      if (paso >= 6) {
        estado.item = null;
        await App.ui.dialogo({
          icono: '🏅', titulo: '¡Has completado ' + C.mostrar(item.texto) + '!', texto: 'La has reconocido, ordenado, repasado, copiado y escrito.',
          voz: 'Enhorabuena. Has completado ' + item.texto.toLowerCase(), botones: [{ texto: 'Seguir', valor: 1 }],
        });
        if (ctx.guiada) return { salir: true };
      } else estado.paso = paso + 1;
      return { exito: null };
    },
  });
})();
