# Arbitraje en mercados de predicción: Kalshi y Polymarket

Pregunta: ¿se pueden comprar los dos lados de un mismo resultado (en una plataforma o entre dos) por
menos de lo que pagan, después de comisiones?

Resultado (20-dic-2026, solo con datos públicos): **ningún arbitraje se pudo ejecutar.** Todas las
brechas grandes eran precios viejos que daba la API.

## Cómo usarlo

```bash
python ventajas/arbitraje.py intra                                # dentro de cada evento
python ventajas/arbitraje.py deportes                             # el mismo partido en las dos plataformas
python ventajas/arbitraje.py monitor --minutos 30 --cada 10       # repetir y confirmar contra el libro
```

## 1. Dentro de una misma plataforma (eventos de resultados excluyentes)

- **todo-NO**: comprar el NO de las n opciones por menos de n−1 da ganancia segura.
- **todo-SÍ**: comprar el SÍ de todas las opciones por menos de 1 solo es seguro si la lista cubre
  todos los casos posibles.

| | Eventos revisados | Sumas < 1 | Ganancia segura de verdad |
|---|---|---|---|
| Kalshi | 16.388 (153.737 mercados) | 127, todas «todo-SÍ» | **0**: ninguna lista cubre todos los casos (p. ej. la canción puede salir del ranking y entonces todos los SÍ pierden) |
| Polymarket | 14.083 (211.589 mercados) | 126 | Comprobadas recorriendo el libro de órdenes real: World Juniors +3,80 USD por 200 juegos (~1.800 USD de capital, un mes), Abierto de Australia +3,14 USD. Eso es ≈0,2 % bruto, y la comisión taker de 2026 se lo come. Las demás desaparecen con más de 10–50 contratos. |

## 2. El mismo partido en Kalshi y Polymarket (NBA, NFL, NHL, NCAA)

Se emparejaron 76–78 partidos por fecha y abreviaturas. Comisiones: Kalshi 0,07·p·(1−p) y
Polymarket deportes 0,05·p·(1−p) (cota alta). Juntas suman ~3 ¢ por contrato a precios de 50/50.

Monitor el 20-dic de 23:08 a 23:38 UTC, con partidos en vivo, en tres versiones:

1. **Con `bestAsk` de gamma (Polymarket)**: brechas netas de hasta 9 % durante minutos (p. ej.
   Broncos–Raiders). Eran **falsas**: gamma mostraba 0,54 cuando el libro real estaba en 0,64.
2. **Con el libro del CLOB + `/markets` de Kalshi**: aparecen brechas de 10–19 % que duran entre 15 y
   45 s, justo después de un gol o un touchdown.
3. **Confirmando cada señal contra el libro de órdenes de cada mercado** (`/markets/{ticker}/orderbook`
   en Kalshi y `/book` en el CLOB): en 47 rondas (23:30–23:38 UTC) hubo 19 señales y **las 19 dieron neto negativo**
   (−0,6 % a −4 %). El listado `/markets` de Kalshi también llega con atraso.

En mercados grandes y sin partido en juego (Fed enero 2027: subida 25 pb a 0,84/0,85 en Kalshi y a
0,85/0,86 en Polymarket), las dos plataformas coinciden con 1 ¢ de diferencia.

## Por qué no queda nada

- Los bots profesionales leen los libros por websocket y cierran las brechas en milisegundos. Una
  consulta REST cada 10 s llega tarde.
- Durante los partidos en vivo, Polymarket demora unos segundos las órdenes que se ejecutan al
  instante (justo para frenar a quien ve el partido antes). Eso hace imposible entrar a la vez en las
  dos plataformas.
- Las comisiones taker de las dos plataformas (~3 ¢ en total) son más grandes que las brechas
  habituales (0–2 ¢).
- Otros costos: el capital queda inmovilizado en dos plataformas hasta la liquidación, el saldo en
  Polymarket es USDC, Kalshi pide residencia permitida y hay riesgo de que un mercado se resuelva
  distinto (reglas de suspensión o anulación diferentes).

## Lo que no es arbitraje

- Kalshi (KXHIGHNY…) contra ForecastEx (UHLGA…) en temperatura: no es arbitraje, porque **liquidan con
  fuentes distintas** (Kalshi usa el informe climático diario del NWS en la estación; ForecastEx el
  análisis RTMA de 2,5 km). Las dos pueden perder a la vez.
- Cripto (Kalshi BRTI 5 pm ET contra Polymarket Binance a mediodía ET): no es arbitraje, porque
  comparan horas y fuentes distintas.
