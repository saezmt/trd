"""Buscador de arbitrajes en mercados de predicción (Kalshi y Polymarket), solo con datos públicos.

Tres búsquedas:
  intra     Dentro de un mismo evento de resultados excluyentes:
              · todo-NO: comprar el NO de cada opción cuesta < n−1 → ganancia segura (vale aunque la
                lista no cubra todos los casos, porque si no gana ninguna cobras n).
              · todo-SÍ: comprar el SÍ de cada opción cuesta < 1 → solo es seguro si la lista es
                exhaustiva; en Polymarket los eventos «aumentados» (negRiskAugmented) y en Kalshi casi
                todos los de candidatos NO lo son, así que se marcan y se descartan.
  deportes  El mismo partido en las dos plataformas: comprar el equipo A en una y el B en la otra
            cuesta < 1 − comisiones → ganancia segura (solo deportes sin empate).
  monitor   Repite «deportes» cada N segundos pidiendo las dos plataformas a la vez, para medir
            cuántas veces la brecha existe de verdad y cuánto dura.

Precios de Polymarket: libro del CLOB (los bestBid/bestAsk de gamma llegan con minutos de atraso en
vivo y producen arbitrajes falsos).

Comisiones taker usadas (por contrato de 1 USD, precio p):
  Kalshi      0,07·p·(1−p), redondeada al centavo hacia arriba en cada orden.
  Polymarket  feeSchedule del mercado; en deportes rate 0,05 → se usa 0,05·p·(1−p) (cota alta).

Uso:
  python ventajas/arbitraje.py intra
  python ventajas/arbitraje.py deportes
  python ventajas/arbitraje.py monitor --minutos 15 --cada 20
Resultados en ventajas/datos/.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

KALSHI = "https://api.elections.kalshi.com/trade-api/v2"
GAMMA = "https://gamma-api.polymarket.com"
CLOB = "https://clob.polymarket.com"
DATOS = Path(__file__).resolve().parent / "datos"
MES = {m: i for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(), 1)}
SERIES_JUEGO = ("KXNBAGAME", "KXNFLGAME", "KXNHLGAME", "KXNCAAMBGAME", "KXNCAAWBGAME", "KXNCAAFGAME")

S = requests.Session()
S.headers.update({"User-Agent": "research-script", "Accept-Encoding": "gzip"})


def com_kalshi(p: float) -> float:
    return 0.07 * p * (1 - p)


def com_poly(p: float, rate: float = 0.05) -> float:
    return rate * p * (1 - p)


def _get(url, params=None, intentos=12):
    for i in range(intentos):
        r = S.get(url, params=params, timeout=60)
        if r.status_code == 429:
            time.sleep(min(30, 3 * (i + 1)))
            continue
        r.raise_for_status()
        return r.json()
    raise RuntimeError(f"límite de peticiones: {url}")


# ---------------------------------------------------------------- descarga
def eventos_kalshi(series: str | None = None) -> list[dict]:
    ev, cur = [], None
    while True:
        p = {"status": "open", "with_nested_markets": "true", "limit": 200}
        if series:
            p["series_ticker"] = series
        if cur:
            p["cursor"] = cur
        d = _get(f"{KALSHI}/events", p)
        ev += d["events"]
        cur = d.get("cursor")
        if not cur or not d["events"]:
            return ev
        time.sleep(0.4)


CAMPOS_EV = ("id", "title", "slug", "negRisk", "negRiskAugmented", "endDate", "seriesSlug")
CAMPOS_M = ("id", "question", "bestBid", "bestAsk", "active", "closed", "enableOrderBook", "outcomes",
            "clobTokenIds", "feesEnabled", "sportsMarketType")


def eventos_poly() -> list[dict]:
    ev, cur = [], None
    while True:
        p = {"closed": "false", "active": "true", "limit": 100}
        if cur:
            p["after_cursor"] = cur
        d = _get(f"{GAMMA}/events/keyset", p)
        ev += [{k: e.get(k) for k in CAMPOS_EV} | {"markets": [{k: m.get(k) for k in CAMPOS_M}
                                                               for m in e.get("markets", [])]}
               for e in d["events"]]
        cur = d.get("next_cursor")
        if not cur or not d["events"]:
            return ev


def asks_clob(token: str) -> list[tuple[float, float]]:
    d = _get(f"{CLOB}/book", {"token_id": token})
    return sorted((float(a["price"]), float(a["size"])) for a in d.get("asks", []))


def costo_llenado(asks, q):
    c, resto = 0.0, q
    for p, s in asks:
        t = min(s, resto)
        c += t * p
        resto -= t
        if resto <= 1e-9:
            return c
    return None


# ---------------------------------------------------------------- intra-evento
def intra(ev_k, ev_p):
    filas = []
    for e in ev_k:
        if not e.get("mutually_exclusive"):
            continue
        ms = [m for m in e["markets"] if m.get("status") == "active"]
        n = len(ms)
        if n < 2:
            continue
        try:
            no = [float(m["no_ask_dollars"]) for m in ms]
            si = [float(m["yes_ask_dollars"]) for m in ms]
        except (TypeError, ValueError):
            continue
        if all(0 < a < 1 for a in no):
            neto = (n - 1) - sum(no) - sum(com_kalshi(a) for a in no)
            if neto > 0:
                filas.append(("kalshi", "todo-NO", "seguro", e["event_ticker"], e["title"], n, round(neto, 4)))
        if all(0 < a < 1 for a in si):
            neto = 1 - sum(si) - sum(com_kalshi(a) for a in si)
            if neto > 0:
                filas.append(("kalshi", "todo-SI", "revisar exhaustividad", e["event_ticker"], e["title"], n,
                              round(neto, 4)))
    for e in ev_p:
        if not e.get("negRisk"):
            continue
        ms = [m for m in e["markets"] if m["active"] and not m["closed"] and m["enableOrderBook"]]
        n = len(ms)
        if n < 2 or any(m["bestAsk"] is None for m in ms):
            continue
        si = [float(m["bestAsk"]) for m in ms]
        no = [1 - float(m["bestBid"] or 0) for m in ms]
        if sum(no) < n - 1:
            filas.append(("polymarket", "todo-NO", "seguro (verificar libro)", e["slug"], e["title"], n,
                          round(n - 1 - sum(no), 4)))
        if sum(si) < 1:
            tipo = "NO exhaustivo (aumentado)" if e.get("negRiskAugmented") else "seguro (verificar libro)"
            filas.append(("polymarket", "todo-SI", tipo, e["slug"], e["title"], n, round(1 - sum(si), 4)))
    return sorted(filas, key=lambda f: -f[-1])


def verificar_poly(e, lado, tamanos=(10, 50, 200, 1000)):
    """Ganancia bruta en USD recorriendo el libro real para comprar `q` juegos completos."""
    ms = [m for m in e["markets"] if m["active"] and not m["closed"] and m["enableOrderBook"]]
    idx = 0 if lado == "todo-SI" else 1
    libros = [asks_clob(json.loads(m["clobTokenIds"])[idx]) for m in ms]
    pago = 1 if lado == "todo-SI" else len(ms) - 1
    out = {}
    for q in tamanos:
        cs = [costo_llenado(b, q) for b in libros]
        out[q] = None if None in cs else round(q * pago - sum(cs), 2)
    return out


# ---------------------------------------------------------------- deportes cruzados
def indice_poly(ev_p):
    idx = {}
    for e in ev_p:
        m = re.match(r"^[a-z0-9]+-([a-z0-9]+)-([a-z0-9]+)-(\d{4}-\d{2}-\d{2})$", e.get("slug") or "")
        if not m:
            continue
        ml = [x for x in e["markets"] if x.get("sportsMarketType") == "moneyline" and x["active"] and not x["closed"]]
        if len(ml) != 1:
            continue
        a, b, fecha = m.groups()
        idx[(fecha, a + b)] = idx[(fecha, b + a)] = (e["slug"], a, b, ml[0])
    return idx


def parejas(ev_k, ev_p):
    idx = indice_poly(ev_p)
    out = []
    for e in ev_k:
        if e["series_ticker"] not in SERIES_JUEGO:
            continue
        m = re.match(r"^[A-Z0-9]+-(\d\d)([A-Z]{3})(\d\d)([A-Z0-9]+)$", e["event_ticker"])
        if not m:
            continue
        fecha = f"20{m.group(1)}-{MES[m.group(2)]:02d}-{m.group(3)}"
        c = idx.get((fecha, m.group(4).lower()))
        if not c:
            continue
        slug, a, b, pm = c
        cods = {x["ticker"].split("-")[-1].lower() for x in e["markets"]}
        if cods != {a, b}:
            continue  # empate posible o abreviaturas que no cuadran
        out.append({"kalshi": e["event_ticker"], "serie": e["series_ticker"], "titulo": e["title"],
                    "poly_slug": slug, "poly_id": pm["id"], "a": a, "b": b, "outcomes": json.loads(pm["outcomes"]),
                    "tokens": json.loads(pm["clobTokenIds"])})
    return out


def oportunidades(pares, mk: dict, mp: dict):
    """mk: ticker Kalshi → mercado; mp: token Polymarket → (mejor ask, tamaño). Filas por dirección."""
    filas = []
    for par in pares:
        libro = [mp.get(t) for t in par["tokens"]]
        ka = {t: mk.get(f"{par['kalshi']}-{t.upper()}") for t in (par["a"], par["b"])}
        if None in libro or None in ka.values():
            continue
        if any(x.get("status") != "active" for x in ka.values()):
            continue
        pask = [libro[0][0], libro[1][0]]  # ask real del libro de cada resultado (orden del slug)
        for t, o, i in ((par["a"], par["b"], 1), (par["b"], par["a"], 0)):
            # equipo t en Kalshi (SÍ de t o NO del rival, lo más barato) + el rival en Polymarket
            cand = [(float(ka[t]["yes_ask_dollars"]), float(ka[t].get("yes_ask_size_fp") or 0), "SI"),
                    (float(ka[o]["no_ask_dollars"]), float(ka[o].get("yes_bid_size_fp") or 0), "NO-rival")]
            pk, tam, via = min(cand)
            k_ticker = f"{par['kalshi']}-{(t if via == 'SI' else o).upper()}"
            pp = pask[i]
            if not (0 < pk < 1 and 0 < pp < 1):
                continue
            bruto = 1 - pk - pp
            neto = bruto - com_kalshi(pk) - com_poly(pp)
            filas.append({"serie": par["serie"], "partido": par["titulo"], "kalshi": f"{t.upper()} {via} @{pk:.2f}",
                          "poly": f"{par['outcomes'][i]} @{pp:.3f}", "bruto": round(bruto, 4),
                          "neto": round(neto, 4), "tam_kalshi": tam, "tam_poly": libro[i][1],
                          "poly_slug": par["poly_slug"], "_k": (k_ticker, via), "_tok": par["tokens"][i]})
    return sorted(filas, key=lambda f: -f["neto"])


def foto(pares):
    """Pide las dos plataformas casi al mismo tiempo (segundos)."""
    mk = {}
    for s in sorted({p["serie"] for p in pares}):
        cur = None
        while True:
            q = {"series_ticker": s, "status": "open", "limit": 1000}
            if cur:
                q["cursor"] = cur
            d = _get(f"{KALSHI}/markets", q)
            mk.update({m["ticker"]: m for m in d["markets"]})
            cur = d.get("cursor")
            if not cur or not d["markets"]:
                break
    # Ojo: los precios de gamma (bestBid/bestAsk) llegan con minutos de atraso en partidos en vivo;
    # se usa el libro de órdenes real del CLOB.
    mp = {}
    toks = [t for p in pares for t in p["tokens"]]
    for i in range(0, len(toks), 100):
        r = S.post(f"{CLOB}/books", json=[{"token_id": t} for t in toks[i:i + 100]], timeout=60)
        r.raise_for_status()
        for b in r.json():
            asks = sorted((float(a["price"]), float(a["size"])) for a in b.get("asks", []))
            if asks:
                mp[b["asset_id"]] = asks[0]
    return mk, mp


def confirmar(f):
    """Vuelve a pedir los dos libros de órdenes (endpoints por mercado, sin caché) y recalcula."""
    ticker, via = f["_k"]
    ob = _get(f"{KALSHI}/markets/{ticker}/orderbook", {"depth": 5})["orderbook_fp"]
    contra = ob.get("no_dollars" if via == "SI" else "yes_dollars") or []
    if not contra:
        return None
    pk = 1 - max(float(x[0]) for x in contra)   # ask = 1 − mejor oferta del lado contrario
    b = _get(f"{CLOB}/book", {"token_id": f["_tok"]})
    asks = sorted(float(a["price"]) for a in b.get("asks", []))
    if not asks:
        return None
    pp = asks[0]
    return round(1 - pk - pp - com_kalshi(pk) - com_poly(pp), 4)


# ---------------------------------------------------------------- CLI
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("modo", choices=["intra", "deportes", "monitor"])
    ap.add_argument("--minutos", type=float, default=15)
    ap.add_argument("--cada", type=float, default=20)
    a = ap.parse_args()
    DATOS.mkdir(parents=True, exist_ok=True)

    if a.modo == "intra":
        ev_k, ev_p = eventos_kalshi(), eventos_poly()
        filas = intra(ev_k, ev_p)
        print(f"Kalshi {len(ev_k)} eventos, Polymarket {len(ev_p)} eventos → {len(filas)} sumas < 1")
        seguros = [f for f in filas if f[2].startswith("seguro")]
        print(f"De esas, sin depender de exhaustividad: {len(seguros)}")
        porslug = {e["slug"]: e for e in ev_p}
        for f in seguros[:15]:
            extra = verificar_poly(porslug[f[3]], f[1]) if f[0] == "polymarket" else ""
            print(f, extra)
        with open(DATOS / "intra.csv", "w", newline="") as fh:
            csv.writer(fh).writerows([("plataforma", "tipo", "estado", "id", "titulo", "n", "margen_top")] + filas)
        return

    print("Descargando partidos abiertos…")
    ev_k = [e for s in SERIES_JUEGO for e in eventos_kalshi(s)]
    ev_p = eventos_poly()
    pares = parejas(ev_k, ev_p)
    print(f"Partidos emparejados Kalshi↔Polymarket: {len(pares)}")
    if a.modo == "deportes":
        for f in oportunidades(pares, *foto(pares))[:20]:
            print(f)
        return

    ruta = DATOS / "monitor_deportes.csv"
    nuevo = not ruta.exists()
    with open(ruta, "a", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["hora_utc", "serie", "partido", "kalshi", "poly", "bruto", "neto",
                                           "tam_kalshi", "tam_poly", "poly_slug", "neto_confirmado"],
                           extrasaction="ignore")
        if nuevo:
            w.writeheader()
        fin = time.time() + a.minutos * 60
        ronda = 0
        while time.time() < fin:
            t0 = time.time()
            hora = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
            try:
                filas = oportunidades(pares, *foto(pares))
            except (RuntimeError, requests.RequestException) as ex:
                print(f"{hora} ronda saltada: {ex}", flush=True)
                time.sleep(30)
                continue
            pos = [f for f in filas if f["neto"] > 0]
            for f in pos:
                try:
                    f["neto_confirmado"] = confirmar(f)
                except (RuntimeError, requests.RequestException):
                    f["neto_confirmado"] = None
            for f in filas:
                if f["bruto"] > 0:
                    w.writerow({"hora_utc": hora, **f})
            fh.flush()
            ronda += 1
            print(f"{hora} ronda {ronda}: {len(filas)} direcciones, brutas>0: "
                  f"{sum(f['bruto'] > 0 for f in filas)}, netas>0: {len(pos)} "
                  f"(foto en {time.time() - t0:.1f}s)" + "".join(f"\n     {f['partido']}: K {f['kalshi']} + PM {f['poly']} neto {f['neto']:+.3f}"
                          f" → confirmado {f['neto_confirmado']}" for f in pos), flush=True)
            time.sleep(max(0, a.cada - (time.time() - t0)))


if __name__ == "__main__":
    main()
