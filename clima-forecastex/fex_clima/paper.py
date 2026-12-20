"""Paper trading de los contratos de máxima diaria (UHxxx) de ForecastEx.

  python -m fex_clima.paper historico   simulación con las operaciones reales del pasado
  python -m fex_clima.paper vivo        registra las señales de ahora y liquida las anteriores

Histórico, sin mirar el futuro:
- La calibración de cada fecha se ajusta solo con fechas anteriores (walk-forward).
- Cada operación real se compara con el modelo disponible en ese momento: la corrida del
  NBM ya publicada y las horas RTMA ya publicadas. Solo cuentan las operaciones dentro de
  una ventana de 3 horas tras cada momento de decisión; después el mercado tiene
  información que el modelo no usó.
- Si una operación se ejecutó a 0,30 por el SÍ, en ese instante se podía comprar SÍ a 0,30
  o NO a 0,70. Al precio se le suma un deslizamiento y una comisión.
"""
from __future__ import annotations

import argparse
import csv
import json
import random
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from . import fex, metar, nbm, precios
from .backtest import bajar_todo, construir_muestras, corrida, obs_con_previo, series_metar
from .ciudades import CIUDADES
from .modelo import DECISION_NBH, ajustar_completo, prob_mayor, pronostico_nbh, pronostico_nbs

UTC = timezone.utc
RAIZ = Path(__file__).resolve().parent.parent
VENTANA = timedelta(hours=3)
MIN_FECHAS_ENTRENO = 7


def decisiones(d: date) -> list[tuple[str, datetime]]:
    # El día anterior se evalúa desde que se listan los contratos (~22:15 UTC) con el NBS de las 12z.
    return [
        ("dia_anterior", corrida(d - timedelta(days=1), 22) + timedelta(minutes=15)),
        ("manana", corrida(d, 12) + DECISION_NBH),
        ("mediodia", corrida(d, 18) + DECISION_NBH),
    ]


def horizonte_vigente(d: date, t: datetime) -> str | None:
    vigente = None
    for hz, dec in decisiones(d):
        if dec <= t < dec + VENTANA:
            vigente = hz
    return vigente


def historico(margenes=(0.03, 0.05, 0.10, 0.15), desliz=0.01, comision=0.01, usar_metar=True, oraculo=False):
    fechas = fex.fechas_disponibles("new_york_city", "daily")
    fechas = [d for d in fechas if d < date.today() - timedelta(days=1)]
    boletines, reales, obs = bajar_todo(fechas)
    series = series_metar(fechas) if usar_metar else {}
    filas = construir_muestras(fechas, boletines, reales, obs, series, oraculo)
    pron = {(d, c, hz): p for d, c, hz, p, _ in filas}

    # Calibración walk-forward: solo fechas anteriores.
    cal = {}
    for hz in ("dia_anterior", "manana", "mediodia"):
        for d in fechas:
            previas = [(c, p, r) for d2, c, h2, p, r in filas if h2 == hz and d2 < d]
            if len({d2 for d2, _, h2, *_ in filas if h2 == hz and d2 < d}) >= MIN_FECHAS_ENTRENO:
                cal[(hz, d)] = ajustar_completo(previas)

    # Operaciones reales (el archivo de un día trae contratos de ese día y del siguiente).
    ops = []
    for dia in [fechas[0] - timedelta(days=1)] + fechas + [fechas[-1] + timedelta(days=1)]:
        ops += [o for o in precios.operaciones(dia) if o.fecha in set(fechas)]
    print(f"Operaciones reales de máxima diaria: {len(ops)}")

    # Cada operación se evalúa con las horas RTMA publicadas hasta el segundo en que se ejecutó.
    pron_op = {}

    def pronostico_en(o, hz):
        if hz == "dia_anterior":
            return pron.get((o.fecha, o.ciudad, hz))
        est, tz = CIUDADES[o.ciudad]
        b = boletines.get((corrida(o.fecha, 12 if hz == "manana" else 18), "nbh"), {}).get(est)
        if b is None:
            return None
        todas = obs_con_previo(obs, o.ciudad, o.fecha)
        n_pub = sum(1 for h in todas if h.publicada_utc and h.publicada_utc <= o.hora_utc)
        serie = series.get(o.ciudad)
        ult = serie.ultimo_antes(o.hora_utc - metar.DEMORA, o.hora_utc - timedelta(hours=3)) if serie else None
        hora_actual = o.hora_utc.replace(minute=0, second=0, microsecond=0) if oraculo else None
        clave = (o.ciudad, o.fecha, hz, n_pub, ult[0] if ult else None, hora_actual)
        if clave not in pron_op:
            pron_op[clave] = pronostico_nbh(b, todas, o.fecha, tz, o.hora_utc, serie, oraculo)
        return pron_op[clave]

    evaluadas = []
    for o in ops:
        hz = horizonte_vigente(o.fecha, o.hora_utc)
        p = pronostico_en(o, hz) if hz else None
        c = cal.get((hz, o.fecha))
        real = reales.get((o.ciudad, o.fecha))
        if p is None or c is None or real is None or (p.f is None and p.o is None and p.e is None):
            continue
        evaluadas.append((o, hz, prob_mayor(o.ciudad, p, c, o.umbral), 1.0 if real > o.umbral else 0.0))
    print(f"Operaciones dentro de las ventanas y con modelo walk-forward: {len(evaluadas)}")

    # 1) ¿Quién está mejor calibrado: el modelo o el precio del mercado?
    def brier(xs):
        return sum((p - y) ** 2 for p, y in xs) / max(len(xs), 1)

    informe = {"operaciones_evaluadas": len(evaluadas), "por_horizonte": {}, "estrategia": {}}
    print("\nBrier (menor es mejor) sobre las mismas operaciones:")
    for hz in ("dia_anterior", "manana", "mediodia", None):
        sub = [e for e in evaluadas if hz is None or e[1] == hz]
        bm = brier([(pm, y) for _, _, pm, y in sub])
        bk = brier([(o.precio_si, y) for o, _, _, y in sub])
        nombre = hz or "todos"
        informe["por_horizonte"][nombre] = {"n": len(sub), "brier_modelo": round(bm, 4), "brier_mercado": round(bk, 4)}
        print(f"  {nombre:>13}: n={len(sub):6d}  modelo={bm:.4f}  mercado={bk:.4f}")

    print("\nCalibración sobre las operaciones (tramo de probabilidad → frecuencia real del SÍ):")
    for lo, hi in ((0, 0.2), (0.2, 0.4), (0.4, 0.6), (0.6, 0.8), (0.8, 1.01)):
        m = [y for _, _, pm, y in evaluadas if lo <= pm < hi]
        k = [y for o, _, _, y in evaluadas if lo <= o.precio_si < hi]
        print(
            f"  {lo:.1f}-{min(hi, 1):.1f}:  modelo n={len(m):6d} real={sum(m) / max(len(m), 1):.2f}"
            f"   |   mercado n={len(k):6d} real={sum(k) / max(len(k), 1):.2f}"
        )

    # 2) Estrategia: una posición por contrato y horizonte, en la primera operación con margen.
    print(f"\nEstrategia (1 contrato por señal; deslizamiento {desliz:.2f}, comisión {comision:.2f}):")
    for m in margenes:
        tomadas, vistos = [], set()
        for o, hz, pm, y in sorted(evaluadas, key=lambda e: e[0].hora_utc):
            clave = (o.contrato, hz)
            if clave in vistos:
                continue
            costo_si = o.precio_si + desliz + comision
            costo_no = o.precio_no + desliz + comision
            if pm - costo_si >= m:
                tomadas.append((o, hz, "SI", costo_si, pm, y - costo_si))
                vistos.add(clave)
            elif (1 - pm) - costo_no >= m:
                tomadas.append((o, hz, "NO", costo_no, 1 - pm, (1 - y) - costo_no))
                vistos.add(clave)
        n = len(tomadas)
        if not n:
            print(f"  margen ≥ {m:.2f}: sin señales")
            continue
        pnl = sum(t[5] for t in tomadas)
        costo = sum(t[3] for t in tomadas)
        aciertos = sum(1 for t in tomadas if t[5] > 0)
        esperado = sum(t[4] - t[3] for t in tomadas)
        # Intervalo por bootstrap de fechas (las señales de un mismo día están correlacionadas).
        por_dia = defaultdict(float)
        for t in tomadas:
            por_dia[t[0].fecha] += t[5]
        dias = list(por_dia.values())
        rnd = random.Random(0)
        boots = sorted(sum(rnd.choice(dias) for _ in dias) for _ in range(2000))
        ic = (boots[50], boots[1949])
        por_hz = defaultdict(lambda: [0, 0.0])
        for t in tomadas:
            por_hz[t[1]][0] += 1
            por_hz[t[1]][1] += t[5]
        r = {
            "senales": n,
            "aciertos": round(aciertos / n, 3),
            "pnl_total_usd": round(pnl, 2),
            "pnl_por_contrato_usd": round(pnl / n, 4),
            "rentabilidad_sobre_costo": round(pnl / costo, 4),
            "pnl_esperado_por_modelo_usd": round(esperado, 2),
            "ic95_pnl_total_usd": [round(ic[0], 2), round(ic[1], 2)],
            "dias_con_senal": len(dias),
            "dias_ganadores": sum(1 for x in dias if x > 0),
            "por_horizonte": {k: {"senales": v[0], "pnl_usd": round(v[1], 2)} for k, v in por_hz.items()},
        }
        informe["estrategia"][f"margen_{m:.2f}"] = r
        print(
            f"  margen ≥ {m:.2f}: {n:4d} señales, aciertos {aciertos / n:.0%}, P&L {pnl:+7.2f} USD "
            f"({pnl / n:+.3f}/contrato, {pnl / costo:+.1%} sobre lo invertido), "
            f"IC95% [{ic[0]:+.2f}, {ic[1]:+.2f}], días ganadores {r['dias_ganadores']}/{len(dias)}"
        )
        print("      por horizonte: " + ", ".join(f"{k} {v[0]} señales {v[1]:+.2f}" for k, v in por_hz.items()))

    informe["informacion_incremental"] = informacion_incremental(evaluadas)
    if oraculo:
        nombre = "informe_paper_oraculo.json"
    else:
        informe["sesgo_favoritos"] = sesgo_favoritos(evaluadas)
        nombre = "informe_paper_historico.json"
    (RAIZ / nombre).write_text(json.dumps(informe, indent=1, ensure_ascii=False))
    print(f"\nGuardado: {nombre}")
    return informe, evaluadas


def _logit(p):
    import numpy as np

    p = np.clip(p, 0.01, 0.99)
    return np.log(p / (1 - p))


def _logistica(X, Y):
    import numpy as np

    w = np.zeros(X.shape[1])
    for _ in range(30):
        q = 1 / (1 + np.exp(-X @ w))
        H = (X * (q * (1 - q))[:, None]).T @ X + 1e-6 * np.eye(X.shape[1])
        w += np.linalg.solve(H, X.T @ (Y - q))
    return w


def informacion_incremental(evaluadas):
    """¿Aporta el modelo algo que el precio no tenga? y ~ logit(precio) + logit(modelo)."""
    import numpy as np

    print("\n¿El modelo aporta información además del precio? (peso del modelo; 0 = nada)")
    out = {}
    for hz in ("dia_anterior", "manana", "mediodia", None):
        e = [x for x in evaluadas if hz is None or x[1] == hz]
        if len(e) < 100:
            continue
        pk = np.array([x[0].precio_si for x in e])
        pm = np.array([x[2] for x in e])
        y = np.array([x[3] for x in e])
        f = np.array([x[0].fecha.toordinal() for x in e])
        X = np.column_stack([_logit(pk), _logit(pm), np.ones(len(y))])
        w = _logistica(X, y)
        ud = np.unique(f)
        idx = {d: np.where(f == d)[0] for d in ud}
        rnd = np.random.default_rng(0)
        bs = [_logistica(X[s], y[s])[1] for s in (np.concatenate([idx[d] for d in rnd.choice(ud, len(ud))]) for _ in range(300))]
        lo, hi = np.percentile(bs, [2.5, 97.5])
        nombre = hz or "todos"
        out[nombre] = {"peso_mercado": round(float(w[0]), 3), "peso_modelo": round(float(w[1]), 3), "ic95_modelo": [round(float(lo), 3), round(float(hi), 3)]}
        print(f"  {nombre:>12}: peso mercado {w[0]:.2f}, peso modelo {w[1]:+.2f}, IC95% [{lo:+.2f}, {hi:+.2f}]")
    return out


def sesgo_favoritos(evaluadas, costo=0.02, margenes=(0.02, 0.04)):
    """Walk-forward: recalibra el precio del mercado, p' = σ(a·logit(precio) + c), con fechas previas."""
    import numpy as np

    print(f"\nSesgo de favoritos (solo precio de mercado recalibrado, costo {costo:.2f}):")
    out = {}
    for hz in ("dia_anterior", "manana", "mediodia"):
        e = sorted([x for x in evaluadas if x[1] == hz], key=lambda x: x[0].hora_utc)
        fechas = sorted({x[0].fecha for x in e})
        for m in margenes:
            tomadas, vistos = [], set()
            for d in fechas[MIN_FECHAS_ENTRENO:]:
                tr = [x for x in e if x[0].fecha < d]
                a, c = _logistica(np.column_stack([_logit(np.array([x[0].precio_si for x in tr])), np.ones(len(tr))]), np.array([x[3] for x in tr]))
                for o, _, _, y in (x for x in e if x[0].fecha == d):
                    if o.contrato in vistos:
                        continue
                    pp = float(1 / (1 + np.exp(-(a * _logit(o.precio_si) + c))))
                    if pp - (o.precio_si + costo) >= m:
                        tomadas.append((d, y - (o.precio_si + costo)))
                    elif (1 - pp) - (o.precio_no + costo) >= m:
                        tomadas.append((d, (1 - y) - (o.precio_no + costo)))
                    else:
                        continue
                    vistos.add(o.contrato)
            if not tomadas:
                continue
            por_dia = defaultdict(float)
            for d, v in tomadas:
                por_dia[d] += v
            dias = np.array(list(por_dia.values()))
            bs = [np.random.default_rng(i).choice(dias, len(dias)).sum() for i in range(2000)]
            tot = sum(v for _, v in tomadas)
            r = {"senales": len(tomadas), "pnl_usd": round(tot, 2), "ic95": [round(float(np.percentile(bs, 2.5)), 2), round(float(np.percentile(bs, 97.5)), 2)], "dias_ganadores": f"{int((dias > 0).sum())}/{len(dias)}"}
            out[f"{hz}_margen_{m:.2f}"] = r
            print(f"  {hz:>12} margen ≥ {m:.2f}: {len(tomadas):5d} señales, P&L {tot:+.2f} USD, IC95% {r['ic95']}, días ganadores {r['dias_ganadores']}")
    return out


# ---------------------------------------------------------------------------------------
# Paper trading en vivo
# ---------------------------------------------------------------------------------------
REGISTRO = RAIZ / "paper_trading.csv"
COLUMNAS = [
    "registrado_utc", "contrato", "ciudad", "fecha", "umbral", "horizonte", "p_modelo",
    "lado", "precio_mercado_si", "hora_precio_utc", "costo", "margen", "resultado", "pnl",
]


def _leer():
    if not REGISTRO.exists():
        return []
    with REGISTRO.open() as fh:
        return list(csv.DictReader(fh))


def _escribir(filas):
    with REGISTRO.open("w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=COLUMNAS)
        w.writeheader()
        w.writerows(filas)


def liquidar(filas):
    n = 0
    for f in filas:
        if f["resultado"]:
            continue
        real = fex.maxima_resuelta(f["ciudad"], date.fromisoformat(f["fecha"]))
        if real is None:
            continue
        y = 1.0 if real > int(f["umbral"]) else 0.0
        gana = y if f["lado"] == "SI" else 1 - y
        f["resultado"] = str(real)
        f["pnl"] = f"{gana - float(f['costo']):.2f}"
        n += 1
    return n


def vivo(margen=0.05, desliz=0.01, comision=0.01, frescura_min=30):
    """Compara el modelo actual con la última operación de cada contrato abierto."""
    ahora = datetime.now(UTC)
    filas = _leer()
    liquidadas = liquidar(filas)

    cal_todas = json.loads((RAIZ / "calibracion.json").read_text())
    from .modelo import Calibracion

    # Últimas operaciones de los contratos de hoy y mañana.
    ops = precios.operaciones(ahora.date()) + precios.operaciones(ahora.date() + timedelta(days=1))
    ultima = {}
    for o in ops:
        if o.hora_utc >= ahora - timedelta(minutes=frescura_min):
            if o.contrato not in ultima or o.hora_utc > ultima[o.contrato].hora_utc:
                ultima[o.contrato] = o
    ya = {(f["contrato"], f["horizonte"]) for f in filas}

    nbh_c = nbm.ultima_corrida("nbh", ahora)
    nbs_c = nbm.ultima_corrida("nbs", ahora)
    estaciones = {est for est, _ in CIUDADES.values()}
    nbh = nbm.bajar(nbh_c, "nbh", estaciones, usar_cache=False)
    nbs = nbm.bajar(nbs_c, "nbs", estaciones, usar_cache=False)

    series = metar.series_ciudades(ahora.date() - timedelta(days=1), ahora.date() + timedelta(days=1), usar_cache=False)
    nuevas = 0
    pron_cache = {}
    for o in sorted(ultima.values(), key=lambda x: x.contrato):
        est, tz = CIUDADES[o.ciudad]
        hoy_local = ahora.astimezone(__import__("zoneinfo").ZoneInfo(tz)).date()
        if o.fecha < hoy_local:
            continue
        if o.fecha == hoy_local:
            hora_local = ahora.astimezone(__import__("zoneinfo").ZoneInfo(tz)).hour
            hz = "manana" if hora_local < 12 else "mediodia"
            if hora_local >= 17:
                continue  # tarde: el mercado ya ve casi toda la curva; el modelo no está validado ahí
            clave = (o.ciudad, o.fecha, "nbh")
            if clave not in pron_cache:
                todas = fex.horas_observadas(o.ciudad, o.fecha - timedelta(days=1), tz) + fex.horas_observadas(o.ciudad, o.fecha, tz)
                pron_cache[clave] = pronostico_nbh(nbh[est], todas, o.fecha, tz, ahora, series.get(o.ciudad))
        elif o.fecha == hoy_local + timedelta(days=1):
            hz = "dia_anterior"
            clave = (o.ciudad, o.fecha, "nbs")
            if clave not in pron_cache:
                pron_cache[clave] = pronostico_nbs(nbs[est], o.fecha, tz)
        else:
            continue
        if (o.contrato, hz) in ya:
            continue
        p = pron_cache[clave]
        if p.f is None and p.o is None and p.e is None:
            continue
        pm = prob_mayor(o.ciudad, p, Calibracion(**cal_todas[hz]), o.umbral)
        for lado, prob, precio in (("SI", pm, o.precio_si), ("NO", 1 - pm, o.precio_no)):
            costo = precio + desliz + comision
            if prob - costo >= margen:
                filas.append({
                    "registrado_utc": ahora.isoformat(timespec="seconds"), "contrato": o.contrato,
                    "ciudad": o.ciudad, "fecha": o.fecha.isoformat(), "umbral": o.umbral, "horizonte": hz,
                    "p_modelo": f"{pm:.3f}", "lado": lado, "precio_mercado_si": f"{o.precio_si:.2f}",
                    "hora_precio_utc": o.hora_utc.isoformat(timespec="seconds"), "costo": f"{costo:.2f}",
                    "margen": f"{prob - costo:.3f}", "resultado": "", "pnl": "",
                })
                ya.add((o.contrato, hz))
                nuevas += 1
                break
    _escribir(filas)
    cerradas = [f for f in filas if f["pnl"]]
    pnl = sum(float(f["pnl"]) for f in cerradas)
    print(f"{ahora:%Y-%m-%d %H:%M} UTC | NBH {nbh_c:%d %Hz}, NBS {nbs_c:%d %Hz}")
    print(f"Señales nuevas: {nuevas} | liquidadas ahora: {liquidadas} | abiertas: {len(filas) - len(cerradas)}")
    if cerradas:
        aciertos = sum(1 for f in cerradas if float(f["pnl"]) > 0)
        print(f"Acumulado: {len(cerradas)} cerradas, aciertos {aciertos / len(cerradas):.0%}, P&L {pnl:+.2f} USD por contrato")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("modo", choices=["historico", "vivo"])
    ap.add_argument("--margen", type=float, default=0.05)
    ap.add_argument("--desliz", type=float, default=0.01)
    ap.add_argument("--comision", type=float, default=0.01)
    ap.add_argument("--sin_metar", action="store_true", help="historico sin observaciones METAR")
    ap.add_argument(
        "--oraculo", action="store_true", help="historico con un sensor perfecto (techo de lo que vale medir en vivo)"
    )
    a = ap.parse_args(argv)
    if a.modo == "historico":
        historico(desliz=a.desliz, comision=a.comision, usar_metar=not a.sin_metar, oraculo=a.oraculo)
    else:
        vivo(margen=a.margen, desliz=a.desliz, comision=a.comision)


if __name__ == "__main__":
    main()
