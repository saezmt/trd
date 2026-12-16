/* Pantalla de inicio, configuración inicial, práctica guiada de hoy y resumen del día. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;

  const MODULOS_INICIO = [
    { id: 'A', nombre: 'Reconocer letras', detalle: '¿Qué letra es?', icono: 'Aa', color: 'c1' },
    { id: 'B', nombre: 'Formar palabras', detalle: 'Con un teclado grande', icono: '🔤', color: 'c2' },
    { id: 'C', nombre: 'Ordenar letras', detalle: 'Ponlas en su sitio', icono: '🔀', color: 'c3' },
    { id: 'D', nombre: 'Trazar y escribir', detalle: 'Repasar y copiar', icono: '✎', color: 'c4' },
    { id: 'E', nombre: 'Mis palabras', detalle: 'Nombre, familia, comidas…', icono: '⭐', color: 'c5' },
    { id: 'F', nombre: 'Escribir libre', detalle: 'Sin fallos ni prisas', icono: '💬', color: 'c6' },
  ];
  App.MODULOS_INICIO = MODULOS_INICIO;
  const visible = (id) => !(App.datos.ajustes.modulosOcultos || []).includes(id);

  /* Botón que hay que mantener pulsado (evita entrar sin querer en la zona de adultos) */
  function botonMantener(contenido, ms, accion) {
    let t = null;
    const b = el('button', { class: 'btn btn-mantener', type: 'button' }, el('span', { class: 'mantener-relleno', 'aria-hidden': 'true' }), el('span', { class: 'mantener-texto' }, contenido));
    const empezar = (e) => {
      if (t) return;
      if (e && e.preventDefault && e.type === 'pointerdown') e.preventDefault();
      b.classList.add('cargando');
      t = setTimeout(() => {
        parar();
        accion();
      }, ms);
    };
    const parar = () => {
      clearTimeout(t);
      t = null;
      b.classList.remove('cargando');
    };
    b.style.setProperty('--ms', ms + 'ms');
    b.addEventListener('pointerdown', empezar);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, parar));
    b.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && !e.repeat && empezar(e));
    b.addEventListener('keyup', parar);
    b.addEventListener('click', () => { if (!t) App.ui.animo('Mantén pulsado el botón un momento.', { hablar: false }); });
    return b;
  }

  function saludo() {
    const h = new Date().getHours();
    const s = h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
    const n = (App.datos.perfil.nombre || '').trim();
    return n ? s + ', ' + n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : s;
  }

  App.irInicio = function () {
    App.ejecucion++;
    const escena = App.ui.pantalla({ modo: 'inicio', clase: 'inicio' });
    const minHoy = App.sesion.minutosHoy();
    escena.append(
      el('section', { class: 'saludo' },
        el('h1', { text: saludo() }),
        el('p', { class: 'saludo-sub', text: minHoy ? 'Hoy ya llevas ' + minHoy + (minHoy === 1 ? ' minuto' : ' minutos') + ' de práctica. ¡Muy bien!' : 'Cuando quieras, empezamos. Sin prisa.' })),
      el('button', { class: 'tarjeta-hoy', onclick: () => App.practicaGuiada() },
        el('span', { class: 'hoy-play', 'aria-hidden': 'true', html: '<svg viewBox="0 0 40 40"><path d="M14 9l17 11-17 11z" fill="currentColor"/></svg>' }),
        el('span', { class: 'hoy-textos' },
          el('span', { class: 'hoy-titulo', text: 'Empezar la práctica de hoy' }),
          el('span', { class: 'hoy-detalle', text: 'Unos ' + App.datos.ajustes.duracion + ' minutos, paso a paso' }))),
      el('h2', { class: 'titulo-seccion', text: 'O elige un ejercicio' }),
      el('div', { class: 'rejilla-modulos' },
        MODULOS_INICIO.filter((m) => visible(m.id)).map((m, i) =>
          el('button', { class: 'tarjeta-modulo ' + m.color, style: { animationDelay: i * 60 + 'ms' }, onclick: () => App.abrirModulo(m.id) },
            el('span', { class: 'mod-icono', 'aria-hidden': 'true', text: m.icono }),
            el('span', { class: 'mod-nombre', text: m.nombre }),
            el('span', { class: 'mod-detalle', text: m.detalle })))),
      el('footer', { class: 'pie-inicio' },
        botonMantener('👪 Familia y terapeuta', 1200, () => App.panel.abrir()),
        el('p', { class: 'aviso-pie', text: 'Herramienta complementaria a la rehabilitación. No sustituye las indicaciones del neurólogo ni del terapeuta.' })));
    if (history.state && history.state.pantalla) history.replaceState({ pantalla: null }, '');
  };

  App.abrirModulo = function (id, opciones) {
    const m = App.modulos[id];
    if (!m) return;
    history.pushState({ pantalla: id }, '');
    App.correr(m, opciones || {});
  };
  window.addEventListener('popstate', () => {
    if (App.datos.ajustes.configurado) App.irInicio();
  });

  /* ------------------------------------------------------------------ práctica guiada */
  App.practicaGuiada = async function () {
    const f = Math.max(0.5, (App.datos.ajustes.duracion || 10) / 10);
    const n = (x) => Math.max(1, Math.round(x * f));
    let plan = [
      { mod: 'A', cantidad: n(5), nombre: 'Reconocer letras' },
      { mod: 'C', cantidad: n(3), nombre: 'Ordenar letras' },
      { mod: 'B', cantidad: n(3), nombre: 'Formar palabras' },
      { mod: 'D', cantidad: n(3), nombre: 'Trazar y escribir' },
      { mod: 'E', cantidad: n(3), nombre: 'Mis palabras' },
    ];
    if ((App.datos.perfil.nombre || '').trim()) plan.push({ mod: 'F', cantidad: 1, nombre: 'Escribir mi nombre', opciones: { tarea: 'nombre', forma: 'mano' } });
    plan = plan.filter((p) => visible(p.mod));
    if (!plan.length) return App.irInicio();
    history.pushState({ pantalla: 'guiada' }, '');
    const token = App.ejecucion + 1;
    const tira = (i) => () =>
      el('div', { class: 'tira-guiada', 'aria-label': 'Parte ' + (i + 1) + ' de ' + plan.length },
        el('span', { class: 'tira-texto', text: 'Práctica de hoy · ' + (i + 1) + ' de ' + plan.length }),
        el('span', { class: 'tira-puntos' }, plan.map((p, j) => el('span', { class: 'tira-punto' + (j < i ? ' hecho' : j === i ? ' actual' : '') }))));
    const bloque = (i) => {
      if (i >= plan.length) return App.resumenDelDia(true);
      const p = plan[i];
      const seguir = () =>
        App.correr(App.modulos[p.mod], Object.assign({}, p.opciones || {}, {
          cantidad: p.cantidad, guiada: true, progresoGuiado: tira(i),
          tituloBarra: p.nombre,
          alTerminar: () => transicion(i + 1),
        }));
      if (p.mod === 'D' || p.mod === 'F') App.asegurarDispositivo().then(seguir);
      else seguir();
    };
    const transicion = (i) => {
      if (i >= plan.length) return App.resumenDelDia(true);
      const escena = App.ui.pantalla({ modo: 'ejercicio', titulo: 'Práctica de hoy', icono: '▶' });
      escena.appendChild(tira(i)());
      const m = MODULOS_INICIO.find((x) => x.id === plan[i].mod);
      escena.appendChild(el('div', { class: 'transicion' },
        el('p', { class: 'transicion-bien', text: i ? App.ui.elogio() : '' }),
        el('p', { class: 'transicion-ahora', text: 'Ahora:' }),
        el('div', { class: 'transicion-mod ' + m.color }, el('span', { class: 'mod-icono', text: m.icono }), el('span', { text: plan[i].nombre })),
        el('button', { class: 'btn btn-primario btn-enorme', onclick: () => bloque(i) }, 'Seguir →')));
      App.ui.ultimaInstruccion = (i ? 'Muy bien. ' : '') + 'Ahora: ' + plan[i].nombre;
      App.voz.decir(App.ui.ultimaInstruccion);
    };
    if (token) transicion(0);
  };

  /* ------------------------------------------------------------------ resumen del día */
  App.resumenDelDia = function (completa) {
    App.ejecucion++;
    App.almacen.volcar();
    const escena = App.ui.pantalla({ modo: 'inicio', clase: 'resumen' });
    const hoy = U.fechaISO();
    const ses = App.datos.sesiones.filter((s) => s.fecha === hoy);
    const ms = ses.reduce((a, s) => a + s.ms, 0);
    const ids = new Set(ses.map((s) => s.id));
    const ints = App.datos.intentos.filter((i) => ids.has(i.s));
    const letras = new Set(ints.filter((i) => i.modulo === 'A').map((i) => i.item));
    const palabras = new Set(ints.filter((i) => (i.modulo === 'B' || i.modulo === 'C' || (i.modulo === 'E' && i.paso === 2))).map((i) => i.item));
    const escritos = ints.filter((i) => i.modulo === 'D' || (i.modulo === 'E' && i.paso >= 4) || i.modulo === 'F').length;
    const min = Math.max(1, U.minutos(ms));
    const logros = [];
    if (letras.size) logros.push(['Aa', letras.size + (letras.size === 1 ? ' letra reconocida' : ' letras reconocidas')]);
    if (palabras.size) logros.push(['🔤', palabras.size + (palabras.size === 1 ? ' palabra formada' : ' palabras formadas')]);
    if (escritos) logros.push(['✎', escritos + (escritos === 1 ? ' ejercicio de escritura' : ' ejercicios de escritura')]);
    escena.append(el('div', { class: 'resumen-caja' },
      el('div', { class: 'resumen-sol', 'aria-hidden': 'true' }, '☀️'),
      el('h1', { text: completa ? '¡Práctica de hoy terminada!' : '¡Gracias por practicar!' }),
      ints.length ? el('p', { class: 'resumen-min', text: 'Hoy has practicado unos ' + min + (min === 1 ? ' minuto' : ' minutos') + '.' }) : el('p', { class: 'resumen-min', text: 'Descansar también es parte de la práctica.' }),
      logros.length ? el('ul', { class: 'logros' }, logros.map(([i, t]) => el('li', {}, el('span', { class: 'logro-icono', text: i }), el('span', { text: t })))) : null,
      el('p', { class: 'resumen-animo', text: 'Cada día de práctica cuenta. ¡Hasta la próxima!' }),
      el('button', { class: 'btn btn-primario btn-enorme', onclick: () => App.irInicio() }, 'Volver al inicio')));
    App.sonido.exito();
    App.voz.decir((ints.length ? 'Muy bien. Hoy has practicado unos ' + min + ' minutos. ' : '') + 'Gracias por practicar. Hasta la próxima.');
  };

  /* ------------------------------------------------------------------ configuración inicial */
  App.bienvenida = function () {
    let paso = 0;
    const A = App.datos.ajustes;
    const P = App.datos.perfil;
    const guardar = () => {
      App.almacen.guardar('ajustes');
      App.almacen.guardar('perfil');
    };
    const pasos = [
      (c, sig) => {
        c.append(
          el('div', { class: 'bienvenida-logo', 'aria-hidden': 'true' }, '✎'),
          el('h1', { text: 'Bienvenida y bienvenido' }),
          el('p', { class: 'grande', text: 'Esta aplicación ayuda a practicar las letras y la escritura después de un ictus, a su ritmo y sin prisas.' }),
          el('div', { class: 'aviso-importante', role: 'note' },
            el('strong', { text: 'Importante: ' }),
            'es una herramienta complementaria. No hace diagnósticos ni sustituye las indicaciones del neurólogo, del terapeuta ocupacional ni del logopeda.'),
          el('p', { text: 'Los siguientes pasos son para que un familiar o terapeuta prepare la aplicación. Se tarda un minuto.' }),
          el('div', { class: 'botones-asistente' },
            el('button', { class: 'btn btn-primario btn-enorme', onclick: sig }, 'Empezar'),
            el('button', { class: 'btn btn-suave', onclick: () => terminar() }, 'Saltar y configurar después')));
      },
      (c, sig) => {
        const nombre = el('input', { type: 'text', class: 'campo', value: P.nombre || '', autocomplete: 'off', placeholder: 'Por ejemplo: Antonio', id: 'f-nombre' });
        const apellidos = el('input', { type: 'text', class: 'campo', value: P.apellidos || '', autocomplete: 'off', placeholder: 'Opcional', id: 'f-apellidos' });
        c.append(
          el('h1', { text: '¿Cómo se llama la persona que va a practicar?' }),
          el('p', { text: 'Su nombre aparecerá en el saludo y en los ejercicios de escritura.' }),
          el('label', { class: 'etiqueta', for: 'f-nombre' }, 'Nombre'), nombre,
          el('label', { class: 'etiqueta', for: 'f-apellidos' }, 'Apellidos'), apellidos,
          el('div', { class: 'botones-asistente' }, el('button', { class: 'btn btn-primario btn-enorme', onclick: () => { P.nombre = nombre.value.trim(); P.apellidos = apellidos.value.trim(); guardar(); sig(); } }, 'Siguiente')));
      },
      (c, sig) => {
        c.append(el('h1', { text: '¿Con qué va a escribir?' }), el('p', { text: 'Así adaptamos el grosor del trazo y evitamos marcas de la palma de la mano.' }));
        const prueba = el('div', { class: 'prueba-lienzo oculto' });
        const fila = el('div', { class: 'rejilla-dispositivos' },
          App.DISPOSITIVOS.map((d) => {
            const b = el('button', {
              class: 'tarjeta-dispositivo' + (A.dispositivo === d.id ? ' elegida' : ''), 'aria-pressed': A.dispositivo === d.id ? 'true' : 'false',
              onclick: () => {
                A.dispositivo = d.id;
                guardar();
                U.$$('.tarjeta-dispositivo', fila).forEach((x) => { x.classList.toggle('elegida', x === b); x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
                prueba.classList.remove('oculto');
                if (!prueba.firstChild) {
                  prueba.appendChild(el('p', { class: 'etiqueta', text: 'Pruebe a escribir aquí:' }));
                  const h = el('div', { class: 'escritura-lienzo prueba' });
                  prueba.appendChild(h);
                  new App.Lienzo(h, { lineas: 1 });
                }
                sig.boton.disabled = false;
              },
            }, el('span', { class: 'disp-icono', 'aria-hidden': 'true', text: d.icono }), el('span', { class: 'disp-nombre', text: d.nombre }), el('span', { class: 'disp-detalle', text: d.detalle }));
            return b;
          }));
        sig.boton = el('button', { class: 'btn btn-primario btn-enorme', onclick: sig, disabled: !A.dispositivo }, 'Siguiente');
        c.append(fila, prueba, el('div', { class: 'botones-asistente' }, sig.boton));
      },
      (c, sig) => {
        const opcion = (grupo, valor, texto, actual, alElegir) => el('button', {
          class: 'opcion-ajuste' + (actual === valor ? ' elegida' : ''), 'aria-pressed': actual === valor ? 'true' : 'false',
          onclick: (e) => { alElegir(valor); U.$$('.opcion-ajuste[data-g="' + grupo + '"]', c).forEach((x) => { x.classList.toggle('elegida', x === e.currentTarget); x.setAttribute('aria-pressed', x === e.currentTarget ? 'true' : 'false'); }); guardar(); },
          'data-g': grupo,
        }, texto);
        c.append(
          el('h1', { text: '¿Con qué mano escribe ahora?' }),
          el('div', { class: 'fila-opciones' }, opcion('mano', 'derecha', '✋ Derecha', A.mano, (v) => (A.mano = v)), opcion('mano', 'izquierda', '🤚 Izquierda', A.mano, (v) => (A.mano = v))),
          el('h2', { text: 'Grosor del trazo' }),
          el('div', { class: 'fila-opciones' }, opcion('grosor', 'fino', 'Fino', A.grosor, (v) => (A.grosor = v)), opcion('grosor', 'normal', 'Normal', A.grosor, (v) => (A.grosor = v)), opcion('grosor', 'grueso', 'Grueso', A.grosor, (v) => (A.grosor = v))),
          el('h2', { text: 'Suavizar el trazo' }),
          el('p', { text: 'Ayuda si hay temblor en la mano.' }),
          el('div', { class: 'fila-opciones' }, opcion('suav', true, 'Sí', A.suavizar, (v) => (A.suavizar = v)), opcion('suav', false, 'No', A.suavizar, (v) => (A.suavizar = v))),
          el('div', { class: 'botones-asistente' }, el('button', { class: 'btn btn-primario btn-enorme', onclick: sig }, 'Siguiente')));
      },
      (c, sig) => {
        c.append(
          el('h1', { text: '¿Cuánto debe durar cada sesión?' }),
          el('p', { text: 'Siga la recomendación del terapeuta. Al llegar a ese tiempo, la aplicación sugerirá descansar.' }),
          el('div', { class: 'fila-opciones' }, [5, 10, 15, 20].map((m) => el('button', {
            class: 'opcion-ajuste' + (A.duracion === m ? ' elegida' : ''), 'aria-pressed': A.duracion === m ? 'true' : 'false',
            onclick: (e) => { A.duracion = m; guardar(); U.$$('.opcion-ajuste', c).forEach((x) => { x.classList.toggle('elegida', x === e.currentTarget); x.setAttribute('aria-pressed', x === e.currentTarget ? 'true' : 'false'); }); },
          }, m + ' min'))),
          el('div', { class: 'botones-asistente' }, el('button', { class: 'btn btn-primario btn-enorme', onclick: sig }, 'Siguiente')));
      },
      (c) => {
        c.append(
          el('div', { class: 'bienvenida-logo', 'aria-hidden': 'true' }, '🌿'),
          el('h1', { text: 'Todo preparado' }),
          el('p', { class: 'grande', text: 'En «Familia y terapeuta» (botón al final de la pantalla de inicio, manteniéndolo pulsado) puede añadir familiares, fotos y palabras importantes, ver la evolución y ajustar los niveles.' }),
          el('div', { class: 'botones-asistente' }, el('button', { class: 'btn btn-primario btn-enorme', onclick: () => terminar() }, 'Ir al inicio')));
      },
    ];
    const terminar = () => {
      A.configurado = true;
      guardar();
      App.irInicio();
    };
    const mostrar = () => {
      const escena = App.ui.pantalla({ modo: 'inicio', clase: 'asistente' });
      const caja = el('div', { class: 'asistente-caja' });
      caja.appendChild(el('div', { class: 'asistente-pasos', 'aria-hidden': 'true' }, pasos.map((_, i) => el('span', { class: i === paso ? 'actual' : i < paso ? 'hecho' : '' }))));
      const sig = () => {
        paso++;
        mostrar();
      };
      pasos[paso](caja, sig);
      if (paso > 0 && paso < pasos.length - 1) caja.appendChild(el('button', { class: 'btn btn-suave volver-asistente', onclick: () => { paso--; mostrar(); } }, '← Atrás'));
      escena.appendChild(caja);
    };
    mostrar();
  };

  /* ------------------------------------------------------------------ arranque */
  App.aplicarAjustesVisuales = function () {
    document.documentElement.dataset.tamano = App.datos.ajustes.tamano || 'grande';
  };
  async function arrancar() {
    await App.almacen.iniciar();
    App.aplicarAjustesVisuales();
    if (!App.datos.ajustes.configurado) App.bienvenida();
    else App.irInicio();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar);
  else arrancar();
})();
