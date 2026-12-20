"""Pronóstico de la máxima liquidable y probabilidad de cada umbral.

Valor de resolución R = redondear(máx. de las temperaturas horarias RTMA del día local).
Modelo: la parte aún desconocida del día, Y, sigue una normal
    Y ~ N(f_w + sesgo_ciudad, s),  s = sqrt(s0² + (k·σ_nbm)²)
y R = redondear(max(o, Y)), donde o es la máxima ya observada (si la hay).
f_w es la máxima pronosticada para las horas que faltan después de sumar a cada hora
w·Δ, con Δ = desvío medio (observado RTMA − pronóstico NBH) de las últimas horas ya
observadas que la misma corrida pronosticaba. w se ajusta con los datos.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from .fex import Hora, redondear
from .nbm import Boletin

UTC = timezone.utc
DEMORA_NBM = timedelta(minutes=85)  # el boletín de la corrida HH sale ~HH:20-HH:25 + 1 h
# Decisión intradía: 2 h 50 min tras la corrida, cuando ya se publicaron las horas +1 y +2
# del RTMA y se puede medir el desvío de esa misma corrida.
DECISION_NBH = timedelta(hours=2, minutes=50)
HORAS_DELTA = 3


def horas_utc_del_dia(fecha: date, tz_nombre: str) -> list[datetime]:
    tz = ZoneInfo(tz_nombre)
    ini = datetime.combine(fecha, time(0), tzinfo=tz).astimezone(UTC)
    fin = datetime.combine(fecha + timedelta(days=1), time(0), tzinfo=tz).astimezone(UTC)
    out, h = [], ini
    while h < fin:
        out.append(h)
        h += timedelta(hours=1)
    return out


@dataclass
class Pronostico:
    f: float | None  # máxima pronosticada para las horas que faltan (sin corregir)
    sd: float  # desviación del NBM en la hora de la máxima
    o: float | None  # máxima ya observada (sin redondear)
    horas_obs: int
    horas_pron: int
    resto: tuple[tuple[float, float], ...] = ()  # (TMP, TSD) de cada hora que falta
    delta: float = 0.0  # desvío observado − pronóstico en las últimas horas

    def f_w(self, w: float) -> float | None:
        if not self.resto or w == 0 or self.delta == 0:
            return self.f
        return max(t for t, _ in self.resto) + w * self.delta


def pronostico_nbs(nbs: Boletin, fecha: date, tz_nombre: str) -> Pronostico:
    """Pronóstico del día anterior: TMP cada 3 h dentro del día y la TXN diurna."""
    tz = ZoneInfo(tz_nombre)
    horas = set(horas_utc_del_dia(fecha, tz_nombre))
    cand: list[tuple[float, float]] = []
    for v, (t, sd) in nbs.tmp.items():
        if v in horas:
            cand.append((t, sd or 2))
    for v, (x, sd) in nbs.txn.items():
        loc = v.astimezone(tz)
        if loc.date() == fecha and 15 <= loc.hour <= 23:  # TXN de máxima (período diurno)
            cand.append((x, sd or 2))
    if not cand:
        return Pronostico(None, 2, None, 0, 0)
    f, sd = max(cand)
    return Pronostico(float(f), float(sd), None, 0, len(cand))


def pronostico_nbh(
    nbh: Boletin, obs: list[Hora], fecha: date, tz_nombre: str, decision_utc: datetime
) -> Pronostico:
    """Pronóstico intradía: máxima observada hasta la decisión + NBH horario para el resto."""
    horas = horas_utc_del_dia(fecha, tz_nombre)
    del_dia = set(horas)
    vistas = {
        h.hora_local.astimezone(UTC): h.temp_f
        for h in obs
        if h.publicada_utc is not None
        and h.publicada_utc <= decision_utc
        and h.hora_local.astimezone(UTC) in del_dia
    }
    o = max(vistas.values()) if vistas else None
    cand = [(nbh.tmp[h][0], nbh.tmp[h][1] or 2) for h in horas if h not in vistas and h in nbh.tmp]
    # Desvío de esta misma corrida en las últimas horas observadas (de este día o del anterior).
    todas = {h.hora_local.astimezone(UTC): h.temp_f for h in obs if h.publicada_utc and h.publicada_utc <= decision_utc}
    comunes = sorted(h for h in todas if h in nbh.tmp)[-HORAS_DELTA:]
    delta = sum(todas[h] - nbh.tmp[h][0] for h in comunes) / len(comunes) if comunes else 0.0
    if not cand:
        return Pronostico(None, 1, o, len(vistas), 0)
    f, sd = max(cand)
    return Pronostico(float(f), float(sd), o, len(vistas), len(cand), tuple(cand), delta)


def _phi(z: float) -> float:
    return 0.5 * (1 + math.erf(z / math.sqrt(2)))


@dataclass
class Calibracion:
    sesgo_global: float = 0.0
    sesgo_ciudad: dict[str, float] | None = None
    s0: float = 1.5
    k: float = 0.5
    platt_a: float = 1.0  # recalibración final: p' = σ(a·logit(p) + c)
    platt_c: float = 0.0
    w: float = 0.0  # peso del desvío observado − pronóstico

    def mu(self, ciudad: str, p: Pronostico) -> float:
        b = (self.sesgo_ciudad or {}).get(ciudad, self.sesgo_global)
        return p.f_w(self.w) + b

    def s(self, p: Pronostico) -> float:
        return math.sqrt(self.s0**2 + (self.k * p.sd) ** 2)


def prob_mayor(ciudad: str, p: Pronostico, cal: Calibracion, umbral: int) -> float:
    """P(R > umbral), regla del contrato «Daily Temp» (estrictamente mayor)."""
    if p.o is not None and redondear(p.o) > umbral:
        return 1.0
    if p.f is None:
        return 0.0 if p.o is not None else float("nan")
    pr = 1 - _phi((umbral + 0.5 - cal.mu(ciudad, p)) / cal.s(p))
    return _platt(pr, cal.platt_a, cal.platt_c)


def _platt(pr: float, a: float, c: float) -> float:
    pr = min(max(pr, 1e-4), 1 - 1e-4)
    z = a * math.log(pr / (1 - pr)) + c
    return 1 / (1 + math.exp(-z))


def prob_mayor_igual(ciudad: str, p: Pronostico, cal: Calibracion, umbral: int) -> float:
    """P(R ≥ umbral), regla del contrato «Daily Temperature Extreme»."""
    return prob_mayor(ciudad, p, cal, umbral - 1)


def log_verosimilitud(ciudad: str, p: Pronostico, cal: Calibracion, real: int) -> float:
    """Probabilidad de observar exactamente R = real (con censura por la máxima observada)."""
    if p.f is None:
        return 0.0
    mu, s = cal.mu(ciudad, p), cal.s(p)
    hi = _phi((real + 0.5 - mu) / s)
    if p.o is not None and redondear(p.o) == real:
        pr = hi
    elif p.o is not None and redondear(p.o) > real:
        return 0.0  # inconsistente: se descarta
    else:
        pr = hi - _phi((real - 0.5 - mu) / s)
    return math.log(max(pr, 1e-6))


def _ll_np(f, sd, real, censurada, b, s0, k):
    """Log-verosimilitud por muestra (vectorizada; b, s0 y k pueden ser mallas que se difunden)."""
    import numpy as np

    s = np.sqrt(s0**2 + (k * sd) ** 2)
    mu = f + b
    hi = _phi_np((real + 0.5 - mu) / s)
    lo = np.where(censurada, 0.0, _phi_np((real - 0.5 - mu) / s))
    return np.log(np.maximum(hi - lo, 1e-6))


def ajustar(muestras: list[tuple[str, Pronostico, int]], tau: float = 1.0, iteraciones: int = 4) -> Calibracion:
    """Ajusta para cada peso w del desvío y se queda con el de mayor verosimilitud."""
    con_delta = any(p.delta for _, p, _ in muestras)
    mejor, mejor_ll = None, -math.inf
    for w in ((0.0, 0.25, 0.5, 0.75, 1.0) if con_delta else (0.0,)):
        cal, ll = _ajustar_w(muestras, w, tau, iteraciones)
        if ll > mejor_ll:
            mejor, mejor_ll = cal, ll
    return mejor or Calibracion()


def _ajustar_w(muestras, w, tau, iteraciones):
    """Máxima verosimilitud conjunta de sesgo y dispersión, respetando la censura.

    Los días en que la máxima final coincide con lo ya observado solo dicen que el resto
    del día no la superó; ignorarlos sesga hacia arriba el sesgo estimado. El sesgo de
    cada ciudad se encoge hacia el global con un prior normal de desviación `tau` °F.
    """
    import numpy as np

    validas = [
        (c, p, real)
        for c, p, real in muestras
        if p.f is not None and not (p.o is not None and redondear(p.o) > real)
    ]
    if not validas:
        return Calibracion(), -math.inf
    ciudad = np.array([c for c, _, _ in validas])
    f = np.array([p.f_w(w) for _, p, _ in validas])
    sd = np.array([p.sd for _, p, _ in validas])
    real = np.array([r for _, _, r in validas], dtype=float)
    cens = np.array([p.o is not None and redondear(p.o) == r for _, p, r in validas])

    malla_b = np.arange(-6, 6.01, 0.05)
    s0g, kg = np.meshgrid(np.arange(0.3, 4.01, 0.05), np.arange(0.0, 2.01, 0.05), indexing="ij")
    s0, k, bg = 1.5, 0.5, 0.0
    bc = {c: 0.0 for c in set(ciudad)}
    for _ in range(iteraciones):
        # 1) sesgo global con las ciudades en su desvío actual
        desv = np.array([bc[c] - bg for c in ciudad])
        ll = _ll_np(f[None] + desv[None], sd[None], real[None], cens[None], malla_b[:, None], s0, k).sum(-1)
        bg = float(malla_b[np.argmax(ll)])
        # 2) sesgo de cada ciudad, con prior centrado en el global
        for c in bc:
            m = ciudad == c
            ll = _ll_np(f[m][None], sd[m][None], real[m][None], cens[m][None], malla_b[:, None], s0, k).sum(-1)
            ll -= (malla_b - bg) ** 2 / (2 * tau**2)
            bc[c] = float(malla_b[np.argmax(ll)])
        # 3) dispersión
        b = np.array([bc[c] for c in ciudad])
        ll = _ll_np(f, sd, real, cens, b, s0g[..., None], kg[..., None]).sum(-1)
        i, j = np.unravel_index(np.argmax(ll), ll.shape)
        s0, k = float(s0g[i, j]), float(kg[i, j])
        ll_total = float(ll[i, j])
    return Calibracion(bg, bc, s0, k, w=w), ll_total


def _phi_np(z):
    """CDF normal vectorizada (aproximación de Abramowitz-Stegun 7.1.26, error < 1,5e-7)."""
    import numpy as np

    x = np.abs(z) / math.sqrt(2)
    t = 1 / (1 + 0.3275911 * x)
    poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
    erf = 1 - poly * np.exp(-x * x)
    return 0.5 * (1 + np.sign(z) * erf)


def ajustar_platt(muestras: list[tuple[str, Pronostico, int]], cal: Calibracion) -> Calibracion:
    """Regresión logística de los resultados sobre logit(p) en los umbrales cercanos (Newton)."""
    import numpy as np

    base = Calibracion(cal.sesgo_global, cal.sesgo_ciudad, cal.s0, cal.k, w=cal.w)
    x, y = [], []
    for c, p, real in muestras:
        if p.f is None:
            continue
        centro = round(base.mu(c, p))
        for u in range(centro - 5, centro + 6):
            if p.o is not None and redondear(p.o) > u:
                continue  # resultado ya conocido: no aporta a la recalibración
            pr = min(max(prob_mayor(c, p, base, u), 1e-4), 1 - 1e-4)
            x.append(math.log(pr / (1 - pr)))
            y.append(1.0 if real > u else 0.0)
    if len(x) < 50:
        return base
    X = np.column_stack([np.array(x), np.ones(len(x))])
    Y = np.array(y)
    w = np.array([1.0, 0.0])
    for _ in range(25):
        q = 1 / (1 + np.exp(-X @ w))
        g = X.T @ (Y - q)
        H = (X * (q * (1 - q))[:, None]).T @ X + 1e-6 * np.eye(2)
        w = w + np.linalg.solve(H, g)
    base.platt_a, base.platt_c = float(w[0]), float(w[1])
    return base


def ajustar_completo(muestras: list[tuple[str, Pronostico, int]]) -> Calibracion:
    return ajustar_platt(muestras, ajustar(muestras))
