"""Boletines de texto del National Blend of Models (NOAA), archivados en el bucket S3 noaa-nbm-grib2-pds.

NBH: horario, horas +1 a +25 desde la corrida (TMP y su desviación TSD).
NBS: cada 3 horas hasta +72 h (TMP/TSD y TXN/XND: máxima/mínima y su desviación).

Cada archivo pesa ~28 MB y trae miles de estaciones: se lee en streaming y solo se
guardan los bloques de las estaciones pedidas.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

BASE = "https://noaa-nbm-grib2-pds.s3.amazonaws.com"
CACHE = Path(__file__).resolve().parent.parent / "datos" / "nbm"
UTC = timezone.utc


@dataclass
class Boletin:
    estacion: str
    tipo: str  # "nbh" o "nbs"
    corrida: datetime  # UTC
    tmp: dict[datetime, tuple[int, int | None]] = field(default_factory=dict)  # valida -> (TMP, TSD)
    txn: dict[datetime, tuple[int, int | None]] = field(default_factory=dict)  # valida -> (TXN, XND)

    def a_json(self) -> dict:
        return {
            "estacion": self.estacion,
            "tipo": self.tipo,
            "corrida": self.corrida.isoformat(),
            "tmp": {k.isoformat(): v for k, v in self.tmp.items()},
            "txn": {k.isoformat(): v for k, v in self.txn.items()},
        }

    @classmethod
    def de_json(cls, d: dict) -> "Boletin":
        b = cls(d["estacion"], d["tipo"], datetime.fromisoformat(d["corrida"]))
        b.tmp = {datetime.fromisoformat(k): tuple(v) for k, v in d["tmp"].items()}
        b.txn = {datetime.fromisoformat(k): tuple(v) for k, v in d["txn"].items()}
        return b


def _columnas(linea: str, n: int) -> list[str]:
    """Los valores van en columnas de 3 caracteres a partir del carácter 5."""
    cuerpo = linea[5:].ljust(3 * n)
    return [cuerpo[3 * i : 3 * i + 3].strip() for i in range(n)]


def _num(s: str) -> int | None:
    try:
        return int(s)
    except ValueError:
        return None


def _parse_bloque(lineas: list[str], tipo: str) -> Boletin | None:
    m = re.match(r"\s*(\S+)\s+NBM\s+(NB[HS])\s+GUIDANCE\s+(\d\d/\d\d/\d{4})\s+(\d{4}) UTC", lineas[0])
    if not m:
        return None
    corrida = datetime.strptime(f"{m.group(3)} {m.group(4)}", "%m/%d/%Y %H%M").replace(tzinfo=UTC)
    b = Boletin(m.group(1), tipo, corrida)
    filas = {}
    for ln in lineas[1:]:
        etiqueta = ln[:5].strip()
        if etiqueta and etiqueta not in filas:
            filas[etiqueta] = ln
    if "UTC" not in filas:
        return None
    n = len(filas["UTC"][5:].split())
    if tipo == "nbs" and "FHR" in filas:
        horas = [_num(x) for x in _columnas(filas["FHR"], n)]
        validas = [corrida + timedelta(hours=h) if h is not None else None for h in horas]
    else:  # NBH: +1, +2, ... consecutivas
        validas = [corrida + timedelta(hours=i + 1) for i in range(n)]
    tmp = _columnas(filas.get("TMP", ""), n)
    tsd = _columnas(filas.get("TSD", ""), n)
    txn = _columnas(filas.get("TXN", ""), n)
    xnd = _columnas(filas.get("XND", ""), n)
    for i, v in enumerate(validas):
        if v is None:
            continue
        t = _num(tmp[i])
        if t is not None:
            b.tmp[v] = (t, _num(tsd[i]))
        x = _num(txn[i]) if txn else None
        if x is not None:
            b.txn[v] = (x, _num(xnd[i]))
    return b


def url_boletin(corrida: datetime, tipo: str) -> str:
    return f"{BASE}/blend.{corrida:%Y%m%d}/{corrida:%H}/text/blend_{tipo}tx.t{corrida:%H}z"


def existe(corrida: datetime, tipo: str) -> bool:
    r = requests.head(url_boletin(corrida, tipo), timeout=30)
    return r.status_code == 200


def bajar(corrida: datetime, tipo: str, estaciones: set[str], usar_cache: bool = True) -> dict[str, Boletin]:
    """Descarga un boletín y devuelve {estación: Boletin} solo para las estaciones pedidas."""
    archivo = CACHE / f"{tipo}_{corrida:%Y%m%d%H}.json"
    if usar_cache and archivo.exists():
        datos = json.loads(archivo.read_text())
        if estaciones <= set(datos):
            return {k: Boletin.de_json(v) for k, v in datos.items() if k in estaciones}

    r = requests.get(url_boletin(corrida, tipo), stream=True, timeout=300)
    r.raise_for_status()
    r.encoding = "latin-1"  # S3 no declara la codificación: sin esto iter_lines entrega bytes
    out: dict[str, Boletin] = {}
    bloque: list[str] | None = None
    for raw in r.iter_lines(decode_unicode=True):
        ln = raw or ""
        if "GUIDANCE" in ln and " NBM " in ln:
            if bloque:
                b = _parse_bloque(bloque, tipo)
                if b:
                    out[b.estacion] = b
            est = ln.split()[0]
            bloque = [ln] if est in estaciones else None
        elif bloque is not None:
            bloque.append(ln)
    if bloque:
        b = _parse_bloque(bloque, tipo)
        if b:
            out[b.estacion] = b
    r.close()

    CACHE.mkdir(parents=True, exist_ok=True)
    archivo.write_text(json.dumps({k: v.a_json() for k, v in out.items()}))
    return out


def ultima_corrida(tipo: str, ahora: datetime | None = None, max_horas: int = 12) -> datetime:
    """La corrida más reciente ya publicada del boletín."""
    ahora = ahora or datetime.now(UTC)
    c = ahora.replace(minute=0, second=0, microsecond=0)
    for _ in range(max_horas):
        if existe(c, tipo):
            return c
        c -= timedelta(hours=1)
    raise RuntimeError(f"No encontré boletines {tipo} en las últimas {max_horas} horas")
