# Escribir de nuevo

Aplicación web para **practicar el reconocimiento de letras y la escritura después de un ictus**,
pensada para una persona mayor que conserva el habla y la comprensión pero tiene dificultades
para escribir y para coordinar la mano.

> **Importante.** Es una herramienta **complementaria** a la rehabilitación profesional.
> No hace diagnósticos, no mide la recuperación neurológica y no sustituye las indicaciones
> del neurólogo, del terapeuta ocupacional ni del logopeda. Siga siempre sus recomendaciones
> sobre la duración y la intensidad de la práctica.

---

## Cómo abrirla

**Opción 1 — En el ordenador, con los datos guardados en disco (recomendada)**

1. Instale [Python 3](https://www.python.org/downloads/) si no lo tiene (no hace falta nada más).
2. Haga doble clic en:
   - Windows: `iniciar-windows.bat`
   - Mac: `iniciar-mac.command`
   - Linux: `iniciar-linux.sh`
3. Se abre el navegador con la aplicación. Los datos quedan en la carpeta `datos/`,
   con una copia de seguridad automática cada día (se guardan las de los últimos 30 días).

Para usarla **desde una tablet** con los datos guardados en el ordenador (misma wifi):

```bash
python3 servidor.py --red
```

y abra en la tablet la dirección que aparece en pantalla. Úselo solo en la wifi de casa:
en ese modo cualquier dispositivo de esa red puede abrir la aplicación y sus datos.

**Opción 2 — Directamente en la tablet, como aplicación**

Abra la página publicada (o `index.html`) en el navegador de la tablet y elija
«Añadir a pantalla de inicio». Tras la primera visita funciona **sin internet**.
En este modo los datos se guardan en el propio navegador: haga copias desde
*Familia y terapeuta → Datos → Descargar copia*.

## Qué incluye

| | Módulo | Qué se practica |
|---|---|---|
| A | **Reconocer letras** | Ver una letra grande y elegirla entre tres; escucharla; ¿con qué letra empieza el dibujo?; MAYÚSCULA ↔ minúscula; letras parecidas; distintas tipografías (escolar, clara, de libro, de máquina y manuscrita española). |
| B | **Formar palabras** | Ver un dibujo o foto y formar su nombre con un teclado grande. |
| C | **Ordenar letras** | Tocar en orden sílabas, letras o las palabras de una frase. |
| D | **Trazar y escribir** | Trazos de preescritura (líneas, olas, círculos…), repasar el contorno, repasar letras punteadas, copiar con modelo, escribir sin modelo, números y palabras cortas, en un lienzo con pauta de cuaderno. |
| E | **Mis palabras** | Palabras de la vida diaria (su nombre, familia, comidas, lugares, días, frases) en 6 pasos: reconocer → seleccionar letras → ordenar → repasar → copiar → escribir sin modelo. El progreso de cada palabra se guarda. |
| F | **Escribir libre** | Su nombre, una palabra que le guste, completar una frase o un mensaje corto; a mano o con teclado. Sin puntuación ni tiempo. |

Además:

- **«Empezar la práctica de hoy»**: un solo botón que encadena unos minutos de cada módulo
  (según la duración elegida) y termina escribiendo su nombre, para ver la evolución de la firma.
- **Botón «Parar»** siempre visible durante los ejercicios, con opción de descansar o terminar.
- **Sugerencia de descanso** al llegar a la duración recomendada (5, 10, 15 o 20 minutos).
- **Configuración inicial** para elegir ratón, dedo o lápiz digital antes de escribir,
  la mano con la que escribe, el grosor del trazo y el suavizado del temblor.
- **Panel «Familia y terapeuta»** (se abre manteniendo pulsado el botón al pie del inicio,
  para evitar entradas accidentales): evolución, escritos guardados, niveles,
  personalización, ajustes y datos.

## Criterios de diseño (equipo multidisciplinar)

**Terapia ocupacional y neuropsicología**

- *Aprendizaje sin errores*: en B y C solo se colocan las piezas correctas. Si se pulsa otra,
  la tecla tiembla suavemente; al segundo intento se ilumina la correcta. En A, la opción
  equivocada desaparece y quedan menos alternativas.
- Progresión de lo visual a lo motor: reconocer → seleccionar → ordenar → repasar → copiar → recordar.
- Preescritura antes de las letras (trazos amplios), MAYÚSCULAS antes que minúsculas,
  vocales y letras frecuentes primero, letras parecidas (b/d, p/q, m/n, E/F…) al final.
- Vocabulario con sentido personal y emocional (nombre, familia, fotos) para la motivación.
- Con el lápiz digital se ignora el apoyo de la palma; con el dedo, solo cuenta un dedo a la vez.
  El modelo se coloca en el lado contrario a la mano que escribe para que no lo tape.
- Valoración tolerante del trazo: se mide cuánto del modelo se recorre (cobertura) y cuánto del
  trazo cae cerca (precisión), con un margen amplio y una corrección por exceso de tinta
  (rayar todo no puntúa como un buen trazo). La persona solo ve mensajes positivos.

**Adaptación de la dificultad** (`js/adaptacion.js`)

- Se sube de nivel con **5 aciertos a la primera de los últimos 6** en el mismo nivel; nunca por un único acierto.
- Tras **2 fallos seguidos** se dan apoyos: 2 alternativas en vez de 3, modelo visible, pistas.
- Tras **3 fallos seguidos** se ofrece una pausa o un ejercicio más fácil.
- Se baja de nivel si hay **2 o menos aciertos de los últimos 6**.
- El familiar o terapeuta puede **fijar el nivel** y desactivar el ajuste automático en *Niveles*.

**Experiencia para personas mayores**

- Letra Atkinson Hyperlegible (diseñada para baja visión) y Andika (diseñada para aprender a leer),
  incluidas en la aplicación: no dependen de internet.
- Textos de 21 px en tablet y ordenador (25 px con la opción «muy grande»), botones de 60 px o más, contraste alto,
  pocas opciones por pantalla, instrucciones cortas y leídas en voz alta (botón «Repetir»).
- Sin cronómetros, sin puntuaciones negativas, sin sonidos estridentes y con respeto
  a la preferencia de «reducir movimiento» del sistema.

## Seguimiento

En *Familia y terapeuta → Evolución*:

- tiempo de práctica por día (4 semanas) y sesiones con fecha, hora, minutos y ejercicios;
- evolución semanal del porcentaje de aciertos a la primera (letras, formar, ordenar) y de la puntuación de trazado;
- comparación de esta semana con la anterior;
- letras reconocidas, palabras construidas, capacidad de trazado (cobertura / precisión) y nivel actual;
- botón para imprimir el informe. En *Escritos* se ven todos los trazos guardados para comparar en el tiempo.
- En *Datos*: copia de seguridad completa (JSON), recuperación de copias, resultados en CSV (Excel) y borrado total.

Las cifras describen la práctica con la aplicación y **no son una medida clínica**.

## Privacidad

No hay publicidad, ni cuentas, ni envío de datos a internet. Solo se guardan el nombre, las
palabras y fotos que la familia añada y los resultados de la práctica, en el propio dispositivo.
La carpeta `datos/` está excluida del repositorio (`.gitignore`).

## Arquitectura técnica

Se eligió **HTML5 + JavaScript sin dependencias** con un **servidor local en Python (solo biblioteca estándar)**
como alternativa equivalente a Streamlit: Streamlit recarga toda la página en cada interacción y
necesita componentes extra para dibujar, lo que hace el trazado poco fluido; así, en cambio, el lienzo
responde al instante al dedo o al lápiz, la aplicación funciona sin conexión y no hay que instalar nada
salvo Python (u opcionalmente nada, en modo navegador).

```
escritura/
├── index.html              pantalla única
├── servidor.py             servidor local + guardado en datos/ (Python 3.8+, sin dependencias)
├── sw.js, manifest…        funcionamiento sin conexión e instalación como aplicación
├── css/app.css             estilo "cuaderno de caligrafía"
├── fuentes/                tipografías libres (licencia SIL OFL)
├── js/
│   ├── nucleo.js           utilidades, almacenamiento (servidor / IndexedDB), voz, sonidos, sesiones
│   ├── contenido.js        letras, letras parecidas, vocabulario, sílabas, trazos
│   ├── adaptacion.js       niveles y reglas de progresión
│   ├── ui.js               pantallas, mensajes, componentes (elegir, teclado, ordenar) y motor de ejercicios
│   ├── lienzo.js           lienzo de escritura (Canvas) y valoración del trazo
│   ├── escribir.js         pantalla de escritura compartida por D, E y F
│   ├── modulos/            un archivo por módulo (A-F)
│   ├── panel.js, ajustes.js  panel de familia y terapeuta
│   └── app.js              inicio, configuración inicial, práctica guiada y resumen
└── pruebas/recorrido.js    prueba automática de todo el recorrido
```

### Añadir un ejercicio nuevo

Cree `js/modulos/g-mi-ejercicio.js`, cárguelo en `index.html` y regístrelo:

```js
App.registrarModulo({
  id: 'G', titulo: 'Mi ejercicio', icono: '🧩', adaptativo: true,
  async item(ctx) {
    App.ui.instruccion(ctx.area, '¿Qué letra es?');
    const r = await App.comp.elegir(ctx.area, [{ texto: 'A', valor: 'A' }, { texto: 'O', valor: 'O' }], 'A');
    App.registrar({ modulo: 'G', nivel: ctx.nivel, item: 'A', correcto: r.errores === 0, errores: r.errores });
    await App.ui.exito();
    return { exito: r.errores === 0 };
  },
});
```

Añada sus niveles en `App.NIVELES` (`js/adaptacion.js`) y una tarjeta en `MODULOS_INICIO` (`js/app.js`).

## Pruebas

```bash
node pruebas/recorrido.js
```

Recorre en Chromium (Playwright) la configuración inicial, los seis módulos, la práctica guiada,
el panel y la persistencia de datos, en ordenador, tablet vertical y móvil, y comprueba que no hay errores.
