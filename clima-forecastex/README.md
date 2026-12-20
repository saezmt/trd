# Clima ForecastEx: valor justo de los contratos de temperatura máxima

Modelo para estimar la probabilidad de los contratos de temperatura máxima diaria de
ForecastEx (el mercado de predicción de Interactive Brokers, ForecastTrader) y compararla con
el precio del mercado.

## Cómo se liquida el contrato (y por qué importa)

Según la ficha presentada a la CFTC (noviembre de 2026):

- **Fuente:** el análisis horario RTMA de NOAA, a 2,5 km, en un punto de malla fijo por
  ciudad. No es la estación del aeropuerto ni el máximo oficial del NWS.
- **Máxima del día:** el mayor de los 24 valores **en punto** (00:00 a 23:00, hora local),
  redondeado una sola vez, medio lejos de cero.
- **Dos reglas posibles.** «Daily Temp»: Sí si la máxima es **mayor** que el umbral.
  «Daily Temperature Extreme»: Sí si es **mayor o igual**. Revisa cuál aplica en la ficha
  del contrato.
- **Datos públicos:** cada valor horario se publica unos 45 minutos después en
  `forecastex-public-data` (S3). Durante el día se puede ver cuánto lleva la máxima.
- **Horarios:** se negocia hasta las 22:59 locales del mismo día y se resuelve a las 00:45
  del día siguiente.

Consecuencia: el máximo de valores en punto suele quedar **por debajo** de la máxima
"oficial" que dan los pronósticos y las apps del tiempo, porque el pico real casi nunca cae
justo en la hora en punto. En el backtest, el pronóstico del NBM del día anterior queda en
promedio **0,6 °F por encima** del valor de liquidación, con diferencias de hasta 2 °F según
la ciudad. Quien opere mirando la máxima de una app tiende a sobrevalorar el «Sí».

## El modelo

1. **Pronóstico:** National Blend of Models de NOAA (boletines de texto NBS y NBH, gratis y
   archivados en S3). Usa la estación más representativa de cada ciudad
   (`fex_clima/ciudades.py`).
2. **Intradía:** máxima ya publicada (RTMA) + pronóstico horario NBH para las horas que faltan.
3. **Calibración:** sesgo por ciudad (encogido hacia el global) y dispersión ajustados por
   máxima verosimilitud. Tiene en cuenta los días en que la máxima ya ocurrió, que de otro
   modo sesgarían el ajuste. Al final se aplica un escalado de Platt.
4. **Probabilidad:** `P(máxima > umbral)` sale de una normal discretizada, combinada con lo
   ya observado.

## Resultados del backtest

Período: 16 nov – 18 dic 2026, 23 ciudades, 759 días-ciudad por horizonte. Validación
cruzada dejando una fecha fuera: los parámetros de cada fecha se ajustan sin ver esa fecha.

| Momento de decisión | Error medio | Acierto ±1 °F | Brier modelo | Brier NBM sin calibrar |
|---|---|---|---|---|
| Día anterior (~8:25 a. m. ET) | 1,95 °F | 48% | 0,124 | 0,135 |
| Mañana del día (~9:50 a. m. ET) | 1,56 °F | 58% | 0,099 | 0,111 |
| Mediodía (~3:50 p. m. ET) | 0,49 °F | 90% | 0,032 | 0,056 |

En los tres horizontes, las probabilidades fuera de muestra están bien calibradas: cuando el
modelo dice 70%, ocurre alrededor de 70%. El detalle está en `informe_backtest.json`.

## Paper trading contra precios reales: el mercado gana

ForecastEx publica cada operación ejecutada (`pairs_AAAAMMDD.csv`, casi en tiempo real).
Los contratos que se negocian son `UH` + aeropuerto (UHLGA = Nueva York, UHDFW = Dallas…).
Comprobé con los contratos liquidados que se resuelven con el valor RTMA de estos datos y la
regla «estrictamente mayor».

`python -m fex_clima.paper historico` (añade `--sin_metar` para comparar) simula, sin mirar el futuro, unas 58.000 operaciones
reales (16 nov – 18 dic). La calibración de cada fecha se ajusta solo con fechas anteriores, y
cada operación se evalúa con las horas RTMA publicadas hasta el segundo en que se ejecutó.

| | Brier modelo | Brier mercado |
|---|---|---|
| Día anterior | 0,230 | 0,172 |
| Mañana | 0,247 | 0,171 |
| Mediodía | 0,223 | 0,147 |

Operando cada señal con margen ≥ 5¢ (deslizamiento 1¢ + comisión 1¢): **5.494 señales,
−10% sobre lo invertido, y solo 6 de 26 días ganadores.** El intervalo de confianza no
incluye el cero.

**Por qué pierde:** el mercado solo negocia los umbrales con duda real, y ahí sabe más que el
modelo. Sobre esas operaciones, cuando el modelo dice "menos de 20%" ocurre el 24% de las
veces; cuando el mercado dice lo mismo, el 8%. Lo más probable es que los participantes usen
observaciones de las estaciones en tiempo real (cada 1–5 minutos, antes de que se publique el
valor RTMA horario) y modelos que se actualizan cada hora, como el HRRR.

### Segundo intento: observaciones METAR en tiempo real

El valor RTMA de cada hora se publica ~45 min después; el METAR del aeropuerto del contrato
(minuto :51) llega en ~5 min. Medido sobre 23 ciudades: el METAR solo anticipa mal el RTMA
(error de 1–3 °F, porque el punto de malla no está en el aeropuerto), pero
**último RTMA + 0,7 × cambio del METAR en la hora** lo anticipa con 1,16 °F de error medio
(repetir el último valor da 1,87 °F). El modelo usa esa estimación para la hora no publicada
y para el desvío frente al pronóstico (`fex_clima/metar.py`).

Mejora el modelo por sí solo (Brier de mediodía: 0,0315 → 0,0291), pero **no cambia nada
frente al mercado**: Brier 0,234 frente a 0,165, y −11% sobre lo invertido.

**Prueba definitiva:** se ajusta una regresión del resultado sobre el logit del precio y el
del modelo. El peso del modelo es −0,04 (IC95% [−0,17, +0,11]), es decir, **cero**: todo lo
que sabe el modelo (NBM, RTMA, METAR) ya está en el precio. Lo más probable es que los
participantes usen datos de 1–5 minutos, modelos horarios (HRRR) o la misma estimación más
rápido.

**Único indicio positivo:** el día anterior, el precio del mercado se queda algo corto con los
favoritos (peso 1,23 > 1). Recalibrando solo el precio, en walk-forward y con 2¢ de costo, da
+1,8¢ por contrato (1.498 señales, 10 de 18 días ganadores), pero el IC95% del P&L es
[−25, +77] USD: **no es significativo**. Habría que seguirlo varias semanas en vivo antes de
creer en él.

**Conclusión:** con datos públicos gratuitos no hay ventaja demostrable en este mercado.

### ¿Y un termómetro propio? Techo con un sensor perfecto

`python -m fex_clima.paper historico --oraculo` simula un sensor perfecto: en cada operación
conoce el valor RTMA exacto de la hora ya ocurrida y aún no publicada (~45 min de adelanto).
Es el máximo que podría aportar cualquier termómetro propio.

| Horizonte | Brier modelo | Brier mercado | Peso del modelo (IC95%) | P&L margen ≥ 5¢ |
|---|---|---|---|---|
| Mañana | 0,231 | 0,172 | +0,05 [−0,19, +0,32] | −128 USD |
| Mediodía | **0,138** | 0,147 | **+0,52 [+0,41, +0,65]** | **+58 USD** (813 señales) |

Solo a partir de media tarde, cuando la máxima se decide en las horas que faltan publicar, un
sensor perfecto le gana al mercado: unos +7¢ por contrato. Pero:
- Es el techo. Un sensor real mide la temperatura del lugar, no el valor del análisis RTMA;
  la estimación con METAR (error 1,16 °F) no aportó nada.
- Un sensor cubre una sola ciudad: ~1/22 de esas señales, unos 37 contratos al mes.
- Un sensor que alimente redes públicas (CWOP/MADIS) puede entrar en el propio RTMA. Eso
  sería influir en la liquidación: no hay que hacerlo.

`python -m fex_clima.paper vivo` registra en `paper_trading.csv` las señales del momento
contra la última operación de cada contrato, y liquida las de días ya resueltos.

## Uso

```bash
pip install -r requirements.txt
python -m fex_clima.backtest          # descarga datos, calibra y guarda calibracion.json (~2 min)
python -m fex_clima.valor_justo --ciudad new_york_city
python -m fex_clima.valor_justo --ciudad chicago --fecha 2026-12-21 --precios 30:0.42/0.61
```

`--precios UMBRAL:ASK_SI/ASK_NO` recibe los precios de compra que ves en ForecastTrader. La
herramienta marca una señal cuando el margen supera `--margen_minimo` (5¢ por defecto) y
sugiere un tamaño de ¼ de Kelly, con un tope de 5% del capital por operación.

## Límites (léelos antes de poner dinero)

- **Solo un mes de historia, y en invierno.** Los sesgos por ciudad tienen ruido y
  pueden cambiar con la estación. Vuelve a correr el backtest cada semana.
- **El paper trading histórico es negativo** (ver arriba): el modelo actual no debe usarse
  con dinero real.
- La estación es una aproximación al punto de malla. El sesgo por ciudad corrige la parte
  sistemática, no toda.
- Verifica en IBKR las comisiones de ForecastEx y si tu cuenta, desde tu país, puede operar
  estos contratos.
