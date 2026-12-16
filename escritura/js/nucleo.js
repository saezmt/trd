/* Núcleo de la aplicación: utilidades, almacenamiento local, voz, sonidos suaves y registro de sesiones.
   Todo funciona sin conexión. Los datos se guardan:
   - en disco, si la aplicación se abre con servidor.py (carpeta datos/), o
   - en el propio navegador (IndexedDB), si se abre como página o aplicación instalada. */
(function () {
  'use strict';
  const App = (window.App = window.App || {});

  /* ------------------------------------------------------------------ utilidades */
  const U = (App.util = {});
  U.$ = (sel, raiz) => (raiz || document).querySelector(sel);
  U.$$ = (sel, raiz) => Array.from((raiz || document).querySelectorAll(sel));

  /* Crea un elemento: el('button', {class:'btn', onclick: f, text: 'Hola'}, hijo1, hijo2) */
  U.el = function (tag, attrs, ...hijos) {
    const e = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k === 'dataset') Object.assign(e.dataset, v);
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const h of hijos.flat()) {
      if (h === null || h === undefined || h === false) continue;
      e.appendChild(typeof h === 'string' || typeof h === 'number' ? document.createTextNode(String(h)) : h);
    }
    return e;
  };
  U.barajar = function (arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  U.elegir = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.muestra = (arr, n) => U.barajar(arr).slice(0, n);
  U.limitar = (x, a, b) => Math.max(a, Math.min(b, x));
  U.esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  /* Añade hijos ignorando los vacíos (null, undefined, false) */
  U.anadir = (padre, ...hijos) => {
    hijos.flat().forEach((h) => h && padre.appendChild(typeof h === 'string' ? document.createTextNode(h) : h));
    return padre;
  };
  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  U.fechaISO = (d) => {
    d = d ? new Date(d) : new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  /* Lunes de la semana de una fecha (como fecha ISO) */
  U.lunesDe = (d) => {
    d = new Date(d);
    d.setHours(12, 0, 0, 0);
    const dia = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - dia);
    return U.fechaISO(d);
  };
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  U.fechaLarga = (d) => {
    d = d ? new Date(d) : new Date();
    return DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()];
  };
  U.fechaCorta = (d) => {
    d = new Date(d);
    return d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3);
  };
  U.minutos = (ms) => Math.round((ms || 0) / 60000);
  /* Quita tildes pero conserva la Ñ. Pasa a mayúsculas. */
  U.base = (s) =>
    String(s)
      .toUpperCase()
      .replace(/Ñ/g, '\u0001')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/\u0001/g, 'Ñ');
  U.esLetra = (c) => /[A-ZÑÁÉÍÓÚÜa-zñáéíóúü]/.test(c);
  U.escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ------------------------------------------------------------------ estado */
  const CLAVES = ['perfil', 'ajustes', 'progreso', 'intentos', 'sesiones', 'muestras'];
  App.AJUSTES_INICIALES = {
    configurado: false,
    dispositivo: null, // 'raton' | 'tactil' | 'lapiz'
    mano: 'derecha',
    grosor: 'normal', // 'fino' | 'normal' | 'grueso'
    suavizar: true,
    duracion: 10, // minutos recomendados por sesión
    voz: true,
    velocidadVoz: 0.85,
    sonidos: true,
    tamano: 'grande', // 'grande' | 'muy-grande'
    mayusculas: true, // palabras en MAYÚSCULAS
    teclado: 'abc', // 'abc' | 'qwerty'
    modulosOcultos: [],
  };
  App.datos = {
    perfil: { nombre: '', apellidos: '', familiares: [], vocabulario: [] },
    ajustes: Object.assign({}, App.AJUSTES_INICIALES),
    progreso: {},
    intentos: [],
    sesiones: [],
    muestras: [],
  };

  /* ------------------------------------------------------------------ almacenamiento */
  /* Servidor local (servidor.py) */
  const Servidor = {
    nombre: 'servidor',
    async cargar() {
      const r = await fetch('api/estado', { cache: 'no-store' });
      if (!r.ok) throw new Error('estado');
      return r.json();
    },
    async guardar(clave, valor) {
      const r = await fetch('api/clave/' + clave, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(valor),
        keepalive: JSON.stringify(valor).length < 60000,
      });
      if (!r.ok) throw new Error('guardar');
    },
    async guardarImagen(id, dataUrl) {
      const r = await fetch('api/imagen/' + id, { method: 'POST', body: dataUrl });
      if (!r.ok) throw new Error('imagen');
    },
    async urlImagen(id) {
      return 'api/imagen/' + id;
    },
    async borrarImagen(id) {
      await fetch('api/imagen/' + id, { method: 'DELETE' }).catch(() => {});
    },
    async borrarTodo() {
      await fetch('api/todo', { method: 'DELETE' });
    },
  };

  /* Navegador: IndexedDB (con localStorage como último recurso) */
  function abrirIDB() {
    return new Promise((ok, mal) => {
      if (!window.indexedDB) return mal(new Error('sin indexedDB'));
      const req = indexedDB.open('escritura-rehabilitacion', 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('img')) db.createObjectStore('img');
      };
      req.onsuccess = () => ok(req.result);
      req.onerror = () => mal(req.error);
    });
  }
  function idb(db, almacen, modo, fn) {
    return new Promise((ok, mal) => {
      const tx = db.transaction(almacen, modo);
      const st = tx.objectStore(almacen);
      const req = fn(st);
      tx.oncomplete = () => ok(req && req.result);
      tx.onerror = () => mal(tx.error);
      tx.onabort = () => mal(tx.error);
    });
  }
  const Navegador = {
    nombre: 'navegador',
    db: null,
    async iniciar() {
      this.db = await abrirIDB();
    },
    async cargar() {
      const out = {};
      for (const k of CLAVES) out[k] = await idb(this.db, 'kv', 'readonly', (st) => st.get(k));
      return out;
    },
    async guardar(clave, valor) {
      await idb(this.db, 'kv', 'readwrite', (st) => st.put(valor, clave));
    },
    async guardarImagen(id, dataUrl) {
      await idb(this.db, 'img', 'readwrite', (st) => st.put(dataUrl, id));
    },
    async urlImagen(id) {
      return (await idb(this.db, 'img', 'readonly', (st) => st.get(id))) || '';
    },
    async borrarImagen(id) {
      await idb(this.db, 'img', 'readwrite', (st) => st.delete(id));
    },
    async borrarTodo() {
      await idb(this.db, 'kv', 'readwrite', (st) => st.clear());
      await idb(this.db, 'img', 'readwrite', (st) => st.clear());
    },
  };
  const Memoria = {
    nombre: 'local',
    pref: 'escritura:',
    async cargar() {
      const out = {};
      for (const k of CLAVES) {
        try {
          const v = localStorage.getItem(this.pref + k);
          if (v) out[k] = JSON.parse(v);
        } catch (e) {}
      }
      return out;
    },
    async guardar(clave, valor) {
      try {
        localStorage.setItem(this.pref + clave, JSON.stringify(valor));
      } catch (e) {}
    },
    async guardarImagen(id, dataUrl) {
      try {
        localStorage.setItem(this.pref + 'img:' + id, dataUrl);
      } catch (e) {}
    },
    async urlImagen(id) {
      try {
        return localStorage.getItem(this.pref + 'img:' + id) || '';
      } catch (e) {
        return '';
      }
    },
    async borrarImagen(id) {
      try {
        localStorage.removeItem(this.pref + 'img:' + id);
      } catch (e) {}
    },
    async borrarTodo() {
      try {
        Object.keys(localStorage)
          .filter((k) => k.startsWith(this.pref))
          .forEach((k) => localStorage.removeItem(k));
      } catch (e) {}
    },
  };

  let almacen = Memoria;
  const pendientes = new Map();
  let temporizador = null;
  let bloqueado = false;

  App.almacen = {
    get tipo() {
      return almacen.nombre;
    },
    async iniciar() {
      // 1) servidor local
      if (location.protocol.startsWith('http')) {
        try {
          const c = new AbortController();
          const t = setTimeout(() => c.abort(), 1500);
          const r = await fetch('api/ping', { signal: c.signal, cache: 'no-store' });
          clearTimeout(t);
          if (r.ok && (await r.json()).ok) almacen = Servidor;
        } catch (e) {}
      }
      // 2) navegador
      if (almacen !== Servidor) {
        try {
          await Navegador.iniciar();
          almacen = Navegador;
        } catch (e) {
          almacen = Memoria;
        }
      }
      let cargado = {};
      try {
        cargado = (await almacen.cargar()) || {};
      } catch (e) {
        console.warn('No se pudieron cargar los datos', e);
      }
      for (const k of CLAVES) if (cargado[k] !== undefined && cargado[k] !== null) App.datos[k] = cargado[k];
      App.datos.ajustes = Object.assign({}, App.AJUSTES_INICIALES, App.datos.ajustes || {});
      App.datos.perfil = Object.assign({ nombre: '', apellidos: '', familiares: [], vocabulario: [] }, App.datos.perfil || {});
      if (navigator.storage && navigator.storage.persist && almacen === Navegador) navigator.storage.persist().catch(() => {});
    },
    /* Guarda una clave del estado (agrupa escrituras seguidas) */
    guardar(clave) {
      if (bloqueado) return;
      pendientes.set(clave, true);
      clearTimeout(temporizador);
      temporizador = setTimeout(() => App.almacen.volcar(), 500);
    },
    async volcar() {
      clearTimeout(temporizador);
      const claves = Array.from(pendientes.keys());
      pendientes.clear();
      for (const k of claves) {
        try {
          await almacen.guardar(k, App.datos[k]);
        } catch (e) {
          console.warn('No se pudo guardar', k, e);
          pendientes.set(k, true);
        }
      }
    },
    guardarImagen: (id, url) => almacen.guardarImagen(id, url),
    urlImagen: (id) => almacen.urlImagen(id),
    borrarImagen: (id) => almacen.borrarImagen(id),
    async borrarTodo() {
      bloqueado = true;
      clearTimeout(temporizador);
      pendientes.clear();
      await almacen.borrarTodo();
    },
  };
  const volcarAlSalir = () => {
    if (pendientes.size) App.almacen.volcar();
  };
  window.addEventListener('pagehide', volcarAlSalir);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') volcarAlSalir();
  });

  /* Reduce una imagen (archivo o canvas) a un tamaño razonable */
  App.reducirImagen = function (fuente, max, tipo, calidad) {
    max = max || 640;
    return new Promise((ok, mal) => {
      const dibujar = (img, w, h) => {
        const k = Math.min(1, max / Math.max(w, h));
        const c = document.createElement('canvas');
        c.width = Math.round(w * k);
        c.height = Math.round(h * k);
        const x = c.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL(tipo || 'image/jpeg', calidad || 0.82));
      };
      if (fuente instanceof HTMLCanvasElement) return dibujar(fuente, fuente.width, fuente.height);
      const lector = new FileReader();
      lector.onload = () => {
        const img = new Image();
        img.onload = () => dibujar(img, img.naturalWidth, img.naturalHeight);
        img.onerror = mal;
        img.src = lector.result;
      };
      lector.onerror = mal;
      lector.readAsDataURL(fuente);
    });
  };

  /* ------------------------------------------------------------------ voz */
  const NOMBRES_LETRA = {
    A: 'a', B: 'be', C: 'ce', D: 'de', E: 'e', F: 'efe', G: 'ge', H: 'hache', I: 'i', J: 'jota', K: 'ka', L: 'ele', M: 'eme',
    N: 'ene', Ñ: 'eñe', O: 'o', P: 'pe', Q: 'cu', R: 'erre', S: 'ese', T: 'te', U: 'u', V: 'uve', W: 'uve doble', X: 'equis',
    Y: 'i griega', Z: 'zeta',
  };
  App.nombreLetra = (l) => {
    const b = U.base(l);
    if (/^[0-9]$/.test(l)) return ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'][+l];
    return NOMBRES_LETRA[b] || l;
  };
  let vozElegida = null;
  function buscarVoz() {
    if (!('speechSynthesis' in window)) return null;
    const voces = speechSynthesis.getVoices().filter((v) => /^es/i.test(v.lang));
    if (!voces.length) return null;
    const puntua = (v) =>
      (/es[-_]ES/i.test(v.lang) ? 4 : 0) + (v.localService ? 2 : 0) + (/(m[oó]nica|paulina|helena|elvira|laura|lucia|google espa)/i.test(v.name) ? 1 : 0);
    return voces.sort((a, b) => puntua(b) - puntua(a))[0];
  }
  if ('speechSynthesis' in window) {
    vozElegida = buscarVoz();
    speechSynthesis.onvoiceschanged = () => (vozElegida = buscarVoz());
  }
  App.voz = {
    disponible: () => 'speechSynthesis' in window,
    decir(texto, opciones) {
      if (!App.datos.ajustes.voz || !('speechSynthesis' in window) || !texto) return Promise.resolve();
      return new Promise((ok) => {
        try {
          speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(texto);
          u.lang = (vozElegida && vozElegida.lang) || 'es-ES';
          if (vozElegida) u.voice = vozElegida;
          u.rate = (opciones && opciones.velocidad) || App.datos.ajustes.velocidadVoz || 0.85;
          u.pitch = 1;
          u.volume = 1;
          let hecho = false;
          const fin = () => {
            if (!hecho) {
              hecho = true;
              ok();
            }
          };
          u.onend = fin;
          u.onerror = fin;
          setTimeout(fin, 400 + texto.length * 130);
          speechSynthesis.speak(u);
        } catch (e) {
          ok();
        }
      });
    },
    callar() {
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    },
    letra(l) {
      return App.voz.decir(/^[0-9]$/.test(l) ? 'el número ' + App.nombreLetra(l) : 'la ' + App.nombreLetra(l));
    },
  };

  /* ------------------------------------------------------------------ sonidos suaves */
  let audio = null;
  App.sonido = {
    exito() {
      if (!App.datos.ajustes.sonidos) return;
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === 'suspended') audio.resume();
        const t = audio.currentTime;
        [523.25, 659.25, 783.99].forEach((f, i) => {
          const o = audio.createOscillator();
          const g = audio.createGain();
          o.type = 'sine';
          o.frequency.value = f;
          g.gain.setValueAtTime(0, t + i * 0.11);
          g.gain.linearRampToValueAtTime(0.07, t + i * 0.11 + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.11 + 0.9);
          o.connect(g).connect(audio.destination);
          o.start(t + i * 0.11);
          o.stop(t + i * 0.11 + 1);
        });
      } catch (e) {}
    },
    toque() {
      if (!App.datos.ajustes.sonidos) return;
      try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        const t = audio.currentTime;
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = 'sine';
        o.frequency.value = 440;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.03, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.25);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + 0.3);
      } catch (e) {}
    },
  };

  /* ------------------------------------------------------------------ sesiones de práctica */
  /* Una sesión acumula el tiempo activo (pantalla visible, en un ejercicio y con actividad
     en los últimos 90 s). Si pasan más de 30 min sin practicar, empieza una sesión nueva. */
  const S = (App.sesion = {
    enEjercicio: false,
    ultimaActividad: Date.now(),
    actual: null,
    avisada: 0,
  });
  S.actividad = () => (S.ultimaActividad = Date.now());
  S.obtener = function () {
    const ses = App.datos.sesiones;
    const ultima = ses[ses.length - 1];
    if (S.actual && Date.now() - S.actual.fin < 30 * 60000) return S.actual;
    if (ultima && Date.now() - ultima.fin < 30 * 60000) {
      S.actual = ultima;
      return ultima;
    }
    S.actual = { id: U.uid(), fecha: U.fechaISO(), inicio: Date.now(), fin: Date.now(), ms: 0, ejercicios: 0, aciertos: 0, conNota: 0, modulos: {} };
    S.avisada = 0;
    ses.push(S.actual);
    return S.actual;
  };
  S.minutosHoy = function () {
    const hoy = U.fechaISO();
    return U.minutos(App.datos.sesiones.filter((s) => s.fecha === hoy).reduce((a, s) => a + s.ms, 0));
  };
  document.addEventListener('pointerdown', S.actividad, true);
  document.addEventListener('keydown', S.actividad, true);
  setInterval(() => {
    if (!S.enEjercicio || document.visibilityState !== 'visible') return;
    if (Date.now() - S.ultimaActividad > 90000) return;
    const s = S.obtener();
    s.ms += 5000;
    s.fin = Date.now();
    App.almacen.guardar('sesiones');
    const limite = (App.datos.ajustes.duracion || 10) * 60000;
    if (s.ms >= limite * (S.avisada + 1) && App.ui && App.ui.sugerirDescanso) {
      S.avisada++;
      App.ui.sugerirDescanso(U.minutos(s.ms));
    }
  }, 5000);

  /* Registro de cada ejercicio realizado.
     correcto: true/false (acierto a la primera) o null si no se puntúa (escritura libre). */
  App.registrar = function (r) {
    const s = S.obtener();
    const intento = Object.assign({ t: Date.now(), s: s.id }, r);
    App.datos.intentos.push(intento);
    s.ejercicios++;
    s.fin = Date.now();
    s.modulos[r.modulo] = (s.modulos[r.modulo] || 0) + 1;
    if (r.correcto === true || r.correcto === false) {
      s.conNota++;
      if (r.correcto) s.aciertos++;
    }
    App.almacen.guardar('intentos');
    App.almacen.guardar('sesiones');
    return intento;
  };
})();
