/* Pantalla de escritura a mano compartida por los módulos D, E y F.
   Modos: 'trazo' (trazo guía), 'contorno', 'punteado', 'copiar' (modelo al lado) y 'libre' (sin modelo).
   Antes de escribir por primera vez, se pregunta con qué se va a escribir: ratón, dedo o lápiz. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;

  App.DISPOSITIVOS = [
    { id: 'tactil', nombre: 'Con el dedo', detalle: 'Pantalla táctil o tablet', icono: '☝️' },
    { id: 'lapiz', nombre: 'Con lápiz digital', detalle: 'Lápiz para tablet', icono: '🖊️' },
    { id: 'raton', nombre: 'Con el ratón', detalle: 'Ordenador', icono: '🖱️' },
  ];

  /* Pregunta el dispositivo si aún no está configurado */
  App.asegurarDispositivo = async function () {
    if (App.datos.ajustes.dispositivo) return true;
    const valor = await App.ui.dialogo({
      icono: '✍️',
      titulo: '¿Cómo vas a escribir?',
      texto: 'Elige una opción. Se puede cambiar después en los ajustes.',
      botones: App.DISPOSITIVOS.map((d) => ({ texto: d.icono + '  ' + d.nombre, valor: d.id, tipo: 'secundario' })),
    });
    App.datos.ajustes.dispositivo = valor || 'tactil';
    App.almacen.guardar('ajustes');
    return true;
  };

  /* Guarda una muestra de escritura en la galería */
  const MAX_MUESTRAS = 400;
  App.guardarMuestra = async function (meta, dataUrl) {
    const id = 'm' + U.uid();
    try {
      await App.almacen.guardarImagen(id, dataUrl);
    } catch (e) {
      return null;
    }
    App.datos.muestras.push(Object.assign({ id, t: Date.now() }, meta));
    while (App.datos.muestras.length > MAX_MUESTRAS) {
      const vieja = App.datos.muestras.shift();
      App.almacen.borrarImagen(vieja.id);
    }
    App.almacen.guardar('muestras');
    return id;
  };

  const mensaje = (modo, ev) => {
    if (modo === 'libre') return ev && ev.puntuacion >= 0.5 ? '¡Muy bien escrito!' : '¡Lo has escrito tú!';
    if (!ev) return '¡Buen trabajo!';
    if (ev.puntuacion >= 0.75) return modo === 'copiar' ? '¡Muy bien copiado!' : '¡Muy bien trazado!';
    if (ev.puntuacion >= 0.5) return '¡Bien! Cada vez te sale mejor.';
    return 'Buen trabajo. Lo importante es practicar.';
  };

  /* o: { modo, texto, trazo, fuente, instruccion, voz, etiqueta, lineas, modulo }
     Devuelve { eval, repetir:false } cuando se pulsa "Siguiente" */
  App.escribir = function (ctx, o) {
    return new Promise(async (ok) => {
      await App.asegurarDispositivo();
      if (!ctx.vivo()) return;
      const area = ctx.area;
      const modo = o.modo;
      const texto = o.texto ? (o.literal || /^[0-9]+$/.test(o.texto) ? o.texto : App.contenido.mostrar(o.texto)) : '';
      App.ui.instruccion(area, o.instruccion, { voz: o.voz || o.instruccion });
      const marco = el('div', { class: 'escritura modo-' + modo + (App.datos.ajustes.mano === 'izquierda' ? ' zurdo' : '') });
      area.appendChild(marco);
      if (o.dibujo) marco.appendChild(el('div', { class: 'escritura-dibujo' }, App.ui.dibujo(o.dibujo, 'dibujo-pequeno')));
      if (o.cabecera) marco.appendChild(o.cabecera);
      let modeloCaja = null;
      if (modo === 'copiar') {
        modeloCaja = el('div', { class: 'modelo-copia', 'aria-label': 'Modelo: ' + texto },
          el('span', { class: 'modelo-copia-etiqueta', text: 'Modelo' }),
          el('span', { class: 'modelo-copia-texto', style: { fontFamily: o.fuente || App.contenido.FUENTE_MODELO } }, texto));
        marco.appendChild(modeloCaja);
      }
      const hueco = el('div', { class: 'escritura-lienzo' });
      marco.appendChild(hueco);
      const conModelo = modo === 'contorno' || modo === 'punteado';
      const lienzo = new App.Lienzo(hueco, {
        modelo: texto ? { texto, estilo: conModelo ? modo : null, fuente: o.fuente } : null,
        trazo: o.trazo || null,
        lineas: o.lineas,
      });
      let pistas = 0;
      const inicio = Date.now();
      const barra = el('div', { class: 'barra-escritura' });
      ctx.acciones.innerHTML = '';
      ctx.acciones.appendChild(barra);
      const herramientas = () => {
        barra.innerHTML = '';
        U.anadir(barra,
          el('button', { class: 'btn btn-suave', onclick: () => lienzo.deshacer() }, '↶ Deshacer'),
          el('button', { class: 'btn btn-suave', onclick: () => lienzo.borrar() }, '🧽 Borrar'),
          modo === 'libre' && texto ? el('button', { class: 'btn btn-suave', onclick: () => { pistas++; lienzo.mostrarPista(3500); } }, '👁 Ver modelo') : null,
          texto ? el('button', { class: 'btn btn-suave', onclick: () => App.voz.decir(o.textoVoz || deletreo(o.texto)) }, '🔊 Escuchar') : null,
          el('button', { class: 'btn btn-primario btn-listo', onclick: terminar }, '✓ Terminado')
        );
      };
      const deletreo = (t) => (t.length === 1 ? (/[0-9]/.test(t) ? 'el número ' : 'la ') + App.nombreLetra(t) : t.toLowerCase());
      async function terminar() {
        if (!lienzo.tieneTinta() || lienzo.longitudTinta() < 8) {
          App.ui.animo('Escribe primero en el cuaderno.');
          return;
        }
        const ev = texto || o.trazo ? lienzo.evaluar({ normalizar: modo === 'copiar' || modo === 'libre' }) : null;
        const imagen = lienzo.imagen(conModelo || !!o.trazo);
        const meta = { modulo: o.modulo || 'D', modo, texto: o.texto || (o.trazo && o.trazo.nombre) || o.etiqueta || '', etiqueta: o.etiqueta || null, puntuacion: ev ? Math.round(ev.puntuacion * 100) : null };
        App.guardarMuestra(meta, imagen);
        const res = { eval: ev, pistas, ms: Date.now() - inicio, imagen };
        const msg = mensaje(modo, ev);
        App.sonido.exito();
        App.voz.decir(msg.replace(/¡|!/g, ''));
        marco.classList.add('terminado');
        barra.innerHTML = '';
        const resultado = el('div', { class: 'resultado-escritura', role: 'status' },
          el('span', { class: 'resultado-marca', 'aria-hidden': 'true', text: '✓' }),
          el('span', { class: 'resultado-texto', text: msg }));
        if (modo === 'libre' && texto) {
          resultado.appendChild(el('span', { class: 'resultado-compara' }, 'Así es el modelo: ', el('b', { style: { fontFamily: App.contenido.FUENTE_MODELO } }, texto)));
          lienzo.mostrarPista();
        }
        barra.append(resultado,
          el('div', { class: 'resultado-botones' },
            el('button', { class: 'btn btn-secundario', onclick: () => { marco.classList.remove('terminado'); lienzo.ocultarPista(); lienzo.borrar(); herramientas(); App.voz.decir('Otra vez. Con calma.'); } }, '↺ Otra vez'),
            el('button', { class: 'btn btn-primario', onclick: () => { lienzo.destruir(); ok(res); } }, 'Siguiente →')));
        if (o.alTerminar) o.alTerminar(res);
      }
      herramientas();
    });
  };
})();
