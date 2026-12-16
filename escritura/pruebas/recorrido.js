/* Prueba de recorrido completo en Chromium (Playwright).
   Arranca servidor.py con una carpeta de datos temporal, hace la configuración inicial,
   practica en los seis módulos, abre el panel de familia y comprueba que los datos se guardan.
   Uso:  node pruebas/recorrido.js [carpeta-capturas] */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const APP = path.resolve(__dirname, '..');
const CAPTURAS = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'capturas-'));
const DATOS = fs.mkdtempSync(path.join(os.tmpdir(), 'datos-'));
const PUERTO = 8799;
const URL = `http://127.0.0.1:${PUERTO}/`;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
let fallos = 0;
const comprobar = (cond, msg) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + msg);
  if (!cond) fallos++;
};

(async () => {
  const srv = spawn('python3', [path.join(APP, 'servidor.py'), '--puerto', PUERTO, '--datos', DATOS, '--sin-navegador'], { stdio: 'inherit' });
  await esperar(900);
  const navegador = await chromium.launch();
  const pagina = await navegador.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
  const errores = [];
  pagina.on('pageerror', (e) => errores.push(String(e)));
  pagina.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  const foto = async (n) => pagina.screenshot({ path: path.join(CAPTURAS, n + '.png') });
  const boton = (texto) => pagina.getByRole('button', { name: texto }).first();
  const sinExito = () => pagina.waitForSelector('.capa-exito', { state: 'detached', timeout: 8000 }).catch(() => {});
  const cerrarDialogos = async () => {
    for (let i = 0; i < 3; i++) {
      const d = await pagina.$('.capa-dialogo .dialogo-botones .btn');
      if (!d) return;
      await d.click();
      await esperar(200);
    }
  };
  async function dibujar(puntos) {
    const caja = await pagina.locator('.lienzo-tinta').first().boundingBox();
    await pagina.mouse.move(caja.x + puntos[0][0] * caja.width, caja.y + puntos[0][1] * caja.height);
    await pagina.mouse.down();
    for (const [x, y] of puntos.slice(1)) await pagina.mouse.move(caja.x + x * caja.width, caja.y + y * caja.height, { steps: 6 });
    await pagina.mouse.up();
  }
  /* Pulsa opciones hasta acertar (los fallos hacen desaparecer la opción) */
  async function resolverElegir() {
    for (let i = 0; i < 4; i++) {
      const ops = await pagina.$$('.opcion:not([disabled])');
      if (!ops.length) break;
      await ops[0].click();
      await esperar(250);
      if (await pagina.$('.capa-exito, .opcion.acierto')) break;
    }
    await sinExito();
  }
  async function resolverConstruir() {
    const modelo = await pagina.$eval('.modelo', (e) => e.textContent).catch(() => null);
    const objetivo = modelo || (await pagina.evaluate(() => null));
    for (let n = 0; n < 40; n++) {
      if (await pagina.$('.huecos.completa')) break;
      const activo = await pagina.$('.hueco.activo');
      if (!activo) break;
      const idx = await pagina.$$eval('.hueco', (hs) => hs.findIndex((h) => h.classList.contains('activo')));
      let letra = objetivo ? objetivo[idx + (objetivo.slice(0, idx + 1).split(' ').length - 1)] : null;
      if (letra) letra = letra.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace('Ñ', 'Ñ');
      const t = letra ? await pagina.$(`.tecla[data-l="${letra}"]`) : null;
      if (t) await t.click();
      else {
        await boton('💡 Pista').click();
        await pagina.click('.tecla.resaltada');
      }
      await esperar(80);
    }
    await esperar(400);
    await sinExito();
  }
  async function resolverOrdenar() {
    for (let n = 0; n < 40; n++) {
      if (await pagina.$('.huecos.completa')) break;
      const antes = (await pagina.$$('.hueco.lleno')).length;
      const fichas = await pagina.$$('.ficha:not(.usada)');
      for (const f of fichas) {
        await f.click();
        await esperar(60);
        if ((await pagina.$$('.hueco.lleno')).length > antes) break;
      }
    }
    await esperar(400);
    await sinExito();
  }

  try {
    console.log('Configuración inicial');
    await pagina.goto(URL);
    await pagina.waitForSelector('.asistente-caja');
    await foto('01-bienvenida');
    await boton('Empezar').click();
    await pagina.fill('#f-nombre', 'Antonio');
    await pagina.fill('#f-apellidos', 'García López');
    await boton('Siguiente').click();
    await pagina.click('.tarjeta-dispositivo >> nth=2'); // ratón
    await esperar(300);
    await dibujar([[0.2, 0.5], [0.4, 0.3], [0.6, 0.7], [0.8, 0.5]]);
    await foto('02-dispositivo');
    await boton('Siguiente').click();
    await boton('Siguiente').click();
    await boton('10 min').click();
    await boton('Siguiente').click();
    await boton('Ir al inicio').click();
    await pagina.waitForSelector('.tarjeta-hoy');
    await esperar(900);
    comprobar((await pagina.textContent('.saludo h1')).includes('Antonio'), 'saludo con el nombre');
    await foto('03-inicio');

    console.log('Módulo A');
    await pagina.click('.tarjeta-modulo.c1');
    for (let i = 0; i < 4; i++) {
      await pagina.waitForSelector('.opcion');
      if (i === 0) await foto('04-modulo-a');
      await resolverElegir();
      await cerrarDialogos();
    }
    comprobar((await pagina.$$('.opcion')).length >= 2, 'A muestra alternativas');
    await boton('Parar').click();
    await foto('05-parar');
    await boton('Volver al inicio').click();

    console.log('Módulo B');
    await pagina.click('.tarjeta-modulo.c2');
    await pagina.waitForSelector('.tecla');
    await foto('06-modulo-b');
    // un fallo a propósito para ver la ayuda
    const sobrante = await pagina.$$eval('.tecla', (ts) => {
      const m = document.querySelector('.modelo').textContent.normalize('NFD').replace(/[̀-ͯ]/g, '');
      const t = ts.find((x) => !m.includes(x.dataset.l));
      return t ? t.dataset.l : null;
    });
    if (sobrante) {
      await pagina.click(`.tecla[data-l="${sobrante}"]`);
      await pagina.click(`.tecla[data-l="${sobrante}"]`);
      await esperar(200);
      comprobar(!!(await pagina.$('.tecla.resaltada')), 'B ilumina la letra correcta tras dos intentos');
      await foto('07-modulo-b-ayuda');
    }
    await resolverConstruir();
    await cerrarDialogos();
    await pagina.waitForSelector('.tecla');
    await resolverConstruir();
    await boton('Parar').click();
    await boton('Volver al inicio').click();

    console.log('Módulo C');
    await pagina.click('.tarjeta-modulo.c3');
    await pagina.waitForSelector('.ficha');
    await foto('08-modulo-c');
    await resolverOrdenar();
    await cerrarDialogos();
    await pagina.waitForSelector('.ficha');
    await resolverOrdenar();
    await boton('Parar').click();
    await boton('Volver al inicio').click();

    console.log('Módulo D');
    await pagina.click('.tarjeta-modulo.c4');
    await pagina.waitForSelector('.tarjeta-recomendada');
    await foto('09-modulo-d-menu');
    await pagina.click('.tarjeta-recomendada');
    await pagina.waitForSelector('.lienzo-tinta');
    await esperar(400);
    await foto('10-trazo');
    await dibujar([[0.12, 0.5], [0.3, 0.5], [0.5, 0.5], [0.7, 0.5], [0.88, 0.5]]);
    await boton('✓ Terminado').click();
    await esperar(300);
    await foto('11-trazo-hecho');
    comprobar(!!(await pagina.$('.resultado-escritura')), 'D muestra un mensaje positivo al terminar');
    await boton('Siguiente →').click();
    await boton('Parar').click();
    await boton('Volver al inicio').click();
    for (const act of ['contorno', 'punteado', 'copiar', 'libre', 'numeros', 'palabras']) {
      await pagina.evaluate((a) => App.abrirModulo('D', { actividad: a }), act);
      await pagina.waitForSelector('.lienzo-tinta');
      await esperar(500);
      await dibujar([[0.3, 0.8], [0.45, 0.2], [0.55, 0.2], [0.7, 0.8]]);
      await foto('12-d-' + act);
      await boton('✓ Terminado').click();
      await esperar(250);
      await foto('13-d-' + act + '-hecho');
      await boton('Siguiente →').click();
      await cerrarDialogos();
      await boton('Parar').click();
      await boton('Volver al inicio').click();
    }

    console.log('Módulo E');
    await pagina.click('.tarjeta-modulo.c5');
    await pagina.waitForSelector('.tarjeta-categoria');
    await foto('14-modulo-e');
    await pagina.getByRole('button', { name: /Cosas de casa/ }).click();
    await pagina.waitForSelector('.tarjeta-palabra');
    await foto('15-modulo-e-palabras');
    await pagina.getByRole('button', { name: /^.*CASA/ }).first().click();
    await pagina.waitForSelector('.pasos');
    await foto('16-e-paso1');
    await pagina.getByRole('button', { name: 'CASA', exact: true }).click();
    await sinExito();
    await pagina.waitForSelector('.tecla');
    await foto('17-e-paso2');
    await resolverConstruir();
    await pagina.waitForSelector('.ficha');
    await foto('18-e-paso3');
    await resolverOrdenar();
    for (const n of [4, 5, 6]) {
      await pagina.waitForSelector('.lienzo-tinta');
      await esperar(500);
      await dibujar([[0.2, 0.7], [0.3, 0.3], [0.4, 0.7], [0.6, 0.3], [0.8, 0.7]]);
      await foto('19-e-paso' + n);
      await boton('✓ Terminado').click();
      await esperar(250);
      await boton('Siguiente →').click();
    }
    await pagina.waitForSelector('.capa-dialogo');
    await foto('20-e-completa');
    await cerrarDialogos();
    await boton('Parar').click();
    await boton('Volver al inicio').click();

    console.log('Módulo F');
    await pagina.click('.tarjeta-modulo.c6');
    await pagina.getByRole('button', { name: /Completar una frase/ }).click();
    await pagina.getByRole('button', { name: /Con el teclado/ }).click();
    await pagina.waitForSelector('.caja-texto');
    for (const l of ['S', 'O', 'L']) await pagina.click(`.tecla[data-l="${l}"]`);
    await foto('21-f-teclado');
    await boton('✓ Terminado').click();
    await sinExito();
    await pagina.getByRole('button', { name: /Escribir mi nombre/ }).click();
    await pagina.getByRole('button', { name: /A mano/ }).click();
    await pagina.waitForSelector('.lienzo-tinta');
    await esperar(400);
    await dibujar([[0.1, 0.7], [0.2, 0.3], [0.3, 0.7], [0.5, 0.4], [0.7, 0.6]]);
    await boton('✓ Terminado').click();
    await esperar(250);
    await foto('22-f-nombre');
    await boton('Siguiente →').click();
    await boton('Parar').click();
    await boton('Terminar por hoy').click();
    await pagina.waitForSelector('.resumen-caja');
    await foto('23-resumen');
    await boton('Volver al inicio').click();

    console.log('Práctica guiada');
    await pagina.click('.tarjeta-hoy');
    await pagina.waitForSelector('.transicion');
    await foto('24-guiada');
    await boton('Seguir →').click();
    await pagina.waitForSelector('.tira-guiada');
    await resolverElegir();
    comprobar(!!(await pagina.$('.tira-guiada')), 'la práctica guiada muestra el progreso');
    await boton('Parar').click();
    await boton('Volver al inicio').click();

    console.log('Panel de familia y terapeuta');
    const mantener = await pagina.$('.btn-mantener');
    const bb = await mantener.boundingBox();
    await pagina.mouse.move(bb.x + 20, bb.y + 20);
    await pagina.mouse.down();
    await esperar(1400);
    await pagina.mouse.up();
    await pagina.waitForSelector('.pestanas');
    await esperar(300);
    await pagina.screenshot({ path: path.join(CAPTURAS, '25-panel-evolucion.png'), fullPage: true });
    comprobar((await pagina.$$('.viz')).length === 2, 'el panel muestra dos gráficos');
    for (const [t, n] of [['Escritos', '26-panel-escritos'], ['Niveles', '27-panel-niveles'], ['Personalizar', '28-panel-personalizar'], ['Ajustes', '29-panel-ajustes'], ['Datos', '30-panel-datos']]) {
      await pagina.getByRole('tab', { name: t }).click();
      await esperar(400);
      await pagina.screenshot({ path: path.join(CAPTURAS, n + '.png'), fullPage: true });
    }
    // añadir un familiar con foto
    await pagina.getByRole('tab', { name: 'Personalizar' }).click();
    await pagina.fill('input[placeholder="Por ejemplo: Carmen"]', 'Carmen');
    await pagina.fill('input[placeholder="Por ejemplo: hija"]', 'hija');
    const inputs = await pagina.$$('input[type=file]');
    await inputs[1].setInputFiles(path.join(APP, 'icono-512.png'));
    await esperar(500);
    await boton('+ Añadir persona').click();
    await esperar(400);
    comprobar((await pagina.textContent('.lista-personal')).includes('Carmen'), 'se añade un familiar');
    await pagina.getByRole('tab', { name: 'Niveles' }).click();
    await pagina.selectOption('select.campo >> nth=0', '3');
    await esperar(300);
    comprobar(await pagina.evaluate(() => App.nivel.de('A') === 3), 'el nivel se puede fijar a mano');
    await pagina.evaluate(() => App.almacen.volcar());
    await esperar(600);

    console.log('Datos en disco');
    for (const k of ['perfil', 'ajustes', 'progreso', 'intentos', 'sesiones', 'muestras']) comprobar(fs.existsSync(path.join(DATOS, k + '.json')), k + '.json guardado');
    const perfil = JSON.parse(fs.readFileSync(path.join(DATOS, 'perfil.json'), 'utf8'));
    comprobar(perfil.familiares.length === 1 && perfil.familiares[0].foto, 'familiar con foto en disco');
    const intentos = JSON.parse(fs.readFileSync(path.join(DATOS, 'intentos.json'), 'utf8'));
    const modulos = new Set(intentos.map((i) => i.modulo));
    comprobar(['A', 'B', 'C', 'D', 'E', 'F'].every((m) => modulos.has(m)), 'hay resultados de los seis módulos (' + intentos.length + ' ejercicios)');
    const imgs = fs.readdirSync(path.join(DATOS, 'imagenes'));
    comprobar(imgs.length > 5, imgs.length + ' imágenes (escritos y fotos) guardadas');

    console.log('Recarga: los datos persisten');
    await pagina.reload();
    await pagina.waitForSelector('.tarjeta-hoy');
    comprobar((await pagina.textContent('.saludo h1')).includes('Antonio'), 'tras recargar, sigue configurada');

    console.log('Tablet vertical y móvil (táctil)');
    for (const [nombre, disp] of [['tablet', { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }], ['movil', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
      const ctx = await navegador.newContext(disp);
      const p2 = await ctx.newPage();
      p2.on('pageerror', (e) => errores.push(String(e)));
      await p2.goto(URL);
      await p2.waitForSelector('.tarjeta-hoy');
      await p2.screenshot({ path: path.join(CAPTURAS, `31-${nombre}-inicio.png`) });
      await p2.tap('.tarjeta-modulo.c1');
      await p2.waitForSelector('.opcion');
      await p2.screenshot({ path: path.join(CAPTURAS, `32-${nombre}-a.png`) });
      await p2.evaluate(() => App.abrirModulo('B'));
      await p2.waitForSelector('.tecla');
      await p2.screenshot({ path: path.join(CAPTURAS, `33-${nombre}-b.png`) });
      await p2.evaluate(() => App.abrirModulo('D', { actividad: 'copiar' }));
      await p2.waitForSelector('.lienzo-tinta');
      await esperar(400);
      await p2.screenshot({ path: path.join(CAPTURAS, `34-${nombre}-d.png`) });
      await ctx.close();
    }
  } catch (e) {
    fallos++;
    console.error('ERROR', e);
    await foto('zz-error').catch(() => {});
  }
  comprobar(errores.length === 0, 'sin errores de JavaScript' + (errores.length ? ': ' + errores.slice(0, 5).join(' | ') : ''));
  await navegador.close();
  srv.kill();
  console.log(fallos ? `\n${fallos} comprobaciones fallidas` : '\nTodo correcto');
  console.log('Capturas en ' + CAPTURAS);
  process.exit(fallos ? 1 : 0);
})();
