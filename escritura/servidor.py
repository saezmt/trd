#!/usr/bin/env python3
"""Escribir de nuevo - servidor local.

Sirve la aplicación y guarda los datos en la carpeta «datos» de este ordenador.
Solo usa la biblioteca estándar de Python 3.8+ (no hay que instalar nada).
No necesita internet y no envía datos a ningún sitio.

Uso:
    python3 servidor.py              # abre la aplicación en el navegador
    python3 servidor.py --red        # permite usarla también desde una tablet de la misma red wifi
    python3 servidor.py --puerto 9000 --datos /ruta/a/otra/carpeta
"""

import argparse
import base64
import json
import os
import re
import shutil
import socket
import sys
import threading
import time
import webbrowser
from datetime import date
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

CARPETA_APP = os.path.dirname(os.path.abspath(__file__))
CLAVES = {"perfil", "ajustes", "progreso", "intentos", "sesiones", "muestras"}
ID_VALIDO = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
MAX_CUERPO = 25 * 1024 * 1024
DIAS_COPIAS = 30

cerrojo = threading.Lock()


class Almacen:
    def __init__(self, carpeta):
        self.carpeta = os.path.abspath(carpeta)
        self.imagenes = os.path.join(self.carpeta, "imagenes")
        self.copias = os.path.join(self.carpeta, "copias")
        for c in (self.carpeta, self.imagenes, self.copias):
            os.makedirs(c, exist_ok=True)

    def _ruta(self, clave):
        return os.path.join(self.carpeta, clave + ".json")

    def estado(self):
        salida = {}
        for clave in CLAVES:
            ruta = self._ruta(clave)
            if os.path.exists(ruta):
                try:
                    with open(ruta, encoding="utf-8") as f:
                        salida[clave] = json.load(f)
                except (OSError, ValueError):
                    salida[clave] = None
        return salida

    def guardar(self, clave, valor):
        with cerrojo:
            self._copia_diaria()
            ruta = self._ruta(clave)
            temporal = ruta + ".tmp"
            with open(temporal, "w", encoding="utf-8") as f:
                json.dump(valor, f, ensure_ascii=False)
            os.replace(temporal, ruta)

    def _copia_diaria(self):
        """Una copia de seguridad al día de todos los datos (se guardan las de los últimos 30 días)."""
        destino = os.path.join(self.copias, date.today().isoformat())
        if os.path.isdir(destino):
            return
        os.makedirs(destino, exist_ok=True)
        for clave in CLAVES:
            ruta = self._ruta(clave)
            if os.path.exists(ruta):
                shutil.copy2(ruta, destino)
        dias = sorted(d for d in os.listdir(self.copias) if re.match(r"^\d{4}-\d{2}-\d{2}$", d))
        for viejo in dias[:-DIAS_COPIAS]:
            shutil.rmtree(os.path.join(self.copias, viejo), ignore_errors=True)

    def _ruta_imagen(self, ident):
        return os.path.join(self.imagenes, ident)

    def guardar_imagen(self, ident, data_url):
        m = re.match(r"^data:image/(png|jpeg|webp);base64,(.+)$", data_url, re.S)
        if not m:
            raise ValueError("imagen no válida")
        datos = base64.b64decode(m.group(2), validate=False)
        with cerrojo:
            for ext in ("png", "jpeg", "webp"):
                viejo = self._ruta_imagen(ident) + "." + ext
                if os.path.exists(viejo):
                    os.remove(viejo)
            with open(self._ruta_imagen(ident) + "." + m.group(1), "wb") as f:
                f.write(datos)

    def leer_imagen(self, ident):
        for ext, tipo in (("png", "image/png"), ("jpeg", "image/jpeg"), ("webp", "image/webp")):
            ruta = self._ruta_imagen(ident) + "." + ext
            if os.path.exists(ruta):
                with open(ruta, "rb") as f:
                    return f.read(), tipo
        return None, None

    def borrar_imagen(self, ident):
        with cerrojo:
            for ext in ("png", "jpeg", "webp"):
                ruta = self._ruta_imagen(ident) + "." + ext
                if os.path.exists(ruta):
                    os.remove(ruta)

    def borrar_todo(self):
        """Borra de verdad todos los datos (incluidas las copias diarias) y empieza de cero."""
        with cerrojo:
            shutil.rmtree(self.carpeta, ignore_errors=True)
            for c in (self.carpeta, self.imagenes, self.copias):
                os.makedirs(c, exist_ok=True)


def crear_manejador(almacen):
    class Manejador(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=CARPETA_APP, **kwargs)

        extensions_map = dict(SimpleHTTPRequestHandler.extensions_map)
        extensions_map.update({
            ".js": "text/javascript; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".webmanifest": "application/manifest+json",
            ".woff2": "font/woff2",
            ".svg": "image/svg+xml",
        })

        def log_message(self, formato, *args):  # silencioso: solo errores
            if args and str(args[1]).startswith(("4", "5")) and "/api/" in str(args[0]):
                sys.stderr.write("  aviso: %s\n" % (formato % args))

        def end_headers(self):
            self.send_header("Cache-Control", "no-cache")
            self.send_header("X-Content-Type-Options", "nosniff")
            super().end_headers()

        # ---------------------------------------------------------------- utilidades
        def _json(self, datos, estado=HTTPStatus.OK):
            cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
            self.send_response(estado)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(cuerpo)))
            self.end_headers()
            self.wfile.write(cuerpo)

        def _cuerpo(self):
            n = int(self.headers.get("Content-Length") or 0)
            if n > MAX_CUERPO:
                raise ValueError("demasiado grande")
            return self.rfile.read(n)

        def _ruta_api(self):
            ruta = urlparse(self.path).path
            if not ruta.startswith("/api/"):
                return None
            return [unquote(p) for p in ruta[5:].split("/") if p]

        # ---------------------------------------------------------------- métodos
        def do_GET(self):
            partes = self._ruta_api()
            if partes is None:
                return super().do_GET()
            if partes == ["ping"]:
                return self._json({"ok": True, "app": "escribir-de-nuevo"})
            if partes == ["estado"]:
                return self._json(almacen.estado())
            if len(partes) == 2 and partes[0] == "imagen" and ID_VALIDO.match(partes[1]):
                datos, tipo = almacen.leer_imagen(partes[1])
                if datos is None:
                    return self._json({"error": "no existe"}, HTTPStatus.NOT_FOUND)
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", tipo)
                self.send_header("Content-Length", str(len(datos)))
                self.end_headers()
                self.wfile.write(datos)
                return
            self._json({"error": "ruta desconocida"}, HTTPStatus.NOT_FOUND)

        def do_PUT(self):
            partes = self._ruta_api() or []
            if len(partes) == 2 and partes[0] == "clave" and partes[1] in CLAVES:
                try:
                    valor = json.loads(self._cuerpo().decode("utf-8"))
                    almacen.guardar(partes[1], valor)
                    return self._json({"ok": True})
                except (ValueError, OSError) as e:
                    return self._json({"error": str(e)}, HTTPStatus.BAD_REQUEST)
            self._json({"error": "ruta desconocida"}, HTTPStatus.NOT_FOUND)

        def do_POST(self):
            partes = self._ruta_api() or []
            if len(partes) == 2 and partes[0] == "imagen" and ID_VALIDO.match(partes[1]):
                try:
                    almacen.guardar_imagen(partes[1], self._cuerpo().decode("ascii"))
                    return self._json({"ok": True})
                except (ValueError, OSError, UnicodeDecodeError) as e:
                    return self._json({"error": str(e)}, HTTPStatus.BAD_REQUEST)
            self._json({"error": "ruta desconocida"}, HTTPStatus.NOT_FOUND)

        def do_DELETE(self):
            partes = self._ruta_api() or []
            if len(partes) == 2 and partes[0] == "imagen" and ID_VALIDO.match(partes[1]):
                almacen.borrar_imagen(partes[1])
                return self._json({"ok": True})
            if partes == ["todo"]:
                almacen.borrar_todo()
                return self._json({"ok": True})
            self._json({"error": "ruta desconocida"}, HTTPStatus.NOT_FOUND)

    return Manejador


def ip_local():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return None


def main():
    p = argparse.ArgumentParser(description="Escribir de nuevo: servidor local de la aplicación.")
    p.add_argument("--puerto", type=int, default=8765)
    p.add_argument("--datos", default=os.path.join(CARPETA_APP, "datos"), help="carpeta donde guardar los datos")
    p.add_argument("--red", action="store_true", help="permitir el acceso desde otros dispositivos de la red local")
    p.add_argument("--sin-navegador", action="store_true", help="no abrir el navegador automáticamente")
    a = p.parse_args()

    almacen = Almacen(a.datos)
    host = "0.0.0.0" if a.red else "127.0.0.1"
    try:
        servidor = ThreadingHTTPServer((host, a.puerto), crear_manejador(almacen))
    except OSError:
        print("El puerto %d está ocupado. ¿Ya está abierta la aplicación? Pruebe con --puerto 8766" % a.puerto)
        sys.exit(1)
    url = "http://localhost:%d/" % a.puerto
    print()
    print("  Escribir de nuevo está funcionando.")
    print("  Abra en el navegador:  %s" % url)
    if a.red:
        ip = ip_local()
        if ip:
            print("  Desde una tablet en la misma wifi:  http://%s:%d/" % (ip, a.puerto))
    print("  Datos guardados en:  %s" % almacen.carpeta)
    print("  Para cerrar, pulse Ctrl+C o cierre esta ventana.")
    print()
    if not a.sin_navegador:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\n  Hasta pronto.")


if __name__ == "__main__":
    main()
