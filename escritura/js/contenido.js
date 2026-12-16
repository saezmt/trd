/* Contenidos de los ejercicios: letras, letras parecidas, tipografías, vocabulario base,
   frases y trazos. El vocabulario personal (familia, fotos, palabras propias) se mezcla aquí. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const C = (App.contenido = {});

  C.ABC = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('');
  C.VOCALES = ['A', 'E', 'I', 'O', 'U'];
  C.FRECUENTES = ['M', 'P', 'L', 'S', 'T', 'N', 'C', 'D', 'R'];
  C.NUMEROS = '0123456789'.split('');

  /* Letras que se confunden con facilidad (se usan como distractores en niveles altos) */
  C.PARECIDAS_MAY = [
    ['E', 'F', 'B'], ['O', 'Q', 'C', 'G', 'D'], ['P', 'R', 'B'], ['M', 'N', 'W', 'H'], ['I', 'L', 'T', 'J'],
    ['V', 'Y', 'U', 'W'], ['K', 'X', 'Y'], ['S', 'Z'], ['N', 'Ñ'], ['A', 'H'],
  ];
  C.PARECIDAS_MIN = [
    ['b', 'd', 'p', 'q'], ['m', 'n', 'u', 'h'], ['a', 'o', 'e', 'c'], ['i', 'l', 'j', 't', 'f'], ['g', 'q', 'y', 'p'],
    ['v', 'w', 'y'], ['r', 'n'], ['s', 'z'], ['n', 'ñ'],
  ];
  C.parecidas = function (letra) {
    const grupos = letra === letra.toLowerCase() ? C.PARECIDAS_MIN : C.PARECIDAS_MAY;
    const set = new Set();
    grupos.forEach((g) => g.includes(letra) && g.forEach((x) => x !== letra && set.add(x)));
    return Array.from(set);
  };
  C.esParecida = (a, b) => C.parecidas(a).includes(b);

  C.TIPOGRAFIAS = [
    { nombre: 'escolar', css: '"Andika", "Atkinson Hyperlegible", sans-serif' },
    { nombre: 'clara', css: '"Atkinson Hyperlegible", Verdana, sans-serif' },
    { nombre: 'libro', css: '"Literata", Georgia, "Times New Roman", serif' },
    { nombre: 'máquina', css: '"Courier New", Courier, monospace', peso: 700 },
    { nombre: 'manuscrita', css: '"Playwrite ES", "Segoe Script", cursive', peso: 400 },
  ];
  C.FUENTE_MODELO = '"Andika", "Atkinson Hyperlegible", sans-serif';

  /* Vocabulario base. e = dibujo (emoji), svg = dibujo propio, s = sílabas */
  const B = [
    // objetos de casa
    ['CASA', 'objetos', '🏠', 'CA-SA'], ['MESA', 'objetos', 'svg:mesa', 'ME-SA'], ['MANO', 'objetos', '✋', 'MA-NO'],
    ['CAMA', 'objetos', '🛏️', 'CA-MA'], ['SILLA', 'objetos', '🪑', 'SI-LLA'], ['LLAVE', 'objetos', '🔑', 'LLA-VE'],
    ['TAZA', 'objetos', '☕', 'TA-ZA'], ['RELOJ', 'objetos', '⌚', 'RE-LOJ'], ['GAFAS', 'objetos', '👓', 'GA-FAS'],
    ['LIBRO', 'objetos', '📖', 'LI-BRO'], ['COCHE', 'objetos', '🚗', 'CO-CHE'], ['PUERTA', 'objetos', '🚪', 'PUER-TA'],
    ['VASO', 'objetos', '🥛', 'VA-SO'], ['TELÉFONO', 'objetos', '📞', 'TE-LÉ-FO-NO'], ['CUCHARA', 'objetos', '🥄', 'CU-CHA-RA'],
    ['LÁPIZ', 'objetos', '✏️', 'LÁ-PIZ'], ['PELOTA', 'objetos', '⚽', 'PE-LO-TA'], ['SOL', 'objetos', '☀️', 'SOL'],
    ['LUNA', 'objetos', '🌙', 'LU-NA'], ['FLOR', 'objetos', '🌼', 'FLOR'], ['ÁRBOL', 'objetos', '🌳', 'ÁR-BOL'],
    ['PERRO', 'objetos', '🐶', 'PE-RRO'], ['GATO', 'objetos', '🐱', 'GA-TO'], ['PEZ', 'objetos', '🐟', 'PEZ'],
    ['PATO', 'objetos', '🦆', 'PA-TO'], ['VACA', 'objetos', '🐄', 'VA-CA'], ['BOTA', 'objetos', '👢', 'BO-TA'],
    ['ROSA', 'objetos', '🌹', 'RO-SA'], ['DEDO', 'objetos', '☝️', 'DE-DO'], ['OJO', 'objetos', '👁️', 'O-JO'],
    // comidas
    ['PAN', 'comidas', '🍞', 'PAN'], ['AGUA', 'comidas', '💧', 'A-GUA'], ['LECHE', 'comidas', '🥛', 'LE-CHE'],
    ['QUESO', 'comidas', '🧀', 'QUE-SO'], ['UVA', 'comidas', '🍇', 'U-VA'], ['PERA', 'comidas', '🍐', 'PE-RA'],
    ['SOPA', 'comidas', '🍲', 'SO-PA'], ['CAFÉ', 'comidas', '☕', 'CA-FÉ'], ['HUEVO', 'comidas', '🥚', 'HUE-VO'],
    ['MANZANA', 'comidas', '🍎', 'MAN-ZA-NA'], ['TOMATE', 'comidas', '🍅', 'TO-MA-TE'], ['NARANJA', 'comidas', '🍊', 'NA-RAN-JA'],
    ['PLÁTANO', 'comidas', '🍌', 'PLÁ-TA-NO'], ['ARROZ', 'comidas', '🍚', 'A-RROZ'], ['PAELLA', 'comidas', '🥘', 'PA-E-LLA'],
    ['MIEL', 'comidas', '🍯', 'MIEL'], ['LIMÓN', 'comidas', '🍋', 'LI-MÓN'], ['PASTEL', 'comidas', '🍰', 'PAS-TEL'],
    // lugares
    ['PLAYA', 'lugares', '🏖️', 'PLA-YA'], ['PARQUE', 'lugares', '🌳', 'PAR-QUE'], ['IGLESIA', 'lugares', '⛪', 'I-GLE-SIA'],
    ['MERCADO', 'lugares', '🛒', 'MER-CA-DO'], ['FARMACIA', 'lugares', '💊', 'FAR-MA-CIA'], ['HOSPITAL', 'lugares', '🏥', 'HOS-PI-TAL'],
    ['CALLE', 'lugares', '🛣️', 'CA-LLE'], ['PUEBLO', 'lugares', '🏘️', 'PUE-BLO'], ['MAR', 'lugares', '🌊', 'MAR'],
    ['BAR', 'lugares', '🍷', 'BAR'], ['CAMPO', 'lugares', '🌾', 'CAM-PO'], ['MONTE', 'lugares', '⛰️', 'MON-TE'],
    // días
    ['LUNES', 'dias', 'svg:dia:1', 'LU-NES'], ['MARTES', 'dias', 'svg:dia:2', 'MAR-TES'], ['MIÉRCOLES', 'dias', 'svg:dia:3', 'MIÉR-CO-LES'],
    ['JUEVES', 'dias', 'svg:dia:4', 'JUE-VES'], ['VIERNES', 'dias', 'svg:dia:5', 'VIER-NES'], ['SÁBADO', 'dias', 'svg:dia:6', 'SÁ-BA-DO'],
    ['DOMINGO', 'dias', 'svg:dia:7', 'DO-MIN-GO'],
    // frases sencillas
    ['HOLA', 'frases', '👋', 'HO-LA'], ['GRACIAS', 'frases', '🙏', 'GRA-CIAS'], ['BUENOS DÍAS', 'frases', '🌅'],
    ['TENGO SED', 'frases', '💧'], ['TENGO HAMBRE', 'frases', '🍽️'], ['HOY HACE SOL', 'frases', '☀️'],
    ['TE QUIERO', 'frases', '❤️'], ['ESTOY BIEN', 'frases', '🙂'], ['QUIERO AGUA', 'frases', '💧'], ['BUENAS NOCHES', 'frases', '🌙'],
  ];
  C.BASE = B.map(([t, cat, dib, s], i) => ({ id: 'b' + i, texto: t, categoria: cat, dibujo: dib, silabas: s, base: true }));

  C.CATEGORIAS = [
    { id: 'nombre', nombre: 'Mi nombre', icono: '🪪' },
    { id: 'familia', nombre: 'Mi familia', icono: '👪' },
    { id: 'objetos', nombre: 'Cosas de casa', icono: '🏠' },
    { id: 'comidas', nombre: 'Comidas', icono: '🍎' },
    { id: 'lugares', nombre: 'Lugares', icono: '📍' },
    { id: 'dias', nombre: 'Días de la semana', icono: '📅' },
    { id: 'frases', nombre: 'Frases', icono: '💬' },
    { id: 'mias', nombre: 'Mis palabras', icono: '⭐' },
  ];

  const limpiar = (t) => String(t || '').trim().replace(/\s+/g, ' ').toUpperCase();

  /* Todas las palabras disponibles: personales primero */
  C.vocabulario = function () {
    const P = App.datos.perfil;
    const out = [];
    const nombre = limpiar(P.nombre);
    const apellidos = limpiar(P.apellidos);
    if (nombre) out.push({ id: 'p-nombre', texto: nombre, categoria: 'nombre', personal: true, dibujo: '🪪', foto: P.fotoPropia });
    if (apellidos) {
      apellidos.split(' ').filter((x) => x.length > 1).forEach((a, i) => out.push({ id: 'p-ap' + i, texto: a, categoria: 'nombre', personal: true, dibujo: '🪪' }));
      if (nombre) out.push({ id: 'p-completo', texto: nombre + ' ' + apellidos, categoria: 'nombre', personal: true, dibujo: '🪪' });
    }
    if (nombre) out.push({ id: 'p-mellamo', texto: 'ME LLAMO ' + nombre, categoria: 'frases', personal: true, dibujo: '👋' });
    (P.familiares || []).forEach((f) => {
      if (!limpiar(f.nombre)) return;
      out.push({ id: 'f-' + f.id, texto: limpiar(f.nombre), categoria: 'familia', personal: true, foto: f.foto, dibujo: '🙂', nota: f.parentesco });
      if (f.parentesco) out.push({ id: 'fp-' + f.id, texto: limpiar(f.parentesco), categoria: 'familia', personal: true, foto: f.foto, dibujo: '👪' });
    });
    (P.vocabulario || []).forEach((v) => {
      if (!limpiar(v.texto)) return;
      out.push({ id: 'v-' + v.id, texto: limpiar(v.texto), categoria: v.categoria || 'mias', personal: true, foto: v.foto, dibujo: v.dibujo || '⭐' });
    });
    const ocultas = new Set(P.ocultas || []);
    return out.concat(C.BASE.filter((b) => !ocultas.has(b.texto)));
  };
  C.porCategoria = (cat) => C.vocabulario().filter((v) => v.categoria === cat);
  C.buscar = (id) => C.vocabulario().find((v) => v.id === id);
  /* Palabras sueltas (sin espacios) con longitud entre min y max letras */
  C.palabras = function (min, max, opciones) {
    opciones = opciones || {};
    const todas = C.vocabulario().filter((v) => !/\s/.test(v.texto) && v.texto.length >= min && v.texto.length <= max && /^[A-ZÑÁÉÍÓÚÜ]+$/.test(v.texto));
    return opciones.soloBase ? todas.filter((v) => v.base) : todas;
  };
  /* Elige una palabra dando más peso a las personales y evitando repetir las recientes */
  const recientes = [];
  C.elegirPalabra = function (lista) {
    if (!lista.length) return null;
    let cand = lista.filter((v) => !recientes.includes(v.texto));
    if (!cand.length) cand = lista;
    const pers = cand.filter((v) => v.personal);
    const v = pers.length && Math.random() < 0.45 ? U.elegir(pers) : U.elegir(cand);
    recientes.push(v.texto);
    if (recientes.length > 6) recientes.shift();
    return v;
  };

  /* Texto según el ajuste de mayúsculas/minúsculas */
  C.mostrar = (t) => (App.datos.ajustes.mayusculas ? t.toUpperCase() : t.toLowerCase());

  /* División silábica aproximada del español (para palabras personales) */
  C.silabas = function (palabra) {
    const p = palabra.toUpperCase();
    const v = (c) => /[AEIOUÁÉÍÓÚÜ]/.test(c);
    const fuerte = (c) => /[AEOÁÉÍÓÚ]/.test(c);
    const grupos = ['BL', 'BR', 'CL', 'CR', 'DR', 'FL', 'FR', 'GL', 'GR', 'PL', 'PR', 'TR', 'CH', 'LL', 'RR'];
    // unidades: dígrafos como una consonante
    const u = [];
    for (let i = 0; i < p.length; i++) {
      const d = p.substr(i, 2);
      if (['CH', 'LL', 'RR'].includes(d)) {
        u.push(d);
        i++;
      } else u.push(p[i]);
    }
    const sil = [];
    let actual = '';
    let i = 0;
    while (i < u.length) {
      // consonantes iniciales
      while (i < u.length && !v(u[i])) actual += u[i++];
      // núcleo vocálico (diptongos)
      if (i < u.length) {
        actual += u[i++];
        while (i < u.length && v(u[i]) && !(fuerte(u[i]) && fuerte(u[i - 1]))) actual += u[i++];
      }
      // consonantes hasta la siguiente vocal
      let cons = [];
      let j = i;
      while (j < u.length && !v(u[j])) cons.push(u[j++]);
      if (j >= u.length) {
        actual += cons.join('');
        i = j;
        sil.push(actual);
        actual = '';
        break;
      }
      let quedan;
      if (cons.length <= 1) quedan = 0;
      else if (cons.length === 2) quedan = grupos.includes(cons.join('')) ? 0 : 1;
      else if (cons.length === 3) quedan = grupos.includes(cons.slice(1).join('')) ? 1 : 2;
      else quedan = 2;
      actual += cons.slice(0, quedan).join('');
      i += quedan;
      sil.push(actual);
      actual = '';
    }
    if (actual) sil.push(actual);
    return sil.filter(Boolean);
  };
  C.silabasDe = (item) => (item.silabas ? item.silabas.split('-') : C.silabas(item.texto));

  /* Frases para completar (escritura espontánea) */
  C.FRASES_COMPLETAR = [
    { inicio: 'Me gusta comer', ideas: ['PAN', 'SOPA', 'PAELLA', 'FRUTA', 'QUESO'] },
    { inicio: 'Hoy hace', ideas: ['SOL', 'FRÍO', 'CALOR', 'VIENTO'] },
    { inicio: 'Por la mañana tomo', ideas: ['CAFÉ', 'LECHE', 'TÉ', 'ZUMO'] },
    { inicio: 'Quiero mucho a', ideas: null }, // se rellena con la familia
    { inicio: 'Mi color favorito es el', ideas: ['AZUL', 'ROJO', 'VERDE', 'AMARILLO'] },
    { inicio: 'Me gusta ir al', ideas: ['PARQUE', 'MAR', 'CAMPO', 'MERCADO'] },
    { inicio: 'Hoy es', ideas: ['LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO', 'DOMINGO'] },
  ];

  /* Trazos de preescritura (coordinación visomotora). Coordenadas en un cuadro 0..1 */
  const linea = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  C.TRAZOS = [
    { nombre: 'Línea recta', voz: 'Sigue la línea de izquierda a derecha', puntos: linea(20, (t) => [0.12 + 0.76 * t, 0.5]) },
    { nombre: 'Línea de arriba abajo', voz: 'Sigue la línea de arriba abajo', puntos: linea(20, (t) => [0.5, 0.15 + 0.7 * t]) },
    { nombre: 'Línea inclinada', voz: 'Sigue la línea inclinada', puntos: linea(20, (t) => [0.2 + 0.6 * t, 0.2 + 0.6 * t]) },
    { nombre: 'Olas', voz: 'Sigue las olas despacio', puntos: linea(80, (t) => [0.1 + 0.8 * t, 0.5 + 0.18 * Math.sin(t * Math.PI * 4)]) },
    { nombre: 'Círculo', voz: 'Dibuja el círculo siguiendo la línea', puntos: linea(80, (t) => [0.5 + 0.26 * Math.cos(-Math.PI / 2 - t * 2 * Math.PI), 0.5 + 0.34 * Math.sin(-Math.PI / 2 - t * 2 * Math.PI)]), cerrado: true },
    { nombre: 'Montañas', voz: 'Sube y baja por las montañas', puntos: [[0.1, 0.7], [0.23, 0.3], [0.36, 0.7], [0.5, 0.3], [0.64, 0.7], [0.77, 0.3], [0.9, 0.7]] },
    { nombre: 'Puentes', voz: 'Haz los puentes uno detrás de otro', puntos: linea(90, (t) => [0.1 + 0.8 * t, 0.68 - 0.36 * Math.abs(Math.sin(t * Math.PI * 3))]) },
    { nombre: 'Bucles', voz: 'Haz los bucles con calma', puntos: linea(140, (t) => [0.14 + 0.66 * t + 0.07 * Math.cos(t * Math.PI * 8 + Math.PI), 0.5 - 0.18 * Math.sin(t * Math.PI * 8)]) },
    { nombre: 'Escalera', voz: 'Sube la escalera', puntos: [[0.12, 0.78], [0.3, 0.78], [0.3, 0.6], [0.48, 0.6], [0.48, 0.42], [0.66, 0.42], [0.66, 0.24], [0.86, 0.24]] },
  ];
})();
