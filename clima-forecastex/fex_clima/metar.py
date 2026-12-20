"""Observaciones METAR de los aeropuertos de cada contrato (archivo del Iowa Environmental Mesonet).

El METAR rutinario sale a los :51-:56 de cada hora y llega en minutos; el valor RTMA de la
hora en punto se publica ~45 min después de esa hora. El METAR de las H:51 anticipa así el
valor RTMA de las H+1:00 casi una hora antes de que ForecastEx lo publique.

La temperatura se toma del grupo T de las observaciones (décimas de °C) cuando existe.
"""
from __future__ import annotations

import bisect
import csv
import io
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

from .ciudades import CONTRATOS

UTC = timezone.utc
CACHE = Path(__file__).resolve().parent.parent / "datos" / "metar"
URL = "https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py"
DEMORA = timedelta(minutes=5)  # tiempo hasta que un METAR está disponible
T_GRUPO = re.compile(r"\bT([01])(\d{3})([01])(\d{3})\b")

AEROPUERTO = {ciudad: codigo for codigo, ciudad in CONTRATOS.items()}


def _temp_f(tmpf: str, texto: str) -> float | None:
    m = T_GRUPO.search(texto or "")
    if m:
        c = int(m.group(2)) / 10 * (-1 if m.group(1) == "1" else 1)
        return c * 9 / 5 + 32
    try:
        return float(tmpf)
    except ValueError:
        return None


def _parse(texto: str) -> dict[str, list[tuple[datetime, float]]]:
    out: dict[str, list[tuple[datetime, float]]] = {}
    for f in csv.DictReader(io.StringIO(texto)):
        t = _temp_f(f.get("tmpf", ""), f.get("metar", ""))
        if t is None:
            continue
        v = datetime.strptime(f["valid"], "%Y-%m-%d %H:%M").replace(tzinfo=UTC)
        out.setdefault(f["station"], []).append((v, t))
    for v in out.values():
        v.sort()
    return out


def bajar(ini: date, fin: date, estaciones: list[str], usar_cache: bool = True) -> dict[str, list[tuple[datetime, float]]]:
    archivo = CACHE / f"metar_{ini:%Y%m%d}_{fin:%Y%m%d}.csv"
    if usar_cache and archivo.exists():
        return _parse(archivo.read_text())
    params = [
        ("data", "tmpf"), ("data", "metar"), ("tz", "Etc/UTC"), ("format", "onlycomma"),
        ("latlon", "no"), ("missing", "empty"), ("trace", "empty"), ("direct", "no"),
        ("report_type", "3"), ("report_type", "4"),
        ("year1", ini.year), ("month1", ini.month), ("day1", ini.day),
        ("year2", fin.year), ("month2", fin.month), ("day2", fin.day),
    ] + [("station", s) for s in estaciones]
    r = requests.get(URL, params=params, timeout=300)
    r.raise_for_status()
    if usar_cache:
        CACHE.mkdir(parents=True, exist_ok=True)
        archivo.write_text(r.text)
    return _parse(r.text)


class Serie:
    """Serie METAR de una estación con búsqueda de «lo disponible en el instante t»."""

    def __init__(self, datos: list[tuple[datetime, float]]):
        self.t = [v for v, _ in datos]
        self.x = [x for _, x in datos]

    def ultimo_antes(self, limite: datetime, desde: datetime) -> tuple[datetime, float] | None:
        i = bisect.bisect_right(self.t, limite) - 1
        if i >= 0 and self.t[i] >= desde:
            return self.t[i], self.x[i]
        return None

    def estimacion_hora(self, hora: datetime, ahora: datetime) -> float | None:
        """METAR más reciente en los 20 min previos a `hora`, si ya estaba disponible en `ahora`."""
        limite = min(hora, ahora - DEMORA)
        r = self.ultimo_antes(limite, hora - timedelta(minutes=20))
        return r[1] if r else None


def series_ciudades(ini: date, fin: date, usar_cache: bool = True) -> dict[str, "Serie"]:
    """Serie METAR del aeropuerto de cada ciudad con contrato, entre dos fechas (UTC)."""
    datos = bajar(ini, fin, sorted(AEROPUERTO.values()), usar_cache=usar_cache)
    return {c: Serie(datos[cod]) for c, cod in AEROPUERTO.items() if cod in datos}
