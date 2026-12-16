/* Interfaz común: pantallas, barra superior con botón de parar, mensajes de ánimo,
   diálogos, dibujos y componentes reutilizables (elegir, construir con teclado, ordenar).
   Además, el "motor" que encadena los ejercicios de cada módulo. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;
  const UI = (App.ui = {});

  App.ejecucion = 0; // cambia al salir de un ejercicio para cancelar lo pendiente

  /* ------------------------------------------------------------------ pantallas */
  UI.pantalla = function (o) {
    o = o || {};
    const barra = U.$('#barra');
    const escena = U.$('#escena');
    barra.innerHTML = '';
    escena.innerHTML = '';
    escena.className = 'escena ' + (o.clase || '');
    App.sesion.enEjercicio = o.modo === 'ejercicio';
    document.body.dataset.modo = o.modo || 'inicio';
    App.voz.callar();
    const toast = U.$('#animo');
    if (toast) toast.classList.remove('visible');
    if (o.modo === 'ejercicio') {
      barra.append(
        el('div', { class: 'barra-titulo' }, el('span', { class: 'barra-icono', 'aria-hidden': 'true' }, o.icono || '✎'), el('span', { text: o.titulo || '' })),
        el('div', { class: 'barra-acciones' },
          el('button', { class: 'btn btn-suave', onclick: () => UI.repetirInstruccion(), 'aria-label': 'Escuchar otra vez' }, el('span', { 'aria-hidden': 'true' }, '🔊'), el('span', { class: 'solo-ancho', text: ' Repetir' })),
          el('button', { class: 'btn btn-parar', onclick: () => UI.parar(), id: 'btn-parar' }, el('span', { class: 'icono-parar', 'aria-hidden': 'true' }), 'Parar')
        )
      );
    } else if (o.modo === 'adulto') {
      barra.append(
        el('div', { class: 'barra-titulo' }, el('span', { text: o.titulo || '' })),
        el('div', { class: 'barra-acciones' }, el('button', { class: 'btn btn-suave', onclick: o.alVolver || (() => App.irInicio()) }, '← Volver'))
      );
    } else {
      barra.append(
        el('div', { class: 'barra-titulo marca' }, el('span', { class: 'marca-pluma', 'aria-hidden': 'true' }, '✎'), el('span', { text: 'Escribir de nuevo' })),
        el('div', { class: 'barra-fecha', text: U.fechaLarga().replace(/^./, (c) => c.toUpperCase()) })
      );
    }
    window.scrollTo(0, 0);
    return escena;
  };

  UI.instruccion = function (cont, texto, opciones) {
    opciones = opciones || {};
    UI.ultimaInstruccion = opciones.voz || texto;
    const e = el('h2', { class: 'instruccion' }, texto);
    cont.appendChild(e);
    if (opciones.hablar !== false) App.voz.decir(UI.ultimaInstruccion);
    return e;
  };
  UI.repetirInstruccion = () => UI.ultimaInstruccion && App.voz.decir(UI.ultimaInstruccion);

  /* ------------------------------------------------------------------ mensajes */
  const ELOGIOS = ['¡Muy bien!', '¡Estupendo!', '¡Lo has conseguido!', '¡Buen trabajo!', '¡Fenomenal!', '¡Así se hace!', '¡Precioso!'];
  UI.elogio = () => U.elegir(ELOGIOS);

  UI.exito = function (texto, opciones) {
    opciones = opciones || {};
    texto = texto || UI.elogio();
    App.sonido.exito();
    const capa = el('div', { class: 'capa-exito', role: 'status' },
      el('div', { class: 'exito-caja' },
        el('div', { class: 'exito-marca', 'aria-hidden': 'true', html: '<svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" fill="none" stroke="currentColor" stroke-width="3"/><path d="M15 27l8 8 15-17" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' }),
        el('p', { class: 'exito-texto', text: texto }),
        opciones.detalle ? el('p', { class: 'exito-detalle', text: opciones.detalle }) : null));
    document.body.appendChild(capa);
    const voz = App.voz.decir(opciones.voz || texto.replace(/¡|!/g, ''));
    return Promise.all([U.esperar(opciones.ms || 1500), Promise.race([voz, U.esperar(2600)])]).then(() => {
      capa.classList.add('saliendo');
      return U.esperar(250).then(() => capa.remove());
    });
  };

  let animoT = null;
  UI.animo = function (texto, opciones) {
    opciones = opciones || {};
    let caja = U.$('#animo');
    if (!caja) {
      caja = el('div', { id: 'animo', class: 'animo', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(caja);
    }
    caja.textContent = texto;
    caja.classList.add('visible');
    clearTimeout(animoT);
    animoT = setTimeout(() => caja.classList.remove('visible'), opciones.ms || 2600);
    if (opciones.hablar !== false) App.voz.decir(opciones.voz || texto);
  };
  UI.CASI = ['Casi. Prueba con otra.', 'No pasa nada. Mira otra vez.', 'Vamos a intentarlo de nuevo.', 'Tranquilo, prueba otra vez.'];

  UI.dialogo = function (o) {
    return new Promise((ok) => {
      const fondo = el('div', { class: 'capa-dialogo', role: 'dialog', 'aria-modal': 'true' });
      const caja = el('div', { class: 'dialogo' },
        o.icono ? el('div', { class: 'dialogo-icono', 'aria-hidden': 'true', text: o.icono }) : null,
        o.titulo ? el('h2', { text: o.titulo }) : null,
        o.texto ? el('p', { text: o.texto }) : null,
        o.contenido || null,
        el('div', { class: 'dialogo-botones' },
          (o.botones || [{ texto: 'De acuerdo', valor: true }]).map((b) =>
            el('button', {
              class: 'btn ' + (b.tipo === 'secundario' ? 'btn-secundario' : b.tipo === 'suave' ? 'btn-suave' : 'btn-primario'),
              onclick: () => {
                fondo.remove();
                ok(b.valor);
              },
            }, b.texto))));
      fondo.appendChild(caja);
      document.body.appendChild(fondo);
      if (o.voz !== false) App.voz.decir(o.voz || [o.titulo, o.texto].filter(Boolean).join('. '));
      const primero = caja.querySelector('.dialogo-botones .btn');
      if (primero) primero.focus();
    });
  };

  /* Botón Parar: detiene el ejercicio y ofrece descansar */
  UI.parar = async function () {
    App.voz.callar();
    const estaba = App.sesion.enEjercicio;
    App.sesion.enEjercicio = false;
    const r = await UI.dialogo({
      icono: '🌿',
      titulo: 'Ejercicio parado',
      texto: 'Puedes descansar todo lo que necesites.',
      botones: [
        { texto: 'Seguir practicando', valor: 'seguir' },
        { texto: 'Volver al inicio', valor: 'inicio', tipo: 'secundario' },
        { texto: 'Terminar por hoy', valor: 'fin', tipo: 'suave' },
      ],
    });
    if (r === 'seguir') {
      App.sesion.enEjercicio = estaba;
      return;
    }
    App.ejecucion++;
    if (r === 'fin') App.resumenDelDia();
    else App.irInicio();
  };

  UI.descansoPendiente = 0;
  UI.sugerirDescanso = (min) => (UI.descansoPendiente = min);
  UI.atenderDescanso = async function () {
    const min = UI.descansoPendiente;
    UI.descansoPendiente = 0;
    const r = await UI.dialogo({
      icono: '☕',
      titulo: 'Llevas ' + min + ' minutos practicando',
      texto: '¡Lo estás haciendo muy bien! Es un buen momento para descansar.',
      botones: [
        { texto: 'Descansar', valor: 'fin' },
        { texto: 'Seguir un poco más', valor: 'seguir', tipo: 'secundario' },
      ],
    });
    return r;
  };

  /* ------------------------------------------------------------------ dibujos */
  const SVG_MESA =
    '<svg viewBox="0 0 120 100" aria-hidden="true"><rect x="10" y="30" width="100" height="12" rx="4" fill="#b7793f"/><rect x="18" y="42" width="9" height="46" rx="3" fill="#8f5a2b"/><rect x="93" y="42" width="9" height="46" rx="3" fill="#8f5a2b"/><rect x="10" y="30" width="100" height="5" rx="2.5" fill="#d39a5f"/></svg>';
  const svgDia = (n) => {
    let celdas = '';
    for (let i = 0; i < 7; i++) {
      const x = 14 + i * 13.5;
      celdas += `<rect x="${x}" y="52" width="11" height="22" rx="3" fill="${i + 1 === n ? '#2f6f8f' : '#dfe6ea'}"/>`;
    }
    return `<svg viewBox="0 0 120 100" aria-hidden="true"><rect x="8" y="18" width="104" height="72" rx="10" fill="#fff" stroke="#9fb0bb" stroke-width="3"/><rect x="8" y="18" width="104" height="22" rx="10" fill="#d4614a"/><rect x="8" y="30" width="104" height="10" fill="#d4614a"/><rect x="30" y="8" width="6" height="18" rx="3" fill="#6b7780"/><rect x="84" y="8" width="6" height="18" rx="3" fill="#6b7780"/>${celdas}</svg>`;
  };
  UI.dibujo = function (item, clase) {
    const caja = el('div', { class: 'dibujo ' + (clase || '') });
    if (item && item.foto) {
      const img = el('img', { alt: '', class: 'dibujo-foto' });
      App.almacen.urlImagen(item.foto).then((u) => (u ? (img.src = u) : (caja.textContent = item.dibujo || '🙂')));
      caja.appendChild(img);
    } else if (item && item.dibujo && item.dibujo.startsWith('svg:')) {
      const partes = item.dibujo.split(':');
      caja.innerHTML = partes[1] === 'mesa' ? SVG_MESA : svgDia(+partes[2]);
    } else {
      caja.appendChild(el('span', { class: 'emoji', 'aria-hidden': 'true', text: (item && item.dibujo) || '⭐' }));
    }
    return caja;
  };

  /* ------------------------------------------------------------------ componentes */
  const K = (App.comp = {});

  /* Botones grandes para elegir. opciones: [{texto, valor, estilo}] */
  K.elegir = function (cont, opciones, correcta, o) {
    o = o || {};
    return new Promise((ok) => {
      let errores = 0;
      const fila = el('div', { class: 'opciones ' + (o.clase || '') });
      const botones = opciones.map((op) => {
        const b = el('button', {
          class: 'opcion',
          style: op.estilo || null,
          'aria-label': op.etiqueta || op.texto,
          onclick: () => {
            if (b.disabled || fila.dataset.hecho) return;
            if (op.valor === correcta) {
              fila.dataset.hecho = '1';
              b.classList.add('acierto');
              ok({ errores });
            } else {
              errores++;
              b.classList.add('descartada');
              b.disabled = true;
              const quedan = botones.filter((x) => !x.disabled);
              if (quedan.length === 1) quedan[0].classList.add('resaltada');
              UI.animo(o.casi ? o.casi(op) : U.elegir(UI.CASI));
            }
          },
        }, op.contenido || op.texto);
        return b;
      });
      botones.forEach((b) => fila.appendChild(b));
      cont.appendChild(fila);
    });
  };

  const FILAS_ABC = [['A', 'B', 'C', 'D', 'E', 'F', 'G'], ['H', 'I', 'J', 'K', 'L', 'M', 'N'], ['Ñ', 'O', 'P', 'Q', 'R', 'S', 'T'], ['U', 'V', 'W', 'X', 'Y', 'Z']];
  const FILAS_QWERTY = [['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'], ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'], ['Z', 'X', 'C', 'V', 'B', 'N', 'M']];

  /* Teclado visual grande. letras: array (teclado reducido) o null (completo) */
  K.teclado = function (letras, alPulsar, extras) {
    extras = extras || {};
    const t = el('div', { class: 'teclado' + (letras ? ' reducido' : '') });
    const teclas = {};
    const tecla = (l) => {
      const b = el('button', { class: 'tecla', 'data-l': l, 'aria-label': 'Letra ' + App.nombreLetra(l), onclick: () => alPulsar(l, b) }, App.contenido.mostrar(l));
      teclas[l] = b;
      return b;
    };
    let filas;
    if (letras) {
      const orden = letras.slice().sort((a, b) => App.contenido.ABC.indexOf(a) - App.contenido.ABC.indexOf(b));
      const porFila = orden.length > 8 ? Math.ceil(orden.length / 2) : orden.length;
      filas = [];
      for (let i = 0; i < orden.length; i += porFila) filas.push(orden.slice(i, i + porFila));
    } else filas = App.datos.ajustes.teclado === 'qwerty' ? FILAS_QWERTY : FILAS_ABC;
    filas.forEach((f) => t.appendChild(el('div', { class: 'teclado-fila' }, f.map(tecla))));
    if (extras.espacio || extras.borrar || extras.tildes) {
      const fila = el('div', { class: 'teclado-fila teclas-extra' });
      if (extras.tildes) fila.appendChild(el('button', { class: 'tecla tecla-ancha', onclick: () => extras.tildes() }, 'Tildes Á'));
      if (extras.espacio) fila.appendChild(el('button', { class: 'tecla tecla-espacio', onclick: () => alPulsar(' ') }, 'Espacio'));
      if (extras.borrar) fila.appendChild(el('button', { class: 'tecla tecla-ancha', onclick: () => alPulsar('⌫'), 'aria-label': 'Borrar' }, '⌫ Borrar'));
      t.appendChild(fila);
    }
    t.resaltar = (l) => {
      U.$$('.tecla.resaltada', t).forEach((x) => x.classList.remove('resaltada'));
      const b = teclas[U.base(l)];
      if (b) b.classList.add('resaltada');
    };
    t.quitarResaltado = () => U.$$('.tecla.resaltada', t).forEach((x) => x.classList.remove('resaltada'));
    return t;
  };
  UI.temblar = (e) => {
    e.classList.remove('temblor');
    void e.offsetWidth;
    e.classList.add('temblor');
  };

  /* Muestra un texto (palabra modelo) */
  K.modelo = (texto, clase) => el('div', { class: 'modelo ' + (clase || ''), 'aria-label': texto }, App.contenido.mostrar(texto));

  /* Construir una palabra pulsando letras. Devuelve {errores, pistas} */
  K.construir = function (cont, acciones, item, o) {
    o = o || {};
    return new Promise((ok) => {
      const texto = App.contenido.mostrar(item.texto);
      const chars = Array.from(texto);
      const posiciones = chars.map((c, i) => (U.esLetra(c) ? i : -1)).filter((i) => i >= 0);
      let paso = 0;
      let errores = 0;
      let pistas = 0;
      let fallosHueco = 0;
      const huecos = el('div', { class: 'huecos', 'aria-label': 'Palabra' },
        chars.map((c) => (U.esLetra(c) ? el('span', { class: 'hueco' }) : el('span', { class: 'hueco-espacio' }))));
      const modeloCaja = el('div', { class: 'modelo-caja' });
      if (o.modelo) modeloCaja.appendChild(K.modelo(item.texto));
      const necesarias = Array.from(new Set(posiciones.map((i) => U.base(chars[i]))));
      let letras = null;
      if (o.teclado !== 'completo') {
        const otras = U.barajar(App.contenido.ABC.filter((l) => !necesarias.includes(l) && l !== 'W' && l !== 'K'));
        letras = necesarias.concat(otras.slice(0, o.distractores === undefined ? 3 : o.distractores));
      }
      const objetivo = () => U.base(chars[posiciones[paso]]);
      const marcar = () => {
        U.$$('.hueco', huecos).forEach((h, i) => h.classList.toggle('activo', i === paso));
      };
      const teclado = K.teclado(letras, (l, boton) => {
        if (paso >= posiciones.length) return;
        if (l === objetivo()) {
          const h = U.$$('.hueco', huecos)[paso];
          h.textContent = chars[posiciones[paso]];
          h.classList.add('lleno');
          teclado.quitarResaltado();
          App.voz.letra(l);
          paso++;
          fallosHueco = 0;
          marcar();
          if (paso >= posiciones.length) {
            huecos.classList.add('completa');
            setTimeout(() => ok({ errores, pistas }), 350);
          }
        } else {
          errores++;
          fallosHueco++;
          if (boton) UI.temblar(boton);
          if (fallosHueco >= 2) {
            teclado.resaltar(objetivo());
            pistas++;
            UI.animo('Busca la letra que brilla: la ' + App.nombreLetra(objetivo()));
          } else UI.animo(U.elegir(['Prueba con otra letra.', 'Casi. Busca otra.', 'Mira bien la palabra.']));
        }
      });
      marcar();
      U.anadir(acciones,
        el('button', { class: 'btn btn-suave', onclick: () => App.voz.decir(item.texto.toLowerCase()) }, '🔊 Escuchar palabra'),
        o.modelo ? null : el('button', {
          class: 'btn btn-suave', onclick: () => {
            pistas++;
            modeloCaja.innerHTML = '';
            modeloCaja.appendChild(K.modelo(item.texto, 'temporal'));
            setTimeout(() => (modeloCaja.innerHTML = ''), 3500);
          },
        }, '👁 Ver palabra'),
        el('button', {
          class: 'btn btn-suave', onclick: () => {
            if (paso >= posiciones.length) return;
            pistas++;
            teclado.resaltar(objetivo());
            App.voz.decir('Ahora va la ' + App.nombreLetra(objetivo()));
          },
        }, '💡 Pista')
      );
      if (o.pistaInicial) teclado.resaltar(objetivo());
      cont.append(modeloCaja, huecos, teclado);
    });
  };

  /* Ordenar piezas (letras, sílabas o palabras). Devuelve {errores, pistas} */
  K.ordenar = function (cont, acciones, item, o) {
    o = o || {};
    return new Promise((ok) => {
      let piezas;
      if (o.modo === 'silabas') piezas = App.contenido.silabasDe(item);
      else if (o.modo === 'palabras') piezas = item.texto.split(' ');
      else piezas = Array.from(item.texto).filter(U.esLetra);
      piezas = piezas.map((p) => App.contenido.mostrar(p));
      let paso = o.fijarPrimera ? 1 : 0;
      let errores = 0;
      let pistas = 0;
      let fallosHueco = 0;
      const modeloCaja = el('div', { class: 'modelo-caja' });
      if (o.modelo) modeloCaja.appendChild(K.modelo(item.texto));
      const huecos = el('div', { class: 'huecos huecos-ordenar ' + (o.modo || 'letras') },
        piezas.map((p, i) => el('span', { class: 'hueco' + (i < paso ? ' lleno' : '') }, i < paso ? p : '')));
      let orden = piezas.map((p, i) => i).slice(paso);
      if (orden.length > 1) {
        for (let n = 0; n < 12; n++) {
          orden = U.barajar(orden);
          if (orden.some((v, i) => v !== paso + i)) break;
        }
      }
      const bandeja = el('div', { class: 'bandeja ' + (o.modo || 'letras') });
      const fichas = orden.map((idx) => {
        const f = el('button', {
          class: 'ficha', onclick: () => {
            if (f.classList.contains('usada') || paso >= piezas.length) return;
            if (piezas[idx] === piezas[paso]) {
              const h = U.$$('.hueco', huecos)[paso];
              h.textContent = piezas[paso];
              h.classList.add('lleno');
              f.classList.add('usada');
              f.disabled = true;
              U.$$('.ficha.resaltada', bandeja).forEach((x) => x.classList.remove('resaltada'));
              App.sonido.toque();
              paso++;
              fallosHueco = 0;
              marcar();
              if (paso >= piezas.length) {
                huecos.classList.add('completa');
                setTimeout(() => ok({ errores, pistas }), 350);
              }
            } else {
              errores++;
              fallosHueco++;
              UI.temblar(f);
              if (fallosHueco >= 2) {
                resaltarSiguiente();
                pistas++;
                UI.animo('Mira la que brilla.');
              } else UI.animo(U.elegir(['Esa va después. Prueba otra.', 'Casi. Prueba con otra.', 'Mira bien el orden.']));
            }
          },
        }, piezas[idx]);
        f.dataset.p = piezas[idx];
        return f;
      });
      const resaltarSiguiente = () => {
        const f = fichas.find((x) => !x.classList.contains('usada') && x.dataset.p === piezas[paso]);
        if (f) f.classList.add('resaltada');
      };
      const marcar = () => U.$$('.hueco', huecos).forEach((h, i) => h.classList.toggle('activo', i === paso));
      marcar();
      fichas.forEach((f) => bandeja.appendChild(f));
      U.anadir(acciones,
        el('button', { class: 'btn btn-suave', onclick: () => App.voz.decir(item.texto.toLowerCase()) }, o.modo === 'palabras' ? '🔊 Escuchar frase' : '🔊 Escuchar palabra'),
        o.modelo ? null : el('button', {
          class: 'btn btn-suave', onclick: () => {
            pistas++;
            modeloCaja.innerHTML = '';
            modeloCaja.appendChild(K.modelo(item.texto, 'temporal'));
            setTimeout(() => (modeloCaja.innerHTML = ''), 3500);
          },
        }, '👁 Ver modelo'),
        el('button', { class: 'btn btn-suave', onclick: () => { pistas++; resaltarSiguiente(); } }, '💡 Pista')
      );
      cont.append(modeloCaja, huecos, bandeja);
    });
  };

  /* ------------------------------------------------------------------ motor de ejercicios */
  /* Cada módulo ofrece: id, titulo, icono, adaptativo, item(ctx) -> Promise<{exito, sinRegistro, salir}> */
  App.modulos = {};
  App.registrarModulo = (m) => (App.modulos[m.id] = m);

  App.correr = async function (mod, o) {
    o = o || {};
    const token = ++App.ejecucion;
    const vivo = () => token === App.ejecucion;
    let hechos = 0;
    let desdeOferta = 0;
    if (mod.alEmpezar) mod.alEmpezar(o);
    while (vivo()) {
      const escena = UI.pantalla({ modo: 'ejercicio', titulo: o.tituloBarra || mod.titulo, icono: mod.icono, clase: 'modulo-' + mod.id });
      if (o.progresoGuiado) escena.appendChild(o.progresoGuiado());
      const area = el('div', { class: 'ejercicio' });
      const acciones = el('div', { class: 'acciones-ejercicio' });
      escena.append(area, acciones);
      const ctx = { area, acciones, escena, vivo, nivel: App.nivel.de(mod.id), guiada: !!o.guiada, opciones: o };
      let res;
      try {
        res = await mod.item(ctx);
      } catch (e) {
        console.error(e);
        res = { sinRegistro: true };
      }
      if (!vivo()) return;
      if (res && res.salir) break;
      if (!res || !res.sinRegistro) {
        hechos++;
        desdeOferta++;
      }
      if (mod.adaptativo && res && (res.exito === true || res.exito === false)) {
        const cambio = App.nivel.registrar(mod.id, res.exito);
        if (cambio > 0) await UI.dialogo({ icono: '🌱', titulo: '¡Vas muy bien!', texto: 'Vamos a probar algo un poco nuevo.', botones: [{ texto: 'Seguir', valor: 1 }] });
        if (cambio < 0) await UI.dialogo({ icono: '🌿', titulo: 'Vamos con calma', texto: 'Ahora haremos ejercicios más tranquilos.', botones: [{ texto: 'Seguir', valor: 1 }] });
        if (!vivo()) return;
        if (!cambio && App.nivel.estado(mod.id).seguidos >= 3) {
          App.nivel.estado(mod.id).seguidos = 0;
          const r = await UI.dialogo({
            icono: '🌿', titulo: '¿Hacemos una pausa?', texto: 'Este ejercicio cuesta un poco. Es normal. Podemos descansar o probar uno más fácil.',
            botones: [{ texto: 'Probar uno más fácil', valor: 'facil' }, { texto: 'Seguir igual', valor: 'seguir', tipo: 'secundario' }, { texto: 'Descansar', valor: 'fin', tipo: 'suave' }],
          });
          if (r === 'facil' && App.nivel.de(mod.id) > 1) App.nivel.fijar(mod.id, App.nivel.de(mod.id) - 1, 'pausa');
          if (r === 'fin') {
            App.ejecucion++;
            return App.resumenDelDia();
          }
        }
      }
      if (!vivo()) return;
      if (UI.descansoPendiente) {
        const r = await UI.atenderDescanso();
        if (r === 'fin') {
          App.ejecucion++;
          return App.resumenDelDia();
        }
      }
      if (o.cantidad && hechos >= o.cantidad) break;
      if (!o.cantidad && desdeOferta >= 10) {
        desdeOferta = 0;
        const r = await UI.dialogo({
          icono: '🌟', titulo: '¡Llevas ' + hechos + ' ejercicios!', texto: '¿Quieres seguir o descansar un poco?',
          botones: [{ texto: 'Seguir', valor: 'seguir' }, { texto: 'Descansar', valor: 'fin', tipo: 'secundario' }],
        });
        if (r === 'fin') {
          App.ejecucion++;
          return App.resumenDelDia();
        }
      }
    }
    if (!vivo()) return;
    if (o.alTerminar) o.alTerminar(hechos);
    else App.irInicio();
  };
})();
