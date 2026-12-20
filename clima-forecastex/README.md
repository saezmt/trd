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
| Mañana del día (~8:25 a. m. ET) | 1,57 °F | 58% | 0,099 | 0,111 |
| Mediodía (~2:25 p. m. ET) | 1,41 °F | 63% | 0,087 | 0,105 |

En los tres horizontes, las probabilidades fuera de muestra están bien calibradas: cuando el
modelo dice 70%, ocurre alrededor de 70%. El detalle está en `informe_backtest.json`.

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
- **No hay precios históricos del mercado**, así que este backtest mide calibración, no
  ganancias. Que el modelo esté calibrado no garantiza ventaja: si el mercado ya está mejor
  calibrado, no hay nada que ganar. IBKR afirma que sus precios de temperatura son de los
  pronósticos más precisos que existen.
- **Siguiente paso obligatorio:** paper trading durante 2–4 semanas. Anota precio, hora y
  señal de cada contrato, y compara el resultado contra el mercado antes de usar dinero real.
- La estación es una aproximación al punto de malla. El sesgo por ciudad corrige la parte
  sistemática, no toda.
- Verifica en IBKR las comisiones de ForecastEx y si tu cuenta, desde tu país, puede operar
  estos contratos.
