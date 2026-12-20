"""Ciudades de los contratos de temperatura de ForecastEx y la estación NBM usada como pronóstico.

La liquidación NO usa la estación: usa el punto de la malla RTMA de 2,5 km que ForecastEx
designa para cada ciudad (máximo de los 24 valores horarios en punto, hora local,
redondeado una sola vez). La estación solo aporta el pronóstico; la diferencia
sistemática entre estación y punto de malla la absorbe el sesgo por ciudad que se
calibra con el backtest.
"""

CIUDADES = {
    # carpeta ForecastEx: (estación NBM, zona horaria)
    "atlanta": ("KATL", "America/New_York"),
    "austin": ("KAUS", "America/Chicago"),
    "boston": ("KBOS", "America/New_York"),
    "charlotte": ("KCLT", "America/New_York"),
    "chicago": ("KMDW", "America/Chicago"),
    "dallas": ("KDAL", "America/Chicago"),
    "denver": ("KDEN", "America/Denver"),
    "detroit": ("KDET", "America/Detroit"),
    "houston": ("KHOU", "America/Chicago"),
    "jacksonville": ("KJAX", "America/New_York"),
    "las_vegas": ("KLAS", "America/Los_Angeles"),
    "los_angeles": ("KCQT", "America/Los_Angeles"),
    "miami": ("KMIA", "America/New_York"),
    "minneapolis": ("KMSP", "America/Chicago"),
    "nashville": ("KBNA", "America/Chicago"),
    "new_york_city": ("KNYC", "America/New_York"),
    "oklahoma_city": ("KOKC", "America/Chicago"),
    "philadelphia": ("KPHL", "America/New_York"),
    "phoenix": ("KPHX", "America/Phoenix"),
    "san_antonio": ("KSAT", "America/Chicago"),
    "san_francisco": ("FTPC1", "America/Los_Angeles"),
    "seattle": ("KBFI", "America/Los_Angeles"),
    "washington_dc": ("KDCA", "America/New_York"),
}

ESTACIONES = {est for est, _ in CIUDADES.values()}

# Código del contrato de máxima diaria en ForecastEx (UH + aeropuerto) → carpeta de datos.
# Comprobado con los contratos liquidados: se resuelven con el valor RTMA de la carpeta y
# la regla «estrictamente mayor que el umbral».
CONTRATOS = {
    "ATL": "atlanta", "AUS": "austin", "BNA": "nashville", "BOS": "boston",
    "CLT": "charlotte", "DCA": "washington_dc", "DFW": "dallas", "DTW": "detroit",
    "HOU": "houston", "JAX": "jacksonville", "LAS": "las_vegas", "LAX": "los_angeles",
    "LGA": "new_york_city", "MDW": "chicago", "MIA": "miami", "MSP": "minneapolis",
    "OKC": "oklahoma_city", "PHL": "philadelphia", "PHX": "phoenix", "SAT": "san_antonio",
    "SEA": "seattle", "SFO": "san_francisco", "DEN": "denver",
}
