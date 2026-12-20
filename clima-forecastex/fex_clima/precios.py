"""Operaciones ejecutadas en ForecastEx (archivos públicos pairs_AAAAMMDD.csv).

Cada fila es un «par»: alguien compró SÍ a yes_price y otro compró NO a no_price
(suman $1). En ese instante ambos lados estaban disponibles a esos precios.
El archivo de un día de negociación arranca a las 16:15 hora de Chicago del día anterior
y se actualiza casi en tiempo real.
"""
from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

from .ciudades import CONTRATOS

BASE = "https://forecastex-public-data.s3.amazonaws.com/pairs"
CACHE = Path(__file__).resolve().parent.parent / "datos" / "pairs"
PATRON = re.compile(r"^UH([A-Z]{3})_(\d{2})(\d{2})(\d{2})_(-?\d+)$")


@dataclass
class Operacion:
    contrato: str
    ciudad: str
    fecha: date  # fecha del contrato (día local de la ciudad)
    umbral: int
    precio_si: float
    precio_no: float
    cantidad: int
    hora_utc: datetime


def _texto(dia: date) -> str | None:
    archivo = CACHE / f"pairs_{dia:%Y%m%d}.csv"
    if archivo.exists():
        return archivo.read_text()
    r = requests.get(f"{BASE}/pairs_{dia:%Y%m%d}.csv", timeout=120)
    if r.status_code != 200:
        return None
    if dia <= date.today() - timedelta(days=2):
        CACHE.mkdir(parents=True, exist_ok=True)
        archivo.write_text(r.text)
    return r.text


def operaciones(dia: date) -> list[Operacion]:
    """Operaciones de contratos de máxima diaria del día de negociación `dia`."""
    txt = _texto(dia)
    if not txt:
        return []
    out = []
    for f in csv.DictReader(io.StringIO(txt)):
        m = PATRON.match(f["event_contract"])
        if not m or m.group(1) not in CONTRATOS:
            continue
        mm, dd, aa = int(m.group(2)), int(m.group(3)), int(m.group(4))
        hora = datetime.fromisoformat(re.sub(r"(\.\d{6})\d+", r"\1", f["pair_time"]))
        out.append(
            Operacion(
                contrato=f["event_contract"],
                ciudad=CONTRATOS[m.group(1)],
                fecha=date(2000 + aa, mm, dd),
                umbral=int(m.group(5)),
                precio_si=float(f["yes_price"]),
                precio_no=float(f["no_price"]),
                cantidad=int(f["quantity"]),
                hora_utc=hora.astimezone(timezone.utc),
            )
        )
    return out
