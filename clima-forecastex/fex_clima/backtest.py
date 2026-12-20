"""Backtest: ¿qué tan bien predice el modelo la máxima con la que se liquidan los contratos?

Para cada fecha con datos de ForecastEx y tres momentos de decisión:
  dia_anterior : NBS de las 12z del día anterior (decisión ~13:25 UTC del día anterior)
  manana       : NBH de las 12z + horas RTMA publicadas + METAR del aeropuerto (15:00 UTC)
  mediodia     : NBH de las 18z + horas RTMA publicadas + METAR del aeropuerto (21:00 UTC)

La calibración se evalúa con validación cruzada dejando una fecha fuera: los
parámetros de cada fecha se ajustan sin mirar esa fecha.

Uso:  python -m fex_clima.backtest
"""
from __future__ import annotations

import json
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from . import fex, metar, nbm
from .ciudades import CIUDADES, ESTACIONES
from .modelo import (
    DECISION_NBH,
    DEMORA_NBM,
    Calibracion,
    Pronostico,
    ajustar_completo,
    prob_mayor,
    pronostico_nbh,
    pronostico_nbs,
)

UTC = timezone.utc
RAIZ = Path(__file__).resolve().parent.parent
HORIZONTES = ["dia_anterior", "manana", "mediodia"]


def corrida(fecha: date, hora: int) -> datetime:
    return datetime(fecha.year, fecha.month, fecha.day, hora, tzinfo=UTC)


def bajar_todo(fechas: list[date]):
    pedidos = set()
    for d in fechas:
        pedidos.add((corrida(d - timedelta(days=1), 12), "nbs"))
        pedidos.add((corrida(d, 12), "nbh"))
        pedidos.add((corrida(d, 18), "nbh"))
    boletines = {}

    def uno(pc):
        c, t = pc
        try:
            return pc, nbm.bajar(c, t, ESTACIONES)
        except Exception as e:  # noqa: BLE001
            print(f"  sin boletín {t} {c:%Y-%m-%d %Hz}: {e}")
            return pc, {}

    print(f"Boletines NBM a leer: {len(pedidos)} (se guardan en caché)")
    with ThreadPoolExecutor(6) as ex:
        for i, (pc, res) in enumerate(ex.map(uno, sorted(pedidos)), 1):
            boletines[pc] = res
            if i % 10 == 0:
                print(f"  {i}/{len(pedidos)}")

    tareas = [(c, d) for c in CIUDADES for d in fechas]

    def datos_fex(cd):
        c, d = cd
        return cd, fex.maxima_resuelta(c, d), fex.horas_observadas(c, d, CIUDADES[c][1])

    reales, obs = {}, {}
    print(f"Archivos ForecastEx a leer: {2 * len(tareas)}")
    with ThreadPoolExecutor(16) as ex:
        for cd, r, h in ex.map(datos_fex, tareas):
            reales[cd], obs[cd] = r, h
    return boletines, reales, obs


def obs_con_previo(obs, c, d):
    """Horas del día y del anterior: el desvío temprano puede necesitar horas de la víspera."""
    return obs.get((c, d - timedelta(days=1)), []) + obs.get((c, d), [])


def series_metar(fechas):
    return metar.series_ciudades(fechas[0] - timedelta(days=2), fechas[-1] + timedelta(days=2))


def construir_muestras(fechas, boletines, reales, obs, series=None, oraculo=False):
    filas = []
    for d in fechas:
        for c, (est, tz) in CIUDADES.items():
            real = reales.get((c, d))
            if real is None:
                continue
            nbs = boletines.get((corrida(d - timedelta(days=1), 12), "nbs"), {}).get(est)
            if nbs:
                filas.append((d, c, "dia_anterior", pronostico_nbs(nbs, d, tz), real))
            for hz, h in (("manana", 12), ("mediodia", 18)):
                b = boletines.get((corrida(d, h), "nbh"), {}).get(est)
                if b:
                    p = pronostico_nbh(
                        b, obs_con_previo(obs, c, d), d, tz, corrida(d, h) + DECISION_NBH, (series or {}).get(c), oraculo
                    )
                    filas.append((d, c, hz, p, real))
    return filas


def evaluar(filas, horizonte):
    datos = [(d, c, p, r) for d, c, hz, p, r in filas if hz == horizonte and (p.f is not None or p.o is not None)]
    fechas = sorted({d for d, *_ in datos})
    res = []
    for d_out in fechas:
        entreno = [(c, p, r) for d, c, p, r in datos if d != d_out]
        cal = ajustar_completo(entreno)
        ingenuo = Calibracion(0.0, {}, 0.0, 1.0)  # NBM tal cual: sin sesgo, σ = TSD/XND
        for d, c, p, r in datos:
            if d != d_out:
                continue
            centro = round(cal.mu(c, p)) if p.f is not None else round(p.o)
            for u in range(centro - 5, centro + 6):
                y = 1.0 if r > u else 0.0
                pm = prob_mayor(c, p, cal, u)
                pi = prob_mayor(c, p, ingenuo, u) if p.sd > 0 else pm
                res.append((d, c, u, y, pm, pi))
            med = max(cal.mu(c, p), p.o or -999) if p.f is not None else p.o
            med_i = max(p.f, p.o or -999) if p.f is not None else p.o
            res.append((d, c, None, r, med, med_i))
    df = pd.DataFrame(res, columns=["fecha", "ciudad", "umbral", "y", "p_modelo", "p_ingenuo"])
    binarios = df[df.umbral.notna()].copy()
    puntos = df[df.umbral.isna()].copy()
    return binarios, puntos, ajustar_completo([(c, p, r) for _, c, p, r in datos])


def brier(y, p):
    p = np.clip(p, 0, 1)
    return float(np.mean((p - y) ** 2))


def logloss(y, p):
    p = np.clip(p, 0.005, 0.995)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def main():
    fechas = fex.fechas_disponibles("new_york_city", "daily")
    hoy = date.today()
    fechas = [d for d in fechas if d < hoy - timedelta(days=1)]
    print(f"Fechas con liquidación: {fechas[0]} a {fechas[-1]} ({len(fechas)} días)")
    boletines, reales, obs = bajar_todo(fechas)
    filas = construir_muestras(fechas, boletines, reales, obs, series_metar(fechas))

    informe = {"fechas": [str(fechas[0]), str(fechas[-1])], "horizontes": {}}
    calibraciones = {}
    for hz in HORIZONTES:
        b, pts, cal_final = evaluar(filas, hz)
        if b.empty:
            continue
        calibraciones[hz] = cal_final.__dict__
        err = pts.y - pts.p_modelo.round()
        err_i = pts.y - pts.p_ingenuo.round()
        # Tabla de calibración: probabilidad predicha vs. frecuencia real.
        b["tramo"] = pd.cut(b.p_modelo, [-0.01, 0.05, 0.2, 0.4, 0.6, 0.8, 0.95, 1.01])
        tabla = b.groupby("tramo", observed=True).agg(n=("y", "size"), p_media=("p_modelo", "mean"), real=("y", "mean"))
        r = {
            "dias_ciudad": int(len(pts)),
            "error_abs_medio_F": round(float(err.abs().mean()), 2),
            "acierto_exacto": round(float((err == 0).mean()), 3),
            "acierto_mas_menos_1F": round(float((err.abs() <= 1).mean()), 3),
            "error_abs_medio_F_ingenuo": round(float(err_i.abs().mean()), 2),
            "sesgo_medio_F": round(cal_final.sesgo_global, 2),
            "brier_modelo": round(brier(b.y, b.p_modelo), 4),
            "brier_ingenuo": round(brier(b.y, b.p_ingenuo), 4),
            "logloss_modelo": round(logloss(b.y, b.p_modelo), 4),
            "logloss_ingenuo": round(logloss(b.y, b.p_ingenuo), 4),
            "s0": round(cal_final.s0, 2),
            "k": round(cal_final.k, 2),
            "platt_a": round(cal_final.platt_a, 3),
            "platt_c": round(cal_final.platt_c, 3),
            "peso_desvio_w": cal_final.w,
            "calibracion": [
                {"tramo": str(i), "n": int(f.n), "p_media": round(f.p_media, 3), "real": round(f.real, 3)}
                for i, f in tabla.iterrows()
            ],
        }
        informe["horizontes"][hz] = r
        print(f"\n=== {hz} ===")
        for k_, v in r.items():
            if k_ != "calibracion":
                print(f"  {k_}: {v}")
        print("  calibración (predicho → real):")
        for t in r["calibracion"]:
            print(f"    {t['tramo']:>14}  n={t['n']:4d}  predicho={t['p_media']:.2f}  real={t['real']:.2f}")
        print("  sesgo por ciudad (°F, real − pronóstico):")
        print("   ", ", ".join(f"{c}:{v:+.1f}" for c, v in sorted(cal_final.sesgo_ciudad.items())))

    (RAIZ / "calibracion.json").write_text(json.dumps(calibraciones, indent=1, ensure_ascii=False))
    (RAIZ / "informe_backtest.json").write_text(json.dumps(informe, indent=1, ensure_ascii=False))
    print("\nGuardado: calibracion.json e informe_backtest.json")


if __name__ == "__main__":
    main()
