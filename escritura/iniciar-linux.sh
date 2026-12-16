#!/bin/sh
# Escribir de nuevo - abrir la aplicación (Linux)
cd "$(dirname "$0")" && exec python3 servidor.py "$@"
