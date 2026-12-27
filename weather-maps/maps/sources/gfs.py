import threading
from datetime import datetime, timedelta

import numpy as np

from maps import grid
from .base import Source, http_get, head_ok, iter_tasks, only_params

BASE = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'

# (variable, level text in the .idx) -> (our name, mult, add)
PARAMS = {
    ('PRMSL', 'mean sea level'): ('msl', 0.01, 0.0),
    ('UGRD', '10 m above ground'): ('u10', 1.0, 0.0),
    ('VGRD', '10 m above ground'): ('v10', 1.0, 0.0),
    ('TMP', '2 m above ground'): ('t2m', 1.0, -273.15),
    ('APCP', 'surface'): ('precip', 1.0, 0.0),       # kg/m2 = mm, accumulated since the start of the run
    ('GUST', 'surface'): ('gust', 1.0, 0.0),         # m/s, the gust at that step (not a maximum over the interval)
    ('PRATE', 'surface'): ('prate', 3600.0, 0.0),    # kg/m2/s -> mm/h, the rate at that step; ~20x finer than a difference of two APCP totals
}
LAST_STEP = 384
# four categorical fields (0 or 1) with the type at the step; together they become our classes (see _ptype())
FLAGS = ('CSNOW', 'CRAIN', 'CFRZR', 'CICEP')
WANTED_VARS = {v for v, _ in PARAMS} | set(FLAGS)


class Gfs(Source):
    """NOAA GFS 0.25 degrees from the AWS open data bucket (kept for months). The files are 500+ MB per step, so
    only the five fields are fetched with range requests from the .idx. Every step GFS has: hourly to +120 h, then
    3-hourly to +384 h (209 steps)."""
    model = 'gfs'
    grids = {'0.25': 1, '0.5': 2}        # 0.25: the Europe box; 0.5: the whole world with every 2nd point (720 x 361)
    whole = ('0.5',)

    def __init__(self, workers=4):
        self.workers = workers
        self._idx = {}
        self._lock = threading.Lock()

    @staticmethod
    def steps():
        return list(range(0, 121)) + list(range(123, LAST_STEP + 1, 3))

    @staticmethod
    def _stem(run, step):
        d, hh = run.strftime('%Y%m%d'), run.strftime('%H')
        return f'{BASE}/gfs.{d}/{hh}/atmos/gfs.t{hh}z.pgrb2.0p25.f{step:03d}'

    def latest_run(self):
        now = datetime.utcnow()
        days = [now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=n) for n in (0, 1)]
        runs = sorted((d + timedelta(hours=h) for d in days for h in (0, 6, 12, 18)), reverse=True)
        for run in runs:
            if run > now:
                continue
            if head_ok(self._stem(run, LAST_STEP) + '.idx'):                # the files appear step by step, the last one last
                return run
        return None

    def _records(self, run, step):
        with self._lock:
            if (run, step) in self._idx:
                return self._idx[(run, step)]
        lines = [l for l in http_get(self._stem(run, step) + '.idx').text.splitlines() if l.strip()]
        recs = []
        for i, line in enumerate(lines):
            p = line.split(':')
            if len(p) < 6 or (i + 1 < len(lines) and len(lines[i + 1].split(':')) < 6):
                raise RuntimeError(f'GFS idx of step {step} is incomplete (the run is still being uploaded)')
            if p[3] not in WANTED_VARS:                       # ~743 records per step, we use ~11: caching them all costs ~56 MiB per run
                continue
            end = int(lines[i + 1].split(':')[1]) - 1 if i + 1 < len(lines) else None
            recs.append({'var': p[3], 'level': p[4], 'fcst': p[5], 'start': int(p[1]), 'end': end})
        with self._lock:
            for key in [k for k in self._idx if k[0] != run]:     # an older run is never asked for again: do not keep it
                del self._idx[key]
            self._idx[(run, step)] = recs
        return recs

    def _field(self, run, step, var, level):
        for r in self._records(run, step):
            if r['var'] == var and r['level'] == level:
                if var == 'APCP' and not r['fcst'].startswith('0-'):       # several APCP records: take the 0-N hour accumulation
                    continue
                if (var == 'PRATE' or var in FLAGS) and 'ave' in r['fcst']:   # two records: the value at the step, not the 4-6 hour average
                    continue
                rng = f"bytes={r['start']}-{r['end']}" if r['end'] else f"bytes={r['start']}-"
                resp = http_get(self._stem(run, step), headers={'Range': rng})
                if resp.status_code not in (200, 206):
                    raise RuntimeError(f'GFS {var} step {step}: HTTP {resp.status_code}')
                return resp.content
        if var in ('APCP', 'GUST', 'PRATE') and step == 0:
            return None
        raise RuntimeError(f'GFS {var} {level} not in the idx of step {step}')

    def _ptype(self, run, step):
        """The type at the step as (lats, lons, classes): 0 none, 1 rain, 2 mix (rain and snow or ice pellets at once), 3 snow
        (incl. ice pellets), 4 freezing rain. The four fields are 0 or 1 per point."""
        f = {v: grid.read_field(self._field(run, step, v, 'surface')) for v in FLAGS}
        lats, lons, snow = f['CSNOW']
        rain, frz, ice = f['CRAIN'][2] > 0.5, f['CFRZR'][2] > 0.5, f['CICEP'][2] > 0.5
        solid = (snow > 0.5) | ice
        cls = np.zeros(snow.shape, dtype=np.float64)
        cls[rain] = 1
        cls[solid] = 3
        cls[rain & solid] = 2
        cls[frz] = 4
        return lats, lons, cls

    def param_names(self):
        return [v[0] for v in PARAMS.values()] + ['ptype']

    def messages(self, run, only=None, steps=None):
        tasks = [(step, name, (lambda s=step, v=var, l=lev: self._field(run, s, v, l)), mult, add)
                 for step in self.steps() for (var, lev), (name, mult, add) in PARAMS.items()]
        tasks += [(step, 'ptype', (lambda s=step: self._ptype(run, s)), 1.0, 0.0) for step in self.steps()]
        yield from iter_tasks(only_params(tasks, only, steps), self.workers)
