/* Módulo A: Reconocer letras.
   Se ve (o se escucha) una letra y se elige entre tres. Tipos de ejercicio:
   - ver: letra grande, ¿qué letra ves?
   - oir: se escucha el nombre de la letra
   - inicial: dibujo, ¿con qué letra empieza?
   - pareja: MAYÚSCULA con su minúscula
   Las dificultades reducen a dos alternativas y, tras un fallo, la opción equivocada desaparece. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;
  const C = App.contenido;

  const muyDistintas = (letra, n, universo) => {
    const prohibidas = new Set(C.parecidas(letra).concat(C.parecidas(letra.toUpperCase()), [letra]));
    return U.muestra(universo.filter((l) => !prohibidas.has(l) && !prohibidas.has(l.toUpperCase())), n);
  };
  const parecidasO = (letra, n, universo) => {
    const p = U.barajar(C.parecidas(letra));
    const resto = U.barajar(universo.filter((l) => l !== letra && !p.includes(l)));
    return p.concat(resto).slice(0, n);
  };

  /* Configuración de cada nivel */
  function plan(nivel) {
    const may = C.ABC;
    const min = C.ABC.map((l) => l.toLowerCase());
    switch (nivel) {
      case 1: return { letras: C.VOCALES.concat(['M', 'P', 'S', 'L']), universo: C.VOCALES.concat(['M', 'P', 'S', 'L', 'T']), tipos: ['ver', 'ver', 'ver', 'oir'], parecidas: false };
      case 2: return { letras: may, universo: may, tipos: ['ver', 'ver', 'oir', 'inicial'], parecidas: false };
      case 3: return { letras: min, universo: min, tipos: ['ver', 'oir', 'oir', 'inicial'], parecidas: false };
      case 4: return { letras: may.filter((l) => C.parecidas(l).length), universo: may, tipos: ['ver', 'ver', 'oir'], parecidas: true };
      case 5: return { letras: min.filter((l) => C.parecidas(l).length), universo: min, tipos: ['ver', 'ver', 'oir'], parecidas: true };
      case 6: return { letras: may, universo: may, tipos: ['pareja', 'pareja', 'pareja', 'ver'], parecidas: false };
      default: return { letras: may.concat(min), universo: null, tipos: ['ver', 'ver', 'pareja'], parecidas: true, fuentes: true };
    }
  }

  let ultima = null;

  App.registrarModulo({
    id: 'A',
    titulo: 'Reconocer letras',
    icono: 'Aa',
    adaptativo: true,
    async item(ctx) {
      const nivel = ctx.nivel;
      const p = plan(nivel);
      const apoyo = App.nivel.necesitaApoyo('A');
      const nOpciones = apoyo ? 2 : 3;
      let tipo = U.elegir(p.tipos);
      let letra;
      do letra = U.elegir(p.letras);
      while (letra === ultima && p.letras.length > 1);
      ultima = letra;
      const universo = p.universo || (letra === letra.toLowerCase() ? C.ABC.map((l) => l.toLowerCase()) : C.ABC);

      // ¿Con qué letra empieza? Necesita una palabra cuya inicial esté en el nivel
      let palabra = null;
      if (tipo === 'inicial') {
        const cand = C.palabras(3, 7).filter((v) => !/^[HÁÉÍÓÚ]/.test(v.texto));
        palabra = C.elegirPalabra(cand);
        if (palabra) {
          letra = U.base(palabra.texto[0]);
          if (nivel === 3) letra = letra.toLowerCase();
        } else tipo = 'ver';
      }

      let fuente = C.FUENTE_MODELO;
      if (p.fuentes) fuente = U.elegir(C.TIPOGRAFIAS).css;

      // alternativas
      let objetivo = letra;
      let distractores;
      let universoOps = universo;
      if (tipo === 'pareja') {
        objetivo = letra.toLowerCase();
        universoOps = C.ABC.map((l) => l.toLowerCase());
      }
      if (p.parecidas) distractores = parecidasO(objetivo, nOpciones - 1, universoOps);
      else distractores = muyDistintas(objetivo, nOpciones - 1, universoOps);
      const opciones = U.barajar([objetivo].concat(distractores));

      // presentación
      let pistas = 0;
      const tarjeta = el('div', { class: 'tarjeta-letra' });
      const nombreL = App.nombreLetra(letra);
      if (tipo === 'ver') {
        App.ui.instruccion(ctx.area, '¿Qué letra ves?', { voz: '¿Qué letra ves? Búscala abajo.' });
        tarjeta.appendChild(el('div', { class: 'letra-grande', style: { fontFamily: fuente } }, letra));
        ctx.acciones.appendChild(el('button', { class: 'btn btn-suave', onclick: () => App.voz.letra(letra) }, '🔊 Escuchar la letra'));
      } else if (tipo === 'oir') {
        App.ui.instruccion(ctx.area, 'Escucha y busca la letra', { voz: 'Busca la letra ' + nombreL });
        tarjeta.appendChild(el('button', { class: 'boton-escuchar', onclick: () => App.voz.decir('La letra ' + nombreL), 'aria-label': 'Escuchar otra vez' }, el('span', { 'aria-hidden': 'true' }, '🔊'), el('span', { text: 'Escuchar' })));
        ctx.acciones.appendChild(el('button', { class: 'btn btn-suave', onclick: () => { pistas++; tarjeta.appendChild(el('div', { class: 'letra-pista', style: { fontFamily: fuente } }, letra)); } }, '👁 Ver la letra'));
      } else if (tipo === 'inicial') {
        const dicho = palabra.texto.toLowerCase();
        App.ui.instruccion(ctx.area, '¿Con qué letra empieza?', { voz: dicho + '. ¿Con qué letra empieza ' + dicho + '?' });
        tarjeta.classList.add('con-dibujo');
        tarjeta.append(App.ui.dibujo(palabra, 'dibujo-grande'));
        const verPalabra = el('div', { class: 'palabra-oculta' });
        tarjeta.appendChild(verPalabra);
        U.anadir(ctx.acciones, 
          el('button', { class: 'btn btn-suave', onclick: () => App.voz.decir(dicho) }, '🔊 Escuchar'),
          el('button', { class: 'btn btn-suave', onclick: () => { pistas++; verPalabra.textContent = C.mostrar(palabra.texto); } }, '👁 Ver la palabra'));
      } else {
        App.ui.instruccion(ctx.area, 'Busca la misma letra en minúscula', { voz: 'Esta es la ' + nombreL + ' mayúscula. Busca la ' + nombreL + ' minúscula.' });
        tarjeta.appendChild(el('div', { class: 'letra-grande', style: { fontFamily: fuente } }, letra));
        ctx.acciones.appendChild(el('button', { class: 'btn btn-suave', onclick: () => App.voz.letra(letra) }, '🔊 Escuchar la letra'));
      }
      ctx.area.appendChild(tarjeta);
      const inicio = Date.now();
      const r = await App.comp.elegir(
        ctx.area,
        opciones.map((o) => ({ texto: o, valor: o, etiqueta: 'Letra ' + App.nombreLetra(o), estilo: { fontFamily: tipo === 'ver' || tipo === 'pareja' ? C.FUENTE_MODELO : fuente } })),
        objetivo,
        { clase: 'opciones-letras' }
      );
      if (!ctx.vivo()) return;
      const correcto = r.errores === 0 && pistas === 0;
      App.registrar({ modulo: 'A', nivel, tipo, item: U.base(objetivo), letra: objetivo, correcto, errores: r.errores, pistas, ms: Date.now() - inicio, opciones: nOpciones });
      const msg = correcto ? App.ui.elogio() : '¡Muy bien!';
      await App.ui.exito(msg, { voz: msg.replace(/¡|!/g, '') + '. Es la ' + App.nombreLetra(objetivo) });
      return { exito: correcto };
    },
  });
})();
