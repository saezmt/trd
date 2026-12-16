/* Pestañas del panel de adultos: Personalizar (nombre, familia, fotos, palabras),
   Ajustes (dispositivo, voz, duración, tamaño...) y Datos (copias, informe, borrado). */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;
  const P = App.panel;

  const tarjeta = (titulo, ...hijos) => el('section', { class: 'tarjeta-panel' }, el('h2', { text: titulo }), ...hijos);
  const campo = (etiqueta, input) => el('label', { class: 'campo-grupo' }, el('span', { class: 'etiqueta', text: etiqueta }), input);
  const guardarPerfil = () => App.almacen.guardar('perfil');
  const guardarAjustes = () => {
    App.almacen.guardar('ajustes');
    App.aplicarAjustesVisuales();
  };

  /* Selector de foto: devuelve {elemento, obtener()} con el id de la imagen guardada */
  function selectorFoto(fotoActual) {
    let foto = fotoActual || null;
    const vista = el('div', { class: 'foto-vista' });
    const pintar = () => {
      vista.innerHTML = '';
      if (foto) {
        const img = el('img', { alt: 'Foto elegida' });
        App.almacen.urlImagen(foto).then((u) => u && (img.src = u));
        vista.appendChild(img);
      } else vista.appendChild(el('span', { class: 'foto-vacia', text: 'Sin foto' }));
    };
    const input = el('input', { type: 'file', accept: 'image/*', class: 'oculto' });
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      try {
        const url = await App.reducirImagen(f, 640);
        const id = 'f' + U.uid();
        await App.almacen.guardarImagen(id, url);
        foto = id;
        pintar();
      } catch (e) {
        App.ui.animo('No se pudo leer la foto.', { hablar: false });
      }
    });
    pintar();
    const elemento = el('div', { class: 'selector-foto' }, vista,
      el('div', { class: 'foto-botones' },
        el('button', { type: 'button', class: 'btn btn-secundario btn-pequeno', onclick: () => input.click() }, '📷 Elegir foto'),
        el('button', { type: 'button', class: 'btn btn-suave btn-pequeno', onclick: () => { foto = null; pintar(); } }, 'Quitar')),
      input);
    return { elemento, obtener: () => foto };
  }
  const miniatura = (foto, dibujo) => {
    const c = el('span', { class: 'miniatura' });
    if (foto) {
      const img = el('img', { alt: '' });
      App.almacen.urlImagen(foto).then((u) => u && (img.src = u));
      c.appendChild(img);
    } else c.textContent = dibujo || '⭐';
    return c;
  };

  /* ------------------------------------------------------------------ personalizar */
  P.pestana('personalizar', 'Personalizar', (c) => {
    const Pf = App.datos.perfil;
    c.appendChild(el('p', { text: 'Las palabras con sentido personal (su nombre, su familia, sus cosas) hacen la práctica más motivadora. Se usan en todos los ejercicios.' }));

    // persona
    const nombre = el('input', { class: 'campo', value: Pf.nombre || '', autocomplete: 'off' });
    const apellidos = el('input', { class: 'campo', value: Pf.apellidos || '', autocomplete: 'off' });
    const fotoP = selectorFoto(Pf.fotoPropia);
    c.appendChild(tarjeta('La persona que practica',
      campo('Nombre', nombre), campo('Apellidos', apellidos),
      el('span', { class: 'etiqueta', text: 'Foto (opcional)' }), fotoP.elemento,
      el('button', {
        class: 'btn btn-primario', onclick: () => {
          Pf.nombre = nombre.value.trim();
          Pf.apellidos = apellidos.value.trim();
          Pf.fotoPropia = fotoP.obtener();
          guardarPerfil();
          App.ui.animo('Guardado.', { hablar: false });
        },
      }, 'Guardar')));

    // familia
    const lista = el('ul', { class: 'lista-personal' });
    const pintarFamilia = () => {
      lista.innerHTML = '';
      (Pf.familiares || []).forEach((f) => lista.appendChild(el('li', {},
        miniatura(f.foto, '🙂'),
        el('span', { class: 'lp-texto' }, el('b', { text: f.nombre }), f.parentesco ? ' · ' + f.parentesco : ''),
        el('button', {
          class: 'btn btn-suave btn-pequeno', 'aria-label': 'Quitar ' + f.nombre, onclick: () => {
            Pf.familiares = Pf.familiares.filter((x) => x !== f);
            if (f.foto) App.almacen.borrarImagen(f.foto);
            guardarPerfil();
            pintarFamilia();
          },
        }, 'Quitar'))));
      if (!(Pf.familiares || []).length) lista.appendChild(el('li', { class: 'vacio', text: 'Todavía no hay familiares.' }));
    };
    pintarFamilia();
    const fNombre = el('input', { class: 'campo', placeholder: 'Por ejemplo: Carmen', autocomplete: 'off' });
    const fPar = el('input', { class: 'campo', placeholder: 'Por ejemplo: hija', list: 'parentescos', autocomplete: 'off' });
    const fFoto = selectorFoto(null);
    c.appendChild(tarjeta('Familia y personas queridas', lista,
      el('div', { class: 'formulario-anadir' },
        el('h3', { text: 'Añadir una persona' }),
        campo('Nombre', fNombre), campo('Parentesco o relación (opcional)', fPar),
        el('datalist', { id: 'parentescos' }, ['esposa', 'esposo', 'hija', 'hijo', 'nieta', 'nieto', 'hermana', 'hermano', 'sobrina', 'sobrino', 'amiga', 'amigo', 'vecina', 'vecino'].map((x) => el('option', { value: x }))),
        el('span', { class: 'etiqueta', text: 'Foto (opcional)' }), fFoto.elemento,
        el('button', {
          class: 'btn btn-primario', onclick: () => {
            const n = fNombre.value.trim();
            if (!n) return App.ui.animo('Escriba el nombre.', { hablar: false });
            Pf.familiares = Pf.familiares || [];
            Pf.familiares.push({ id: U.uid(), nombre: n, parentesco: fPar.value.trim(), foto: fFoto.obtener() });
            guardarPerfil();
            P.refrescar();
          },
        }, '+ Añadir persona'))));

    // palabras propias
    const CATS = [['objetos', 'Cosas de casa'], ['comidas', 'Comidas'], ['lugares', 'Lugares'], ['frases', 'Frases'], ['mias', 'Otras palabras']];
    const listaV = el('ul', { class: 'lista-personal' });
    const pintarV = () => {
      listaV.innerHTML = '';
      (Pf.vocabulario || []).forEach((v) => listaV.appendChild(el('li', {},
        miniatura(v.foto, v.dibujo),
        el('span', { class: 'lp-texto' }, el('b', { text: v.texto.toUpperCase() }), ' · ' + ((CATS.find((x) => x[0] === v.categoria) || [0, 'Otras'])[1])),
        el('button', {
          class: 'btn btn-suave btn-pequeno', 'aria-label': 'Quitar ' + v.texto, onclick: () => {
            Pf.vocabulario = Pf.vocabulario.filter((x) => x !== v);
            if (v.foto) App.almacen.borrarImagen(v.foto);
            guardarPerfil();
            pintarV();
          },
        }, 'Quitar'))));
      if (!(Pf.vocabulario || []).length) listaV.appendChild(el('li', { class: 'vacio', text: 'Todavía no hay palabras propias.' }));
    };
    pintarV();
    const vTexto = el('input', { class: 'campo', placeholder: 'Por ejemplo: CHURROS, VALENCIA, BUENOS DÍAS', autocomplete: 'off', maxlength: 40 });
    const vCat = el('select', { class: 'campo' }, CATS.map(([id, n]) => el('option', { value: id }, n)));
    const DIBUJOS = ['⭐', '❤️', '🏠', '🍎', '🍞', '☕', '🌳', '🌻', '🐶', '🐱', '🚗', '⚽', '📺', '📻', '🎵', '⛪', '🏖️', '⛰️', '🌊', '🍷', '🥘', '🧶', '🎣', '🃏', '📰', '🚲', '🌞', '🎂'];
    let vDibujo = '⭐';
    const filaDibujos = el('div', { class: 'fila-dibujos', role: 'group', 'aria-label': 'Dibujo' }, DIBUJOS.map((d) => el('button', {
      type: 'button', class: 'dibujo-opcion' + (d === vDibujo ? ' elegida' : ''), 'aria-pressed': d === vDibujo ? 'true' : 'false',
      onclick: (e) => { vDibujo = d; U.$$('.dibujo-opcion', filaDibujos).forEach((b) => { b.classList.toggle('elegida', b === e.currentTarget); b.setAttribute('aria-pressed', b === e.currentTarget ? 'true' : 'false'); }); },
    }, d)));
    const vFoto = selectorFoto(null);
    c.appendChild(tarjeta('Palabras significativas', listaV,
      el('div', { class: 'formulario-anadir' },
        el('h3', { text: 'Añadir una palabra o frase' }),
        campo('Palabra o frase', vTexto), campo('Grupo', vCat),
        el('span', { class: 'etiqueta', text: 'Dibujo' }), filaDibujos,
        el('span', { class: 'etiqueta', text: 'O una foto (opcional)' }), vFoto.elemento,
        el('button', {
          class: 'btn btn-primario', onclick: () => {
            const t = vTexto.value.trim().replace(/\s+/g, ' ');
            if (!t) return App.ui.animo('Escriba la palabra.', { hablar: false });
            if (!/^[A-Za-zÑñÁÉÍÓÚÜáéíóúü ]+$/.test(t)) return App.ui.animo('Use solo letras y espacios.', { hablar: false });
            Pf.vocabulario = Pf.vocabulario || [];
            Pf.vocabulario.push({ id: U.uid(), texto: t.toUpperCase(), categoria: vCat.value, foto: vFoto.obtener(), dibujo: vDibujo });
            guardarPerfil();
            P.refrescar();
          },
        }, '+ Añadir palabra'))));

    // palabras base ocultas
    const ocultas = new Set(Pf.ocultas || []);
    const grupos = {};
    App.contenido.BASE.forEach((b) => (grupos[b.categoria] = grupos[b.categoria] || []).push(b));
    const nombresCat = { objetos: 'Cosas de casa', comidas: 'Comidas', lugares: 'Lugares', dias: 'Días', frases: 'Frases' };
    c.appendChild(tarjeta('Palabras incluidas de serie',
      el('p', { class: 'nota-suave', text: 'Desmarque las palabras que no quiera usar (por ejemplo, si el terapeuta prefiere evitar ciertas letras).' }),
      Object.entries(grupos).map(([cat, ws]) => el('details', { class: 'grupo-base' }, el('summary', { text: (nombresCat[cat] || cat) + ' (' + ws.length + ')' }),
        el('div', { class: 'casillas' }, ws.map((w) => {
          const cb = el('input', {
            type: 'checkbox', checked: !ocultas.has(w.texto), onchange: () => {
              if (cb.checked) ocultas.delete(w.texto);
              else ocultas.add(w.texto);
              Pf.ocultas = Array.from(ocultas);
              guardarPerfil();
            },
          });
          return el('label', { class: 'casilla' }, cb, ' ' + w.texto);
        }))))));
  });

  /* ------------------------------------------------------------------ ajustes */
  P.pestana('ajustes', 'Ajustes', (c) => {
    const A = App.datos.ajustes;
    const grupo = (titulo, nota, clave, opciones, alCambiar) => {
      const fila = el('div', { class: 'fila-opciones', role: 'group', 'aria-label': titulo }, opciones.map(([v, t]) => el('button', {
        class: 'opcion-ajuste' + (A[clave] === v ? ' elegida' : ''), 'aria-pressed': A[clave] === v ? 'true' : 'false',
        onclick: (e) => {
          A[clave] = v;
          guardarAjustes();
          U.$$('.opcion-ajuste', fila).forEach((b) => { b.classList.toggle('elegida', b === e.currentTarget); b.setAttribute('aria-pressed', b === e.currentTarget ? 'true' : 'false'); });
          if (alCambiar) alCambiar(v);
        },
      }, t)));
      return el('div', { class: 'ajuste' }, el('h3', { text: titulo }), nota ? el('p', { class: 'nota-suave', text: nota }) : null, fila);
    };
    const prueba = el('div', { class: 'escritura-lienzo prueba' });
    let lz = null;
    const rehacer = () => {
      if (lz) {
        lz.ajustar();
      }
    };
    c.appendChild(tarjeta('Escritura',
      grupo('¿Con qué escribe?', null, 'dispositivo', App.DISPOSITIVOS.map((d) => [d.id, d.icono + ' ' + d.nombre]), rehacer),
      grupo('Mano con la que escribe', 'El modelo se coloca en el lado contrario para que la mano no lo tape.', 'mano', [['derecha', 'Derecha'], ['izquierda', 'Izquierda']]),
      grupo('Grosor del trazo', null, 'grosor', [['fino', 'Fino'], ['normal', 'Normal'], ['grueso', 'Grueso']], rehacer),
      grupo('Suavizar el trazo', 'Ayuda si hay temblor.', 'suavizar', [[true, 'Sí'], [false, 'No']]),
      el('span', { class: 'etiqueta', text: 'Pruebe aquí:' }), prueba));
    setTimeout(() => (lz = new App.Lienzo(prueba, { lineas: 1 })), 0);

    c.appendChild(tarjeta('Sesiones',
      grupo('Duración recomendada de cada sesión', 'Siga la indicación del terapeuta. Al llegar a este tiempo se sugiere descansar.', 'duracion', [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min']])));

    c.appendChild(tarjeta('Voz y sonidos',
      grupo('Voz que lee las instrucciones', App.voz.disponible() ? null : 'Este navegador no tiene voz disponible.', 'voz', [[true, 'Activada'], [false, 'Desactivada']]),
      grupo('Velocidad de la voz', null, 'velocidadVoz', [[0.7, 'Lenta'], [0.85, 'Tranquila'], [1, 'Normal']]),
      el('button', { class: 'btn btn-secundario', onclick: () => App.voz.decir('Hola. Así suena la voz de los ejercicios.') }, '🔊 Probar la voz'),
      grupo('Sonidos suaves al acertar', null, 'sonidos', [[true, 'Sí'], [false, 'No']])));

    c.appendChild(tarjeta('Lectura',
      grupo('Tamaño de las letras', null, 'tamano', [['grande', 'Grande'], ['muy-grande', 'Muy grande']]),
      grupo('Palabras en', 'Las MAYÚSCULAS suelen ser más fáciles al principio.', 'mayusculas', [[true, 'MAYÚSCULAS'], [false, 'minúsculas']]),
      grupo('Orden del teclado', null, 'teclado', [['abc', 'A B C (alfabético)'], ['qwerty', 'Q W E R T Y (ordenador)']])));

    const ocultos = new Set(A.modulosOcultos || []);
    c.appendChild(tarjeta('Ejercicios visibles en el inicio',
      el('p', { class: 'nota-suave', text: 'Puede ocultar los ejercicios que el terapeuta no recomiende por ahora.' }),
      el('div', { class: 'casillas' }, App.MODULOS_INICIO.map((m) => {
        const cb = el('input', {
          type: 'checkbox', checked: !ocultos.has(m.id), onchange: () => {
            if (cb.checked) ocultos.delete(m.id);
            else ocultos.add(m.id);
            A.modulosOcultos = Array.from(ocultos);
            guardarAjustes();
          },
        });
        return el('label', { class: 'casilla' }, cb, ' ' + m.nombre);
      }))));

    c.appendChild(el('div', { class: 'fila-botones' }, el('button', { class: 'btn btn-suave', onclick: () => App.bienvenida() }, 'Repetir la configuración inicial')));
  });

  /* ------------------------------------------------------------------ datos */
  const descargar = (nombre, contenido, tipo) => {
    const a = el('a', { href: URL.createObjectURL(new Blob([contenido], { type: tipo })), download: nombre });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  };
  async function copiaCompleta() {
    await App.almacen.volcar();
    const imagenes = {};
    const ids = new Set();
    App.datos.muestras.forEach((m) => m.modo !== 'teclado' && ids.add(m.id));
    const Pf = App.datos.perfil;
    if (Pf.fotoPropia) ids.add(Pf.fotoPropia);
    (Pf.familiares || []).forEach((f) => f.foto && ids.add(f.foto));
    (Pf.vocabulario || []).forEach((v) => v.foto && ids.add(v.foto));
    for (const id of ids) {
      let u = await App.almacen.urlImagen(id);
      if (u && !u.startsWith('data:')) {
        try {
          const b = await (await fetch(u)).blob();
          u = await new Promise((ok) => {
            const r = new FileReader();
            r.onload = () => ok(r.result);
            r.readAsDataURL(b);
          });
        } catch (e) {
          u = '';
        }
      }
      if (u) imagenes[id] = u;
    }
    return { aplicacion: 'escribir-de-nuevo', version: 1, fecha: new Date().toISOString(), datos: App.datos, imagenes };
  }

  P.pestana('datos', 'Datos', (c) => {
    const donde = App.almacen.tipo === 'servidor'
      ? 'Los datos se guardan en este ordenador, en la carpeta «datos» junto a la aplicación.'
      : 'Los datos se guardan solo en este navegador y en este dispositivo. Haga copias de vez en cuando.';
    c.appendChild(tarjeta('Dónde están los datos',
      el('p', { text: donde }),
      el('p', { class: 'nota-suave', text: 'La aplicación no envía datos a ningún sitio, no tiene publicidad y no guarda información médica: solo el nombre, las palabras y fotos que usted añada y los resultados de la práctica.' })));

    const archivo = el('input', { type: 'file', accept: 'application/json,.json', class: 'oculto' });
    archivo.addEventListener('change', async () => {
      const f = archivo.files && archivo.files[0];
      if (!f) return;
      try {
        const copia = JSON.parse(await f.text());
        if (!copia || copia.aplicacion !== 'escribir-de-nuevo' || !copia.datos) throw new Error('formato');
        const ok = await App.ui.dialogo({ titulo: '¿Recuperar esta copia?', texto: 'Se sustituirán los datos actuales por los de la copia del ' + new Date(copia.fecha).toLocaleDateString('es-ES') + '.', voz: false, botones: [{ texto: 'Recuperar', valor: true }, { texto: 'Cancelar', valor: false, tipo: 'secundario' }] });
        if (!ok) return;
        for (const [id, url] of Object.entries(copia.imagenes || {})) await App.almacen.guardarImagen(id, url);
        for (const k of ['perfil', 'ajustes', 'progreso', 'intentos', 'sesiones', 'muestras']) {
          if (copia.datos[k] !== undefined) {
            App.datos[k] = copia.datos[k];
            App.almacen.guardar(k);
          }
        }
        App.datos.ajustes = Object.assign({}, App.AJUSTES_INICIALES, App.datos.ajustes);
        await App.almacen.volcar();
        App.ui.animo('Copia recuperada.', { hablar: false });
        P.refrescar();
      } catch (e) {
        App.ui.animo('Ese archivo no es una copia válida.', { hablar: false });
      }
    });

    c.appendChild(tarjeta('Copias de seguridad',
      el('p', { text: 'Guarde una copia para no perder el progreso o para pasarlo a otro dispositivo.' }),
      el('div', { class: 'fila-botones' },
        el('button', { class: 'btn btn-primario', onclick: async () => descargar('escritura-copia-' + U.fechaISO() + '.json', JSON.stringify(await copiaCompleta()), 'application/json') }, '⬇ Descargar copia'),
        el('button', { class: 'btn btn-secundario', onclick: () => archivo.click() }, '⬆ Recuperar una copia')),
      archivo));

    c.appendChild(tarjeta('Resultados para el terapeuta',
      el('p', { text: 'Tabla con cada ejercicio realizado (se abre con Excel o LibreOffice).' }),
      el('div', { class: 'fila-botones' },
        el('button', {
          class: 'btn btn-secundario', onclick: () => {
            const cols = ['fecha', 'hora', 'modulo', 'nivel', 'tipo', 'paso', 'item', 'correcto_a_la_primera', 'errores', 'pistas', 'segundos', 'cobertura', 'precision', 'puntuacion'];
            const q = (v) => (v === undefined || v === null ? '' : /[;"\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
            const filas = App.datos.intentos.map((i) => {
              const d = new Date(i.t);
              return [U.fechaISO(d), d.toLocaleTimeString('es-ES'), i.modulo, i.nivel, i.tipo || i.actividad || i.modo || i.tarea, i.paso, i.item,
                i.correcto === true ? 'sí' : i.correcto === false ? 'no' : '', i.errores, i.pistas, i.ms ? Math.round(i.ms / 1000) : '', i.cobertura, i.precision, i.puntuacion].map(q).join(';');
            });
            descargar('escritura-resultados-' + U.fechaISO() + '.csv', '﻿' + cols.join(';') + '\n' + filas.join('\n'), 'text/csv');
          },
        }, '⬇ Descargar resultados (CSV)'),
        el('button', { class: 'btn btn-secundario', onclick: () => P.pintar('evolucion') }, '🖨 Ver informe para imprimir'))));

    c.appendChild(tarjeta('Borrar todo',
      el('p', { text: 'Elimina nombre, familia, fotos, palabras y todos los resultados de este dispositivo.' }),
      el('button', {
        class: 'btn btn-peligro', onclick: async () => {
          const a = await App.ui.dialogo({ titulo: '¿Borrar todos los datos?', texto: 'Esta acción no se puede deshacer. Se recomienda descargar antes una copia.', voz: false, botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Sí, borrar todo', valor: true, tipo: 'secundario' }] });
          if (!a) return;
          await App.almacen.borrarTodo();
          location.reload();
        },
      }, 'Borrar todos los datos')));
  });
})();
