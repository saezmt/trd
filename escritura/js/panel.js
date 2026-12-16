/* Panel para familiares y terapeutas: evolución, niveles y galería de escritos.
   Las cifras describen la práctica con la aplicación; no son una medida clínica. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;

  const P = (App.panel = { pestanas: [], actual: 'evolucion' });
  P.pestana = (id, nombre, pintar) => P.pestanas.push({ id, nombre, pintar });

  P.abrir = function (id) {
    history.pushState({ pantalla: 'panel' }, '');
    P.pintar(id);
  };
  P.pintar = function (id) {
    if (id) P.actual = id;
    const y = window.scrollY;
    const escena = App.ui.pantalla({ modo: 'adulto', titulo: 'Familia y terapeuta', clase: 'panel' });
    const nav = el('nav', { class: 'pestanas', role: 'tablist' },
      P.pestanas.map((p) => el('button', {
        class: 'pestana' + (p.id === P.actual ? ' activa' : ''), role: 'tab', 'aria-selected': p.id === P.actual ? 'true' : 'false',
        onclick: () => { P.pintar(p.id); },
      }, p.nombre)));
    const cuerpo = el('div', { class: 'panel-cuerpo', role: 'tabpanel' });
    escena.append(nav, cuerpo);
    const p = P.pestanas.find((x) => x.id === P.actual) || P.pestanas[0];
    p.pintar(cuerpo);
    if (P.mantenerScroll) window.scrollTo(0, y);
    P.mantenerScroll = false;
  };
  /* Repinta la pestaña actual sin moverse de sitio */
  P.refrescar = () => {
    P.mantenerScroll = true;
    P.pintar();
  };

  /* ------------------------------------------------------------------ cálculos */
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
  const media = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const conNota = (ints) => ints.filter((i) => i.correcto === true || i.correcto === false);
  const aciertos = (ints) => {
    const c = conNota(ints);
    return pct(c.filter((i) => i.correcto).length, c.length);
  };
  const trazado = (ints) => media(ints.filter((i) => (i.modulo === 'D' || i.modulo === 'E') && typeof i.puntuacion === 'number').map((i) => i.puntuacion));

  function semana(lunes) {
    const ini = new Date(lunes + 'T00:00:00').getTime();
    const fin = ini + 7 * 86400000;
    const ses = App.datos.sesiones.filter((s) => s.inicio >= ini && s.inicio < fin);
    const ints = App.datos.intentos.filter((i) => i.t >= ini && i.t < fin);
    const de = (m) => ints.filter((i) => i.modulo === m);
    return {
      lunes,
      minutos: U.minutos(ses.reduce((a, s) => a + s.ms, 0)),
      sesiones: ses.length,
      dias: new Set(ses.map((s) => s.fecha)).size,
      ejercicios: ints.length,
      A: aciertos(de('A')),
      B: aciertos(de('B')),
      C: aciertos(de('C')),
      D: trazado(ints),
      palabras: new Set(ints.filter((i) => i.modulo === 'B' || i.modulo === 'C' || (i.modulo === 'E' && i.paso === 2)).map((i) => i.item)).size,
      completas: ints.filter((i) => i.modulo === 'E' && i.paso === 6).length,
      libres: de('F').length,
      nA: conNota(de('A')).length, nB: conNota(de('B')).length, nC: conNota(de('C')).length,
    };
  }
  function semanas(n) {
    const out = [];
    const d = new Date(U.lunesDe(new Date()) + 'T12:00:00');
    for (let i = n - 1; i >= 0; i--) {
      const x = new Date(d);
      x.setDate(d.getDate() - 7 * i);
      out.push(semana(U.fechaISO(x)));
    }
    return out;
  }
  function letrasReconocidas() {
    const porLetra = {};
    App.datos.intentos.filter((i) => i.modulo === 'A' && i.item).forEach((i) => {
      const k = U.base(i.item);
      (porLetra[k] = porLetra[k] || []).push(i.correcto ? 1 : 0);
    });
    return App.contenido.ABC.map((l) => {
      const r = (porLetra[l] || []).slice(-10);
      const ok = r.reduce((a, b) => a + b, 0);
      const estado = r.length >= 3 && ok >= 3 && ok / r.length >= 0.7 ? 'reconocida' : r.length ? 'practicando' : 'pendiente';
      return { letra: l, intentos: (porLetra[l] || []).length, tasa: r.length ? Math.round((100 * ok) / r.length) : null, estado };
    });
  }

  /* ------------------------------------------------------------------ gráficos (SVG) */
  let tooltip = null;
  function mostrarTooltip(e, texto) {
    if (!tooltip) {
      tooltip = el('div', { class: 'viz-tooltip', role: 'tooltip' });
      document.body.appendChild(tooltip);
    }
    tooltip.textContent = texto;
    tooltip.style.display = 'block';
    const x = Math.min(window.innerWidth - tooltip.offsetWidth - 8, e.clientX + 14);
    tooltip.style.left = x + 'px';
    tooltip.style.top = e.clientY - tooltip.offsetHeight - 12 + window.scrollY + 'px';
  }
  const ocultarTooltip = () => tooltip && (tooltip.style.display = 'none');
  const NS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    return e;
  };

  function graficoBarras(datos, o) {
    const W = 720, H = 240, m = { l: 40, r: 12, t: 16, b: 34 };
    const max = Math.max(o.minimoEje || 10, ...datos.map((d) => d.v));
    const tope = Math.ceil(max / 4) * 4;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz', role: 'img', 'aria-label': o.titulo });
    const ph = H - m.t - m.b;
    const pw = W - m.l - m.r;
    for (let i = 0; i <= 4; i++) {
      const v = (tope / 4) * i;
      const y = m.t + ph - (v / tope) * ph;
      svg.append(s('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: 'viz-rejilla' }));
      const t = s('text', { x: m.l - 6, y: y + 4, class: 'viz-eje', 'text-anchor': 'end' });
      t.textContent = Math.round(v);
      svg.append(t);
    }
    const bw = pw / datos.length;
    datos.forEach((d, i) => {
      const h = (d.v / tope) * ph;
      const x = m.l + i * bw;
      if (d.v > 0) {
        const r = Math.min(4, h / 2, (bw - 4) / 2);
        const y0 = m.t + ph;
        const bx = x + 2, bwi = bw - 4;
        const path = `M${bx},${y0} V${y0 - h + r} Q${bx},${y0 - h} ${bx + r},${y0 - h} H${bx + bwi - r} Q${bx + bwi},${y0 - h} ${bx + bwi},${y0 - h + r} V${y0} Z`;
        svg.append(s('path', { d: path, class: 'viz-barra' }));
      }
      const hit = s('rect', { x, y: m.t, width: bw, height: ph, fill: 'transparent' });
      hit.addEventListener('pointermove', (e) => mostrarTooltip(e, d.etiqueta + ': ' + d.v + ' ' + o.unidad));
      hit.addEventListener('pointerleave', ocultarTooltip);
      svg.append(hit);
      if (d.marca) {
        const t = s('text', { x: x + bw / 2, y: H - 12, class: 'viz-eje', 'text-anchor': 'middle' });
        t.textContent = d.marca;
        svg.append(t);
      }
    });
    svg.append(s('line', { x1: m.l, x2: W - m.r, y1: m.t + ph, y2: m.t + ph, class: 'viz-base' }));
    return svg;
  }

  function graficoLineas(etiquetas, series, o) {
    const W = 720, H = 280, m = { l: 44, r: 96, t: 16, b: 34 };
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'viz', role: 'img', 'aria-label': o.titulo });
    const ph = H - m.t - m.b;
    const pw = W - m.l - m.r;
    const X = (i) => m.l + (etiquetas.length === 1 ? pw / 2 : (i / (etiquetas.length - 1)) * pw);
    const Y = (v) => m.t + ph - (v / 100) * ph;
    [0, 25, 50, 75, 100].forEach((v) => {
      svg.append(s('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v), class: 'viz-rejilla' }));
      const t = s('text', { x: m.l - 6, y: Y(v) + 4, class: 'viz-eje', 'text-anchor': 'end' });
      t.textContent = v + '%';
      svg.append(t);
    });
    etiquetas.forEach((e, i) => {
      const t = s('text', { x: X(i), y: H - 12, class: 'viz-eje', 'text-anchor': 'middle' });
      t.textContent = e;
      svg.append(t);
    });
    const finales = [];
    series.forEach((se) => {
      const pts = se.valores.map((v, i) => (v === null ? null : [X(i), Y(v), v, i]));
      let d = '';
      let pluma = false;
      pts.forEach((p) => {
        if (!p) return (pluma = false);
        d += (pluma ? 'L' : 'M') + p[0] + ',' + p[1] + ' ';
        pluma = true;
      });
      if (d) svg.append(s('path', { d, class: 'viz-linea', stroke: se.color }));
      pts.forEach((p) => {
        if (!p) return;
        svg.append(s('circle', { cx: p[0], cy: p[1], r: 4.5, fill: se.color, class: 'viz-punto' }));
        const hit = s('circle', { cx: p[0], cy: p[1], r: 14, fill: 'transparent' });
        hit.addEventListener('pointermove', (e) => mostrarTooltip(e, se.nombre + ' · ' + etiquetas[p[3]] + ': ' + p[2] + '%'));
        hit.addEventListener('pointerleave', ocultarTooltip);
        svg.append(hit);
      });
      const ult = pts.filter(Boolean).pop();
      if (ult) finales.push({ y: ult[1], x: ult[0], nombre: se.nombre, color: se.color });
    });
    // etiquetas directas al final, separadas para que no se pisen
    finales.sort((a, b) => a.y - b.y);
    for (let i = 1; i < finales.length; i++) if (finales[i].y - finales[i - 1].y < 16) finales[i].y = finales[i - 1].y + 16;
    finales.forEach((f) => {
      svg.append(s('circle', { cx: m.l + pw + 12, cy: f.y - 4, r: 4, fill: f.color }));
      const t = s('text', { x: m.l + pw + 20, y: f.y, class: 'viz-etiqueta' });
      t.textContent = f.nombre;
      svg.append(t);
    });
    return svg;
  }

  const tarjeta = (titulo, ...hijos) => el('section', { class: 'tarjeta-panel' }, el('h2', { text: titulo }), ...hijos);
  const cifra = (valor, texto) => el('div', { class: 'cifra' }, el('span', { class: 'cifra-valor', text: valor }), el('span', { class: 'cifra-texto', text: texto }));
  const fmt = (v, suf) => (v === null || v === undefined ? '—' : v + (suf || ''));

  /* ------------------------------------------------------------------ pestaña: evolución */
  P.pestana('evolucion', 'Evolución', (c) => {
    const D = App.datos;
    const totalMs = D.sesiones.reduce((a, s) => a + s.ms, 0);
    const ultima = D.sesiones[D.sesiones.length - 1];
    const hace7 = Date.now() - 7 * 86400000;
    const dias7 = new Set(D.sesiones.filter((s) => s.inicio >= hace7).map((s) => s.fecha)).size;
    c.appendChild(el('p', { class: 'aviso-clinico', role: 'note' },
      el('strong', { text: 'Para leer estos datos: ' }),
      'describen la práctica realizada en la aplicación (tiempo, ejercicios y aciertos a la primera). No son una medida clínica de la recuperación neurológica ni sustituyen la valoración del equipo de rehabilitación.'));
    c.appendChild(el('div', { class: 'cifras' },
      cifra(String(D.sesiones.length), 'sesiones'),
      cifra(U.minutos(totalMs) + ' min', 'de práctica en total'),
      cifra(dias7 + ' de 7', 'días con práctica esta última semana'),
      cifra(ultima ? U.fechaCorta(ultima.inicio) : '—', 'última sesión')));

    // minutos por día (28 días)
    const dias = [];
    for (let i = 27; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const f = U.fechaISO(d);
      const v = U.minutos(D.sesiones.filter((s) => s.fecha === f).reduce((a, s) => a + s.ms, 0));
      dias.push({ v, etiqueta: U.fechaLarga(d), marca: d.getDay() === 1 || i === 0 ? U.fechaCorta(d) : '' });
    }
    c.appendChild(tarjeta('Tiempo de práctica por día (últimas 4 semanas)', el('div', { class: 'viz-caja' }, graficoBarras(dias, { titulo: 'Minutos de práctica por día', unidad: 'min' })), el('p', { class: 'viz-nota', text: 'Minutos de práctica activa cada día.' })));

    // evolución semanal
    const sem = semanas(8);
    const etiq = sem.map((x) => U.fechaCorta(x.lunes + 'T12:00:00'));
    const series = [
      { nombre: 'Letras', color: '#257de0', valores: sem.map((x) => x.A) },
      { nombre: 'Formar', color: '#f47230', valores: sem.map((x) => x.B) },
      { nombre: 'Ordenar', color: '#00b894', valores: sem.map((x) => x.C) },
      { nombre: 'Trazado', color: '#d28e05', valores: sem.map((x) => x.D) },
    ];
    const leyenda = el('ul', { class: 'viz-leyenda' }, series.map((x) => el('li', {}, el('span', { class: 'viz-muestra', style: { background: x.color } }), x.nombre)));
    const tablaSem = el('table', { class: 'tabla' },
      el('thead', {}, el('tr', {}, el('th', { text: 'Semana del' }), series.map((x) => el('th', { text: x.nombre })))),
      el('tbody', {}, sem.map((x, i) => el('tr', {}, el('td', { text: etiq[i] }), series.map((se) => el('td', { text: fmt(se.valores[i], '%') }))))));
    const det = el('details', { class: 'ver-tabla' }, el('summary', { text: 'Ver los datos en tabla' }), tablaSem);
    c.appendChild(tarjeta('Evolución semanal de la precisión', leyenda, el('div', { class: 'viz-caja' }, graficoLineas(etiq, series, { titulo: 'Porcentaje semanal de aciertos a la primera y puntuación media de trazado' })),
      el('p', { class: 'viz-nota', text: 'Letras, Formar y Ordenar: % de ejercicios resueltos a la primera, sin pistas. Trazado: puntuación media (0-100) de cobertura y precisión al repasar o copiar. Los huecos son semanas sin ese ejercicio.' }), det));

    // comparación semanal
    const [ant, act] = semanas(2);
    const fila = (nombre, a, b, suf) => {
      let flecha = '';
      if (typeof a === 'number' && typeof b === 'number' && a !== b) flecha = b > a ? ' ▲' : ' ▼';
      return el('tr', {}, el('th', { scope: 'row', text: nombre }), el('td', { text: fmt(a, suf) }), el('td', {}, fmt(b, suf), flecha ? el('span', { class: 'flecha', text: flecha }) : null));
    };
    c.appendChild(tarjeta('Esta semana frente a la anterior',
      el('table', { class: 'tabla comparacion' },
        el('thead', {}, el('tr', {}, el('th', { text: '' }), el('th', { text: 'Semana anterior' }), el('th', { text: 'Esta semana' }))),
        el('tbody', {},
          fila('Minutos de práctica', ant.minutos, act.minutos),
          fila('Días con práctica', ant.dias, act.dias),
          fila('Ejercicios realizados', ant.ejercicios, act.ejercicios),
          fila('Letras: aciertos a la primera', ant.A, act.A, '%'),
          fila('Formar palabras: aciertos', ant.B, act.B, '%'),
          fila('Ordenar letras: aciertos', ant.C, act.C, '%'),
          fila('Trazado: puntuación media', ant.D, act.D),
          fila('Palabras distintas formadas', ant.palabras, act.palabras),
          fila('Palabras completadas (6 pasos)', ant.completas, act.completas),
          fila('Escritos libres', ant.libres, act.libres))),
      el('p', { class: 'viz-nota', text: '▲ / ▼ indican solo si la cifra es mayor o menor; pocas repeticiones pueden hacer variar mucho los porcentajes.' })));

    // letras reconocidas
    const letras = letrasReconocidas();
    const nRec = letras.filter((l) => l.estado === 'reconocida').length;
    c.appendChild(tarjeta('Letras reconocidas: ' + nRec + ' de ' + letras.length,
      el('div', { class: 'rejilla-abc' }, letras.map((l) => el('div', {
        class: 'celda-letra ' + l.estado, title: l.letra + ': ' + (l.intentos ? l.intentos + ' intentos, ' + l.tasa + '% a la primera (últimos 10)' : 'sin practicar'),
      }, el('span', { class: 'cl-letra', text: l.letra }), el('span', { class: 'cl-dato', text: l.tasa === null ? '·' : l.tasa + '%' })))),
      el('ul', { class: 'viz-leyenda' },
        el('li', {}, el('span', { class: 'viz-muestra reconocida' }), 'Reconocida (3 o más aciertos y 70 % o más)'),
        el('li', {}, el('span', { class: 'viz-muestra practicando' }), 'Practicando'),
        el('li', {}, el('span', { class: 'viz-muestra pendiente' }), 'Aún sin practicar'))));

    // palabras construidas
    const cuenta = {};
    D.intentos.filter((i) => i.modulo === 'B' || i.modulo === 'C' || (i.modulo === 'E' && (i.paso === 2 || i.paso === 3))).forEach((i) => (cuenta[i.item] = (cuenta[i.item] || 0) + 1));
    const listaPal = Object.entries(cuenta).sort((a, b) => b[1] - a[1]);
    c.appendChild(tarjeta('Palabras construidas: ' + listaPal.length,
      listaPal.length ? el('div', { class: 'chips' }, listaPal.slice(0, 80).map(([p, n]) => el('span', { class: 'chip' }, p, el('b', { text: ' ×' + n })))) : el('p', { class: 'vacio', text: 'Todavía no hay palabras construidas.' })));

    // capacidad de trazado
    const act2 = App.modulos.D.ACTIVIDADES;
    const hace14 = Date.now() - 14 * 86400000;
    const tr = D.intentos.filter((i) => (i.modulo === 'D' || i.modulo === 'E') && typeof i.puntuacion === 'number');
    const filaTr = (nombre, xs) => {
      const r = xs.filter((i) => i.t >= hace14);
      const v = xs.filter((i) => i.t < hace14);
      return el('tr', {}, el('th', { scope: 'row', text: nombre }), el('td', { text: String(xs.length) }),
        el('td', { text: fmt(media(v.map((i) => i.cobertura).filter((x) => x !== null)), '%') + ' / ' + fmt(media(v.map((i) => i.precision).filter((x) => x !== null)), '%') }),
        el('td', { text: fmt(media(r.map((i) => i.cobertura).filter((x) => x !== null)), '%') + ' / ' + fmt(media(r.map((i) => i.precision).filter((x) => x !== null)), '%') }));
    };
    c.appendChild(tarjeta('Capacidad de trazado',
      el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {}, el('th', { text: 'Actividad' }), el('th', { text: 'Veces' }), el('th', { text: 'Antes (cobertura / precisión)' }), el('th', { text: 'Últimas 2 semanas' }))),
        el('tbody', {},
          act2.map((a) => filaTr(a.nombre, tr.filter((i) => i.modulo === 'D' && i.actividad === a.id))),
          filaTr('Mis palabras (repasar, copiar, escribir)', tr.filter((i) => i.modulo === 'E')))),
      el('p', { class: 'viz-nota', text: 'Cobertura: parte del modelo recorrida con el trazo. Precisión: parte del trazo que queda cerca del modelo. Al copiar o escribir sin modelo se compara la forma, de manera aproximada.' })));

    // niveles alcanzados
    c.appendChild(tarjeta('Nivel de dificultad actual', el('ul', { class: 'lista-niveles' },
      ['A', 'B', 'C', 'D'].map((m) => {
        const e = App.nivel.estado(m);
        return el('li', {}, el('b', { text: App.modulos[m].titulo + ': ' }), 'nivel ' + e.nivel + ' de ' + App.nivel.max(m) + ' — ' + App.nivel.nombre(m) + (e.auto ? '' : ' (fijado a mano)'));
      }),
      el('li', {}, el('b', { text: 'Mis palabras: ' }), ((n) => n + (n === 1 ? ' palabra completada' : ' palabras completadas') + ' en los 6 pasos')(Object.values((App.datos.progreso.E || {}).palabras || {}).filter((x) => x.paso >= 6).length)))));

    // sesiones
    const ult = D.sesiones.slice(-20).reverse();
    c.appendChild(tarjeta('Últimas sesiones',
      ult.length ? el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {}, ['Fecha', 'Hora', 'Minutos', 'Ejercicios', 'Aciertos a la primera', 'Módulos'].map((t) => el('th', { text: t })))),
        el('tbody', {}, ult.map((x) => el('tr', {},
          el('td', { text: U.fechaLarga(x.inicio) }),
          el('td', { text: new Date(x.inicio).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) }),
          el('td', { text: String(U.minutos(x.ms)) }),
          el('td', { text: String(x.ejercicios) }),
          el('td', { text: fmt(pct(x.aciertos, x.conNota), '%') }),
          el('td', { text: Object.keys(x.modulos || {}).sort().map((k) => (App.modulos[k] ? App.modulos[k].titulo : k)).join(', ') }))))) : el('p', { class: 'vacio', text: 'Todavía no hay sesiones.' })));

    c.appendChild(el('div', { class: 'fila-botones' }, el('button', { class: 'btn btn-secundario', onclick: () => window.print() }, '🖨 Imprimir este informe')));
  });

  /* ------------------------------------------------------------------ pestaña: escritos */
  P.pestana('escritos', 'Escritos', (c) => {
    const filtros = [
      ['todos', 'Todos'], ['nombre', 'Su nombre'], ['letras', 'Letras y números'], ['palabras', 'Palabras'], ['libres', 'Escritura libre'], ['teclado', 'Con teclado'],
    ];
    let filtro = 'todos';
    let limite = 48;
    const rejilla = el('div', { class: 'galeria' });
    const coincide = (m) => {
      if (filtro === 'todos') return true;
      if (filtro === 'teclado') return m.modo === 'teclado';
      if (m.modo === 'teclado') return false;
      if (filtro === 'nombre') return (m.etiqueta || '').startsWith('nombre') || (App.datos.perfil.nombre && U.base(m.texto || '') === U.base(App.datos.perfil.nombre));
      if (filtro === 'letras') return (m.texto || '').length === 1;
      if (filtro === 'libres') return m.modulo === 'F';
      return (m.texto || '').length > 1 && m.modo !== 'trazo';
    };
    const pintar = () => {
      rejilla.innerHTML = '';
      const lista = App.datos.muestras.filter(coincide).slice().reverse();
      if (!lista.length) rejilla.appendChild(el('p', { class: 'vacio', text: 'Aún no hay escritos guardados en este grupo.' }));
      lista.slice(0, limite).forEach((m) => {
        const fig = el('figure', { class: 'escrito' });
        if (m.modo === 'teclado') fig.appendChild(el('div', { class: 'escrito-teclado', text: m.texto }));
        else {
          const img = el('img', { alt: 'Escrito: ' + (m.texto || ''), loading: 'lazy' });
          App.almacen.urlImagen(m.id).then((u) => u && (img.src = u));
          fig.appendChild(img);
        }
        const modos = { trazo: 'trazo', contorno: 'contorno', punteado: 'punteado', copiar: 'copiado', libre: 'sin modelo', teclado: 'teclado' };
        fig.appendChild(el('figcaption', {}, el('b', { text: m.texto || m.etiqueta || '' }), ' · ' + (modos[m.modo] || m.modo) + ' · ' + U.fechaCorta(m.t)));
        rejilla.appendChild(fig);
      });
      if (lista.length > limite) rejilla.appendChild(el('button', { class: 'btn btn-secundario', onclick: () => { limite += 48; pintar(); } }, 'Ver más'));
    };
    c.append(
      el('p', { text: 'Aquí se guardan los escritos para comparar cómo cambian con el tiempo (los más recientes primero).' }),
      el('div', { class: 'filtros', role: 'group', 'aria-label': 'Filtrar escritos' }, filtros.map(([id, n]) => el('button', {
        class: 'filtro' + (id === filtro ? ' activo' : ''), 'aria-pressed': id === filtro ? 'true' : 'false',
        onclick: (e) => { filtro = id; limite = 48; U.$$('.filtro', c).forEach((b) => { b.classList.toggle('activo', b === e.currentTarget); b.setAttribute('aria-pressed', b === e.currentTarget ? 'true' : 'false'); }); pintar(); },
      }, n))),
      rejilla);
    pintar();
  });

  /* ------------------------------------------------------------------ pestaña: niveles */
  P.pestana('niveles', 'Niveles', (c) => {
    c.appendChild(el('p', { text: 'La aplicación sube de nivel solo tras varios aciertos seguidos (5 de los últimos 6) y baja si hay muchas dificultades. Aquí puede fijar el nivel según la indicación del terapeuta.' }));
    ['A', 'B', 'C', 'D'].forEach((m) => {
      const e = App.nivel.estado(m);
      const sel = el('select', { class: 'campo', 'aria-label': 'Nivel de ' + App.modulos[m].titulo, onchange: () => { App.nivel.fijar(m, +sel.value, 'manual'); P.refrescar(); } },
        App.NIVELES[m].map((n, i) => el('option', { value: i + 1, selected: e.nivel === i + 1 }, i + 1 + '. ' + n)));
      const auto = el('input', { type: 'checkbox', checked: e.auto, id: 'auto-' + m, onchange: () => App.nivel.automatico(m, auto.checked) });
      const hist = (e.historial || []).slice(-4).reverse();
      c.appendChild(tarjeta(App.modulos[m].titulo,
        el('label', { class: 'etiqueta' }, 'Nivel actual'), sel,
        el('label', { class: 'casilla', for: 'auto-' + m }, auto, ' Ajustar el nivel automáticamente'),
        hist.length ? el('p', { class: 'nota-suave', text: 'Últimos cambios: ' + hist.map((h) => U.fechaCorta(h.t) + ' → nivel ' + h.nivel + ' (' + ({ sube: 'subió', baja: 'bajó', manual: 'a mano', pausa: 'más fácil tras pausa' }[h.motivo] || h.motivo) + ')').join(' · ') }) : null));
    });
    const pal = Object.entries((App.datos.progreso.E || {}).palabras || {}).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
    c.appendChild(tarjeta('Mis palabras: progreso por palabra',
      pal.length ? el('table', { class: 'tabla' },
        el('thead', {}, el('tr', {}, ['Palabra', 'Paso alcanzado', 'Veces completada', ''].map((t) => el('th', { text: t })))),
        el('tbody', {}, pal.map(([p, x]) => el('tr', {}, el('td', { text: p }), el('td', { text: x.paso + ' de 6' }), el('td', { text: String(x.completas || 0) }),
          el('td', {}, el('button', { class: 'btn btn-pequeno', onclick: () => { delete App.datos.progreso.E.palabras[p]; App.almacen.guardar('progreso'); P.refrescar(); } }, 'Reiniciar')))))) : el('p', { class: 'vacio', text: 'Todavía no se ha practicado ninguna palabra.' })));
  });
})();
