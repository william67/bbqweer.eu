import numpy as np

from . import dwd
from .base import Source, head_ok, http_get, iter_tasks, only_params

# parameter folder -> (our name, mult, add)
PARAMS = {
    'PMSL': ('msl', 0.01, 0.0),
    'U_10M': ('u10', 1.0, 0.0),
    'V_10M': ('v10', 1.0, 0.0),
    'T_2M': ('t2m', 1.0, -273.15),
    'TOT_PREC': ('precip', 1.0, 0.0),    # kg/m2 = mm, accumulated since the start of the run
    'VMAX_10M': ('gust', 1.0, 0.0),      # m/s, the maximum 10 m gust of the last hour
}
# the snow that fell since the start of the run (water, mm): the grid-scale and the convective part, added up in _snow()
SNOW = ('SNOW_GSP', 'SNOW_CON')
# the regular grid of the old DWD files that all stored runs have: 0.0625 degrees, 657 x 1377 points
LATS = np.linspace(70.5, 29.5, 657)
LONS = np.linspace(-23.5, 62.5, 1377)


class IconEu(Source):
    """DWD ICON-EU, mapped from DWD's native grid (6.5 km triangles) to a regular lat-lon grid of 0.0625 degrees (the
    grid of the old DWD files, see dwd.py), one file per field and step. A run every 3 hours: 00, 06, 12 and 18 UTC go
    to +120 h (hourly to +78 h, then 3-hourly), the runs in between only to +51 h (hourly). All steps that DWD has are stored.
    DWD keeps only the newest 8 runs. Stored twice: every 4th point (0.25 degrees, like the other models) and every
    2nd point (0.125 degrees), the whole model area (29.5-70.5 N, 23.5 W-62.5 E, no box)."""
    model = 'icon-eu'
    grids = {'0.25': 4, '0.125': 2}
    use_box = False

    def __init__(self, workers=4):
        self.workers = workers
        self._steps = {}
        self._native = dwd.NativeGrid('icon-eu', LATS, LONS, 0.15)

    @staticmethod
    def _last_step(run):
        return 120 if run.hour % 6 == 0 else 51

    def latest_run(self):
        """The newest run whose last step exists for every parameter we use: DWD uploads field by field, so the last
        PMSL file alone does not mean that the whole run is there."""
        for run in dwd.list_runs('icon-eu', 'PMSL'):
            steps = dwd.list_steps('icon-eu', 'PMSL', run)
            last = self._last_step(run)
            if last in steps and all(head_ok(dwd.url('icon-eu', f, run, last)) for f in list(PARAMS) + list(SNOW)):
                self._steps[run] = steps
                return run
        return None

    def steps(self, run):
        if run not in self._steps:
            steps = dwd.list_steps('icon-eu', 'PMSL', run)
            if not steps:
                raise RuntimeError(f'ICON-EU run {run:%Y%m%d%H} is not (any more) on the server')
            self._steps[run] = steps
        return self._steps[run]

    def _field(self, run, step, folder):
        """(lats, lons, values) of one field and step on the regular grid, or None when DWD has no such file at step 0."""
        r = http_get(dwd.url('icon-eu', folder, run, step))
        if r.status_code == 404 and step == 0:
            return None
        if r.status_code != 200:
            raise RuntimeError(f'ICON-EU {folder} step {step}: HTTP {r.status_code}')
        return self._native.regrid(r.content, run)

    def _snow(self, run, step):
        """SNOW_GSP + SNOW_CON as (lats, lons, mm of water accumulated since the start of the run)."""
        total = None
        for folder in SNOW:
            f = self._field(run, step, folder)
            if f is None:
                return None
            lats, lons, v = f
            total = v if total is None else total + v
        return lats, lons, total

    def param_names(self):
        return [v[0] for v in PARAMS.values()] + ['snow']

    def messages(self, run, only=None, steps=None):
        tasks = [(step, name, (lambda s=step, f=folder: self._field(run, s, f)), mult, add)
                 for step in self.steps(run) for folder, (name, mult, add) in PARAMS.items()]
        tasks += [(step, 'snow', (lambda s=step: self._snow(run, s)), 1.0, 0.0) for step in self.steps(run)]
        yield from iter_tasks(only_params(tasks, only, steps), self.workers)
