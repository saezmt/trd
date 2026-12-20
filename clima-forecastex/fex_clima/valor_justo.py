"""Valor justo en vivo de los contratos de máxima diaria de ForecastEx.

Ejemplos:
  python -m fex_clima.valor_justo --ciudad new_york_city
  python -m fex_clima.valor_justo --ciudad miami --fecha 2026-12-21 --umbrales 76 78 80
  python -m fex_clima.valor_justo --ciudad chicago --precios 30:0.42/0.61 32:0.20/0.83

--precios UMBRAL:ASK_SI[/ASK_NO]  precios de compra (ask) en dólares que ves en ForecastTrader.
--regla mayor        «Daily Temp»: Sí si la máxima es estrictamente mayor que el umbral (por defecto)
--regla mayor_igual  «Daily Temperature Extreme»: Sí si es mayor o igual
Revisa en la ficha del contrato cuál de las dos reglas aplica.
"""
from __future__ import annotations

import argparse
import json
import math
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from . import fex, metar, nbm
from .ciudades import CIUDADES
from .modelo import Calibracion, prob_mayor, pronostico_nbh, pronostico_nbs

UTC = timezone.utc
RAIZ = Path(__file__).resolve().parent.parent


def cargar_calibracion(horizonte: str) -> Calibracion:
    archivo = RAIZ / "calibracion.json"
    if not archivo.exists():
        print("AVISO: no hay calibracion.json (ejecuta primero el backtest); uso valores por defecto.")
        return Calibracion()
    d = json.loads(archivo.read_text()).get(horizonte)
    return Calibracion(**d) if d else Calibracion()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ciudad", required=True, choices=sorted(CIUDADES))
    ap.add_argument("--fecha", help="AAAA-MM-DD (por defecto, hoy en la hora local de la ciudad)")
    ap.add_argument("--umbrales", nargs="*", type=int)
    ap.add_argument("--precios", nargs="*", default=[])
    ap.add_argument("--regla", choices=["mayor", "mayor_igual"], default="mayor")
    ap.add_argument("--comision", type=float, default=0.0, help="costo por contrato en dólares")
    ap.add_argument("--margen_minimo", type=float, default=0.05)
    ap.add_argument("--max_apuesta", type=float, default=0.05, help="tope por operación, fracción del capital")
    a = ap.parse_args(argv)

    est, tz_nombre = CIUDADES[a.ciudad]
    tz = ZoneInfo(tz_nombre)
    ahora = datetime.now(UTC)
    hoy_local = ahora.astimezone(tz).date()
    fecha = date.fromisoformat(a.fecha) if a.fecha else hoy_local

    if fecha < hoy_local:
        real = fex.maxima_resuelta(a.ciudad, fecha)
        print(f"{a.ciudad} {fecha}: el día ya terminó. Máxima de resolución: {real} °F")
        return
    if fecha == hoy_local:
        c = nbm.ultima_corrida("nbh", ahora)
        b = nbm.bajar(c, "nbh", {est}, usar_cache=False)[est]
        obs = fex.horas_observadas(a.ciudad, fecha - timedelta(days=1), tz_nombre) + fex.horas_observadas(
            a.ciudad, fecha, tz_nombre
        )
        series = metar.series_ciudades(fecha - timedelta(days=1), fecha + timedelta(days=1), usar_cache=False)
        p = pronostico_nbh(b, obs, fecha, tz_nombre, ahora, series.get(a.ciudad))
        horizonte = "manana" if ahora.astimezone(tz).hour < 12 else "mediodia"
        fuente = f"NBH {c:%Y-%m-%d %Hz}"
    else:
        c = nbm.ultima_corrida("nbs", ahora)
        b = nbm.bajar(c, "nbs", {est}, usar_cache=False)[est]
        p = pronostico_nbs(b, fecha, tz_nombre)
        horizonte = "dia_anterior"
        fuente = f"NBS {c:%Y-%m-%d %Hz}"
        if (fecha - hoy_local).days > 1:
            print("AVISO: la calibración es para 1 día de anticipación; a más días la incertidumbre es mayor.")

    cal = cargar_calibracion(horizonte)
    print(f"\n{a.ciudad} ({est}) — contrato del {fecha}  |  pronóstico {fuente}  |  calibración «{horizonte}»")
    if p.o is not None:
        print(f"Máxima ya observada hoy (RTMA): {p.o:.1f} °F → {fex.redondear(p.o)} °F  ({p.horas_obs} horas publicadas)")
    if p.e is not None:
        print(f"Hora aún no publicada estimada con el METAR del aeropuerto: {p.e:.1f} °F")
    if p.f is not None:
        print(
            f"Máxima pronosticada para las horas restantes: NBM {p.f:.0f} °F (σ NBM {p.sd:.0f}) → "
            f"corregida {cal.mu(a.ciudad, p):.1f} °F, σ {cal.s(p):.1f} °F"
        )

    centro = round(max(cal.mu(a.ciudad, p) if p.f is not None else -999, p.o or -999))
    precios = {}
    for s in a.precios:
        u, v = s.split(":")
        partes = v.split("/")
        precios[int(u)] = (float(partes[0]), float(partes[1]) if len(partes) > 1 else None)
    umbrales = a.umbrales or sorted(set(range(centro - 4, centro + 5)) | set(precios))

    signo = ">" if a.regla == "mayor" else "≥"
    print(f"\n{'Umbral':>8} {'P(Sí)':>7} {'Justo Sí':>9} {'Justo No':>9}   Señal")
    for u in umbrales:
        pu = prob_mayor(a.ciudad, p, cal, u if a.regla == "mayor" else u - 1)
        linea = f"{signo}{u:>4} °F {pu:7.1%} {pu * 100:8.0f}¢ {(1 - pu) * 100:8.0f}¢"
        if u in precios:
            ask_si, ask_no = precios[u]
            senales = []
            # Las colas de la normal son optimistas: para operar no se cree más del 97 %
            # salvo que el resultado ya esté decidido por lo observado.
            decidido = p.o is not None and fex.redondear(p.o) > (u if a.regla == "mayor" else u - 1)
            pu_op = pu if decidido else min(max(pu, 0.03), 0.97)
            for lado, prob, ask in (("SÍ", pu_op, ask_si), ("NO", 1 - pu_op, ask_no)):
                if ask is None:
                    continue
                margen = prob - ask - a.comision
                if margen >= a.margen_minimo:
                    kelly = min(margen / (1 - ask) / 4, a.max_apuesta)  # ¼ de Kelly con tope
                    senales.append(f"comprar {lado} a {ask:.2f}: margen {margen:+.2f}, ¼ Kelly = {kelly:.1%} del capital")
                else:
                    senales.append(f"{lado} a {ask:.2f}: margen {margen:+.2f} (no)")
            linea += "   " + " | ".join(senales)
        print(linea)
    print(
        "\nEl modelo da probabilidades, no certezas. Opera solo cuando el margen supere el mínimo "
        "y con montos que puedas perder."
    )


if __name__ == "__main__":
    main()
