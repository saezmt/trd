"""Datos públicos de liquidación de ForecastEx (bucket S3 forecastex-public-data).

Por ciudad y fecha hay dos CSV:
  fex_hourly_temperatures_<ciudad>_<AAAAMMDD>.csv  valores horarios RTMA y hora de publicación
  fex_daily_temperatures_<ciudad>_<AAAAMMDD>.csv   valor de resolución diario (máx. y mín.)
"""
from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

BASE = "https://forecastex-public-data.s3.amazonaws.com"
PREFIJO = "supplemental_data/weather"


def kelvin_a_f(k: float) -> float:
    return (k - 273.15) * 9 / 5 + 32


def redondear(x: float) -> int:
    """Redondeo medio lejos de cero, como dice el reglamento del contrato."""
    import math

    return int(math.floor(abs(x) + 0.5)) * (1 if x >= 0 else -1)


def fechas_disponibles(ciudad: str, tipo: str = "daily") -> list[date]:
    url = f"{BASE}/?list-type=2&prefix={PREFIJO}/{ciudad}/"
    claves: list[str] = []
    token = None
    while True:
        u = url + (f"&continuation-token={requests.utils.quote(token)}" if token else "")
        r = requests.get(u, timeout=60)
        r.raise_for_status()
        claves += re.findall(r"<Key>(.*?)</Key>", r.text)
        m = re.search(r"<NextContinuationToken>(.*?)</NextContinuationToken>", r.text)
        if not m:
            break
        token = m.group(1)
    patron = re.compile(rf"fex_{tipo}_temperatures_{ciudad}_(\d{{8}})\.csv$")
    fechas = []
    for c in claves:
        m = patron.search(c)
        if m:
            fechas.append(datetime.strptime(m.group(1), "%Y%m%d").date())
    return sorted(fechas)


CACHE = Path(__file__).resolve().parent.parent / "datos" / "fex"


def _bajar(ciudad: str, tipo: str, fecha: date) -> list[list[str]] | None:
    nombre = f"fex_{tipo}_temperatures_{ciudad}_{fecha:%Y%m%d}.csv"
    archivo = CACHE / ciudad / nombre
    if archivo.exists():
        texto = archivo.read_text()
    else:
        r = requests.get(f"{BASE}/{PREFIJO}/{ciudad}/{nombre}", timeout=60)
        if r.status_code != 200:
            return None
        texto = r.text
        # Solo se guarda lo que ya es definitivo (días con al menos 2 días de antigüedad).
        if fecha <= date.today() - timedelta(days=2):
            archivo.parent.mkdir(parents=True, exist_ok=True)
            archivo.write_text(texto)
    return list(csv.reader(io.StringIO(texto)))


def maxima_resuelta(ciudad: str, fecha: date) -> int | None:
    filas = _bajar(ciudad, "daily", fecha)
    if not filas:
        return None
    for f in filas:
        if f and f[0].strip().lower() == "daily high temperature" and f[1].strip():
            return int(f[1])
    return None


@dataclass
class Hora:
    hora_local: datetime  # hora de validez (en punto), con zona
    temp_f: float  # sin redondear
    publicada_utc: datetime | None


def _parse_hora(txt: str, fecha: date, tz: ZoneInfo) -> datetime | None:
    txt = txt.strip()
    m = re.match(r"(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\s*([AP]M)", txt)
    if not m:
        return None
    h, mi, s, ap = int(m.group(1)), int(m.group(2)), int(m.group(3) or 0), m.group(4)
    h = h % 12 + (12 if ap == "PM" else 0)
    return datetime.combine(fecha, time(h, mi, s), tzinfo=tz)


def horas_observadas(ciudad: str, fecha: date, tz_nombre: str) -> list[Hora]:
    """Valores horarios publicados hasta ahora para la fecha local (puede estar incompleta)."""
    tz = ZoneInfo(tz_nombre)
    filas = _bajar(ciudad, "hourly", fecha)
    if not filas:
        return []
    out: list[Hora] = []
    vistos: dict[str, int] = {}
    for f in filas:
        if len(f) < 4 or not f[2].strip():
            continue
        valida = _parse_hora(f[0], fecha, tz)
        if valida is None:
            continue
        # Día de cambio de hora: la 1:00 aparece dos veces; la segunda es la hora estándar.
        clave = f[0]
        vistos[clave] = vistos.get(clave, 0) + 1
        if vistos[clave] == 2:
            valida = valida.replace(fold=1)
        pub = _parse_hora(f[3], fecha, tz)
        if pub is not None and pub < valida:  # publicada pasada la medianoche
            pub = pub + timedelta(days=1)
        out.append(
            Hora(
                hora_local=valida,
                temp_f=kelvin_a_f(float(f[2])),
                publicada_utc=pub.astimezone(ZoneInfo("UTC")) if pub else None,
            )
        )
    return out
