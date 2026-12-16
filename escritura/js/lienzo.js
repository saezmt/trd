/* Lienzo de escritura (HTML5 Canvas).
   - Funciona con ratón, dedo o lápiz digital (según el ajuste elegido).
   - Con lápiz se ignora el roce de la palma de la mano.
   - Suavizado opcional del trazo (ayuda si hay temblor).
   - Dibuja una pauta de cuaderno y, si se pide, el modelo: contorno, punteado o un trazo guía.
   - Valora el trazado de forma tolerante: cuánto de la letra se ha recorrido (cobertura)
     y cuánto de lo dibujado cae cerca de la letra (precisión). Nunca exige perfección. */
(function () {
  'use strict';
  const App = window.App;
  const U = App.util;
  const el = U.el;

  App.fuentesListas = (document.fonts && document.fonts.load
    ? Promise.all([
        document.fonts.load('700 100px "Andika"'),
        document.fonts.load('400 100px "Andika"'),
        document.fonts.load('700 100px "Atkinson Hyperlegible"'),
      ]).catch(() => {})
    : Promise.resolve()
  ).then(() => U.esperar(0));

  let vioLapiz = false;
  const TINTA = '#1d2f6f';

  class Lienzo {
    /* o: { modelo: {texto, estilo:'contorno'|'punteado'|null, fuente}, trazo: {puntos, cerrado},
            lineas: n (líneas de pauta si no hay modelo), alTrazar: fn } */
    constructor(contenedor, o) {
      this.o = o || {};
      this.trazos = [];
      this.actual = null;
      this.punteroActivo = null;
      this.pistaVisible = false;
      this.caja = el('div', { class: 'lienzo' });
      this.fondo = el('canvas', { class: 'lienzo-fondo', 'aria-hidden': 'true' });
      this.tinta = el('canvas', { class: 'lienzo-tinta', role: 'img', 'aria-label': 'Espacio para escribir' });
      this.caja.append(this.fondo, this.tinta);
      contenedor.appendChild(this.caja);
      this.cf = this.fondo.getContext('2d');
      this.ct = this.tinta.getContext('2d');
      this._eventos();
      this.ro = new ResizeObserver(() => this.ajustar());
      this.ro.observe(this.caja);
      App.fuentesListas.then(() => this.ajustar());
    }

    destruir() {
      this.ro.disconnect();
    }

    get grosor() {
      const a = App.datos.ajustes;
      const f = { raton: 0.024, tactil: 0.032, lapiz: 0.02 }[a.dispositivo || 'tactil'] || 0.028;
      const k = { fino: 0.7, normal: 1, grueso: 1.45 }[a.grosor || 'normal'] || 1;
      return Math.max(4, Math.min(this.w, this.h * 1.6) * f * k);
    }

    ajustar() {
      const r = this.caja.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      this.w = r.width;
      this.h = r.height;
      this.dpr = dpr;
      for (const c of [this.fondo, this.tinta]) {
        c.width = Math.round(r.width * dpr);
        c.height = Math.round(r.height * dpr);
        c.style.width = r.width + 'px';
        c.style.height = r.height + 'px';
        c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      this.disp = this._disposicion();
      this._pintarFondo();
      this._repintarTinta();
    }

    /* ---------- disposición del texto y la pauta ---------- */
    _fuente(tam, fuente) {
      return '700 ' + tam + 'px ' + (fuente || App.contenido.FUENTE_MODELO);
    }
    _disposicion() {
      const W = this.w;
      const H = this.h;
      const m = this.o.modelo;
      const ctx = this.cf;
      const anchoUtil = W * 0.86;
      const medir = (t, tam, fuente) => {
        ctx.font = this._fuente(tam, fuente);
        return ctx.measureText(t).width;
      };
      let lineas;
      let tam;
      if (m && m.texto) {
        const texto = m.texto;
        const palabras = texto.split(' ');
        tam = Math.min(H * 0.74, (anchoUtil / Math.max(1, medir(texto, 100, m.fuente))) * 100);
        lineas = [texto];
        if (tam < H * 0.3 && palabras.length > 1) {
          // dos líneas
          let mejor = null;
          for (let i = 1; i < palabras.length; i++) {
            const a = palabras.slice(0, i).join(' ');
            const b = palabras.slice(i).join(' ');
            const ancho = Math.max(medir(a, 100, m.fuente), medir(b, 100, m.fuente));
            if (!mejor || ancho < mejor.ancho) mejor = { a, b, ancho };
          }
          const t2 = Math.min(H * 0.32, (anchoUtil / mejor.ancho) * 100);
          if (t2 > tam) {
            tam = t2;
            lineas = [mejor.a, mejor.b];
          }
        }
      } else {
        const n = this.o.lineas || 1;
        tam = n === 1 ? H * 0.7 : (H / n) * 0.66;
        lineas = Array(n).fill('');
      }
      ctx.font = this._fuente(tam, m && m.fuente);
      const mH = ctx.measureText('H');
      const mx = ctx.measureText('x');
      const cap = mH.actualBoundingBoxAscent || tam * 0.7;
      const xh = mx.actualBoundingBoxAscent || tam * 0.5;
      const alto = H / lineas.length;
      return {
        tam,
        cap,
        xh,
        lineas: lineas.map((t, i) => {
          const base = alto * i + alto * 0.5 + cap * 0.5 - tam * 0.06;
          return { texto: t, base, x: t ? (W - medir(t, tam, m && m.fuente)) / 2 : W * 0.08 };
        }),
      };
    }

    _pintarFondo() {
      const c = this.cf;
      const W = this.w;
      const H = this.h;
      c.clearRect(0, 0, W, H);
      // margen de cuaderno
      c.strokeStyle = 'rgba(208, 92, 74, 0.35)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(W * 0.04, 0);
      c.lineTo(W * 0.04, H);
      c.stroke();
      const d = this.disp;
      if (this.o.trazo) return this._pintarTrazoGuia();
      // pauta
      d.lineas.forEach((l) => {
        const lin = (y, color, ancho, guion) => {
          c.strokeStyle = color;
          c.lineWidth = ancho;
          c.setLineDash(guion || []);
          c.beginPath();
          c.moveTo(W * 0.04 + 4, y);
          c.lineTo(W - 8, y);
          c.stroke();
          c.setLineDash([]);
        };
        lin(l.base - d.cap, 'rgba(80, 120, 170, 0.35)', 1.5);
        lin(l.base - d.xh, 'rgba(80, 120, 170, 0.32)', 1.5, [8, 8]);
        lin(l.base, 'rgba(50, 95, 150, 0.6)', 2.5);
        lin(l.base + d.tam * 0.22, 'rgba(80, 120, 170, 0.22)', 1.2);
      });
      const m = this.o.modelo;
      if (m && m.texto && m.estilo) this._pintarTexto(c, m.estilo, m.fuente);
      if (this.pistaVisible && m && m.texto) this._pintarTexto(c, 'pista', m.fuente);
    }

    _pintarTexto(c, estilo, fuente) {
      const d = this.disp;
      c.save();
      c.font = this._fuente(d.tam, fuente);
      c.textBaseline = 'alphabetic';
      c.lineJoin = 'round';
      d.lineas.forEach((l) => {
        if (!l.texto) return;
        if (estilo === 'contorno') {
          c.fillStyle = '#e7eef7';
          c.fillText(l.texto, l.x, l.base);
          c.strokeStyle = '#6d84a0';
          c.lineWidth = Math.max(2, d.tam * 0.014);
          c.strokeText(l.texto, l.x, l.base);
        } else if (estilo === 'pista') {
          c.fillStyle = 'rgba(214, 154, 60, 0.28)';
          c.fillText(l.texto, l.x, l.base);
        } else if (estilo === 'relleno') {
          c.fillStyle = '#000';
          c.fillText(l.texto, l.x, l.base);
        } else if (estilo === 'punteado') {
          // letra hueca con el contorno hecho de puntos redondos
          c.fillStyle = '#eef3f9';
          c.fillText(l.texto, l.x, l.base);
          c.strokeStyle = '#5f7898';
          c.lineCap = 'round';
          c.lineWidth = Math.max(4, d.tam * 0.03);
          c.setLineDash([0.1, Math.max(10, d.tam * 0.065)]);
          c.strokeText(l.texto, l.x, l.base);
          c.setLineDash([]);
        }
      });
      c.restore();
    }

    _puntosTrazo() {
      // cuadro centrado y proporcionado para el trazo guía
      const lado = Math.min(this.w * 0.95, this.h * 1.7);
      const x0 = (this.w - lado) / 2;
      const alto = Math.min(this.h, lado * 0.62);
      const y0 = (this.h - alto) / 2;
      return this.o.trazo.puntos.map(([x, y]) => [x0 + x * lado, y0 + y * alto]);
    }
    _anchoBanda() {
      return Math.max(26, Math.min(this.w, this.h * 1.6) * 0.07);
    }
    _camino(c, pts) {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    }
    _pintarTrazoGuia() {
      const c = this.cf;
      const pts = this._puntosTrazo();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = '#e4ecf5';
      c.lineWidth = this._anchoBanda();
      this._camino(c, pts);
      c.stroke();
      c.strokeStyle = '#7d93ad';
      c.lineWidth = 3;
      c.setLineDash([10, 10]);
      this._camino(c, pts);
      c.stroke();
      c.setLineDash([]);
      // punto de inicio
      const [x, y] = pts[0];
      c.fillStyle = '#3f8a5f';
      c.beginPath();
      c.arc(x, y, this._anchoBanda() * 0.42, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(x - 5, y - 8);
      c.lineTo(x + 9, y);
      c.lineTo(x - 5, y + 8);
      c.closePath();
      c.fill();
    }

    /* ---------- entrada ---------- */
    _acepta(e) {
      const disp = App.datos.ajustes.dispositivo;
      if (e.pointerType === 'pen') vioLapiz = true;
      if (disp === 'lapiz' && vioLapiz && e.pointerType === 'touch') return false;
      if (e.pointerType === 'mouse' && e.buttons !== undefined && !(e.buttons & 1) && e.type === 'pointerdown') return false;
      return true;
    }
    _punto(e) {
      const r = this.tinta.getBoundingClientRect();
      return [(e.clientX - r.left) / this.w, (e.clientY - r.top) / this.h];
    }
    _eventos() {
      const t = this.tinta;
      t.addEventListener('pointerdown', (e) => {
        if (!this._acepta(e)) return;
        if (this.punteroActivo !== null) return; // un solo dedo a la vez
        e.preventDefault();
        this.punteroActivo = e.pointerId;
        try {
          t.setPointerCapture(e.pointerId);
        } catch (er) {}
        this.actual = [this._punto(e)];
        this.trazos.push(this.actual);
        this._pintarPunto(this.actual[0]);
      });
      const mover = (e) => {
        if (e.pointerId !== this.punteroActivo || !this.actual) return;
        e.preventDefault();
        const eventos = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        for (const ev of eventos.length ? eventos : [e]) {
          let p = this._punto(ev);
          const ant = this.actual[this.actual.length - 1];
          if (App.datos.ajustes.suavizar) p = [ant[0] + (p[0] - ant[0]) * 0.45, ant[1] + (p[1] - ant[1]) * 0.45];
          if (Math.hypot((p[0] - ant[0]) * this.w, (p[1] - ant[1]) * this.h) < 1.2) continue;
          this.actual.push(p);
          this._pintarTramo(this.actual, this.actual.length - 1);
        }
      };
      t.addEventListener('pointermove', mover);
      const fin = (e) => {
        if (e.pointerId !== this.punteroActivo) return;
        this.punteroActivo = null;
        this.actual = null;
        if (this.o.alTrazar) this.o.alTrazar();
      };
      t.addEventListener('pointerup', fin);
      t.addEventListener('pointercancel', fin);
      t.addEventListener('lostpointercapture', fin);
      t.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    _estiloTinta(c, ancho) {
      c.strokeStyle = TINTA;
      c.fillStyle = TINTA;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.lineWidth = ancho || this.grosor;
    }
    _pintarPunto(p) {
      const c = this.ct;
      this._estiloTinta(c);
      c.beginPath();
      c.arc(p[0] * this.w, p[1] * this.h, this.grosor / 2, 0, Math.PI * 2);
      c.fill();
    }
    _pintarTramo(tr, i) {
      const c = this.ct;
      this._estiloTinta(c);
      const P = (k) => [tr[k][0] * this.w, tr[k][1] * this.h];
      c.beginPath();
      if (i < 2) {
        const a = P(i - 1);
        const b = P(i);
        c.moveTo(a[0], a[1]);
        c.lineTo(b[0], b[1]);
      } else {
        const a = P(i - 2);
        const b = P(i - 1);
        const d = P(i);
        c.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        c.quadraticCurveTo(b[0], b[1], (b[0] + d[0]) / 2, (b[1] + d[1]) / 2);
      }
      c.stroke();
    }
    _dibujarTrazos(c, w, h, ancho, transformar) {
      this._estiloTinta(c, ancho);
      for (const tr of this.trazos) {
        const pts = tr.map((p) => (transformar ? transformar(p) : [p[0] * w, p[1] * h]));
        if (pts.length === 1) {
          c.beginPath();
          c.arc(pts[0][0], pts[0][1], ancho / 2, 0, Math.PI * 2);
          c.fill();
          continue;
        }
        c.beginPath();
        c.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) {
          c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
        }
        c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
        c.stroke();
      }
    }
    _repintarTinta() {
      this.ct.clearRect(0, 0, this.w, this.h);
      this._dibujarTrazos(this.ct, this.w, this.h, this.grosor);
    }

    /* ---------- acciones ---------- */
    borrar() {
      this.trazos = [];
      this._repintarTinta();
    }
    deshacer() {
      this.trazos.pop();
      this._repintarTinta();
    }
    tieneTinta() {
      return this.trazos.some((t) => t.length > 0);
    }
    longitudTinta() {
      let L = 0;
      for (const t of this.trazos) for (let i = 1; i < t.length; i++) L += Math.hypot((t[i][0] - t[i - 1][0]) * this.w, (t[i][1] - t[i - 1][1]) * this.h);
      return L;
    }
    mostrarPista(ms) {
      if (!this.o.modelo || !this.o.modelo.texto) return;
      this.pistaVisible = true;
      this._pintarFondo();
      clearTimeout(this._tPista);
      if (ms) this._tPista = setTimeout(() => this.ocultarPista(), ms);
    }
    ocultarPista() {
      this.pistaVisible = false;
      this._pintarFondo();
    }

    /* ---------- valoración tolerante ---------- */
    evaluar(o) {
      o = o || {};
      if (!this.tieneTinta() || !this.w) return null;
      const k = Math.min(1, 260 / this.w);
      const W = Math.ceil(this.w * k);
      const H = Math.ceil(this.h * k);
      const lienzo = () => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const x = c.getContext('2d');
        x.scale(k, k);
        return x;
      };
      const d = this.disp;
      const esTrazo = !!this.o.trazo;
      const tolerancia = esTrazo ? this._anchoBanda() * 0.5 : d.tam * 0.07;
      const modelo = (extra) => {
        const x = lienzo();
        x.fillStyle = '#000';
        x.strokeStyle = '#000';
        x.lineCap = 'round';
        x.lineJoin = 'round';
        if (esTrazo) {
          x.lineWidth = (esTrazo ? this._anchoBanda() * 0.55 : 0) + extra;
          this._camino(x, this._puntosTrazo());
          x.stroke();
        } else {
          x.font = this._fuente(d.tam, this.o.modelo && this.o.modelo.fuente);
          d.lineas.forEach((l) => {
            if (!l.texto) return;
            x.fillText(l.texto, l.x, l.base);
            if (extra) {
              x.lineWidth = extra;
              x.strokeText(l.texto, l.x, l.base);
            }
          });
        }
        return x.getImageData(0, 0, W, H).data;
      };
      const M = modelo(0);
      const Md = modelo(tolerancia * 2);
      // transformar la tinta para comparar la forma cuando se copia en otro sitio
      let transformar = null;
      if (o.normalizar) {
        const caja = (datos) => {
          let x0 = W, y0 = H, x1 = -1, y1 = -1;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (datos[(y * W + x) * 4 + 3] > 100) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
          return x1 < 0 ? null : { x0: x0 / k, y0: y0 / k, x1: (x1 + 1) / k, y1: (y1 + 1) / k };
        };
        const cm = caja(M);
        let tx0 = Infinity, ty0 = Infinity, tx1 = -Infinity, ty1 = -Infinity;
        for (const t of this.trazos) for (const p of t) {
          const X = p[0] * this.w;
          const Y = p[1] * this.h;
          tx0 = Math.min(tx0, X); tx1 = Math.max(tx1, X); ty0 = Math.min(ty0, Y); ty1 = Math.max(ty1, Y);
        }
        if (cm) {
          const g = this.grosor / 2;
          tx0 -= g; tx1 += g; ty0 -= g; ty1 += g;
          let sx = (cm.x1 - cm.x0) / Math.max(1, tx1 - tx0);
          let sy = (cm.y1 - cm.y0) / Math.max(1, ty1 - ty0);
          // letras muy estrechas (I, l, 1): escala uniforme
          if ((tx1 - tx0) < (ty1 - ty0) * 0.25 || (cm.x1 - cm.x0) < (cm.y1 - cm.y0) * 0.25) sx = sy;
          const cx = (cm.x0 + cm.x1) / 2, cy = (cm.y0 + cm.y1) / 2, tcx = (tx0 + tx1) / 2, tcy = (ty0 + ty1) / 2;
          transformar = (p) => [cx + (p[0] * this.w - tcx) * sx, cy + (p[1] * this.h - tcy) * sy];
        }
      }
      const tinta = (ancho) => {
        const x = lienzo();
        this._dibujarTrazos(x, this.w, this.h, ancho, transformar);
        return x.getImageData(0, 0, W, H).data;
      };
      const I = tinta(this.grosor);
      const T = tinta(this.grosor + (esTrazo ? this._anchoBanda() * 0.4 : d.tam * 0.2));
      let nM = 0, cubre = 0, nI = 0, dentro = 0;
      for (let i = 3; i < M.length; i += 4) {
        if (M[i] > 100) {
          nM++;
          if (T[i] > 100) cubre++;
        }
        if (I[i] > 100) {
          nI++;
          if (Md[i] > 100) dentro++;
        }
      }
      const cobertura = nM ? cubre / nM : 0;
      const precision = nI ? dentro / nI : 0;
      // Exceso de tinta: rayar todo el cuadro no debe puntuar como un buen trazo.
      // Se compara la longitud del trazo con la longitud aproximada del modelo.
      const P = (p) => (transformar ? transformar(p) : [p[0] * this.w, p[1] * this.h]);
      let largoTinta = 0;
      for (const t of this.trazos) for (let i = 1; i < t.length; i++) {
        const a = P(t[i - 1]);
        const b = P(t[i]);
        largoTinta += Math.hypot(b[0] - a[0], b[1] - a[1]);
      }
      let largoModelo;
      if (esTrazo) {
        const pts = this._puntosTrazo();
        largoModelo = 0;
        for (let i = 1; i < pts.length; i++) largoModelo += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      } else largoModelo = nM / (k * k) / (d.tam * 0.12);
      const exceso = largoModelo ? largoTinta / largoModelo : 1;
      const penal = exceso > 2.2 ? 2.2 / exceso : 1;
      return { cobertura, precision, exceso, puntuacion: (0.55 * cobertura + 0.45 * precision) * penal };
    }

    /* Imagen del escrito para la galería (con la pauta y, si se pide, el modelo tenue) */
    imagen(conModelo) {
      const ancho = 520;
      const k = ancho / this.w;
      const c = document.createElement('canvas');
      c.width = ancho;
      c.height = Math.round(this.h * k);
      const x = c.getContext('2d');
      x.fillStyle = '#fffdf8';
      x.fillRect(0, 0, c.width, c.height);
      x.globalAlpha = conModelo ? 0.55 : 0.4;
      x.drawImage(this.fondo, 0, 0, c.width, c.height);
      x.globalAlpha = 1;
      x.drawImage(this.tinta, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    }
  }

  App.Lienzo = Lienzo;
})();
