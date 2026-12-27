"""DWD open data, the layout since the end of 2026: https://opendata.dwd.de/weather/nwp/v1/m/<model>/p/<PARAM>/r/<run>/s/PT<step>H00M.grib2
(<run> = 2026-12-26T06%3A00; a plain GRIB2 file, no bz2). The files are on the native ICON grid (triangular cells,
'unstructured_grid'), no longer on a regular lat-lon grid, so every field is mapped to the regular grid the maps use:
the cell centres come from the files of the pseudo parameters CLAT and CLON, every target point takes the value of the
nearest cell (NativeGrid)."""
import re
import threading
from datetime import datetime

import eccodes as ec
import numpy as np
from scipy.spatial import cKDTree

from .base import http_get

BASE = 'https://opendata.dwd.de/weather/nwp/v1/m'
RUN = re.compile(r'href="(\d{4}-\d\d-\d\dT\d\d)%3A00/"')
STEP = re.compile(r'href="PT(\d{3})H00M\.grib2"')


def url(model, param, run, step):
    return f'{BASE}/{model}/p/{param}/r/{run:%Y-%m-%dT%H}%3A00/s/PT{step:03d}H00M.grib2'


def list_runs(model, param):
    """The runs (naive UTC datetimes, newest first) that DWD has for one parameter."""
    html = http_get(f'{BASE}/{model}/p/{param}/r/').text
    return sorted((datetime.strptime(m, '%Y-%m-%dT%H') for m in RUN.findall(html)), reverse=True)


def list_steps(model, param, run):
    """The sorted forecast steps (hours) that exist for one parameter of one run."""
    r = http_get(f'{BASE}/{model}/p/{param}/r/{run:%Y-%m-%dT%H}%3A00/s/')
    if r.status_code != 200:
        return []
    return sorted(int(s) for s in STEP.findall(r.text))


def _values(msg, nan_missing=False):
    gid = ec.codes_new_from_message(msg)
    try:
        if nan_missing:
            ec.codes_set(gid, 'missingValue', 1.0e30)            # a value no field has, replaced by NaN below
        v = np.array(ec.codes_get_values(gid), dtype=np.float64)
    finally:
        ec.codes_release(gid)
    if nan_missing:
        v[v >= 1.0e29] = np.nan
    return v


class NativeGrid:
    """Maps fields of a native ICON grid onto a regular lat-lon grid: lats (north first) and lons (west first) are the
    target axes, max_deg the largest distance to the nearest cell that still counts (a target point further away is
    outside the model domain and gets NaN, stored as 'nodata'). The mapping (a table target point -> cell number) is
    built once from the cell centres and then every field is one array lookup."""

    def __init__(self, model, lats, lons, max_deg):
        self.model, self.lats, self.lons, self.max_deg = model, np.asarray(lats), np.asarray(lons), max_deg
        self.index = None                 # (ny, nx) cell number per target point, len(cells) = outside the domain
        self.n_cells = 0
        self._lock = threading.Lock()     # the worker threads all start with the first field: build once

    @staticmethod
    def _xyz(lat, lon):
        lat, lon = np.radians(lat), np.radians(lon)
        return np.column_stack((np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)))

    def build(self, run):
        """Fetch the cell centres of this run (they are the same for every run of a grid) and build the mapping."""
        clat = self._coord('CLAT', run)
        clon = self._coord('CLON', run)
        tree = cKDTree(self._xyz(clat, clon))
        lon2d, lat2d = np.meshgrid(self.lons, self.lats)
        _d, idx = tree.query(self._xyz(lat2d.ravel(), lon2d.ravel()), distance_upper_bound=np.radians(self.max_deg))
        self.index = idx.reshape(len(self.lats), len(self.lons))        # cKDTree gives n for 'no neighbour within the bound'
        self.n_cells = len(clat)

    def _coord(self, param, run):
        r = http_get(url(self.model, param, run, 0))
        if r.status_code != 200:
            raise RuntimeError(f'{self.model} {param}: HTTP {r.status_code} (cell centres of run {run:%Y%m%d%H})')
        return _values(r.content)

    def regrid(self, msg, run, nan_missing=True):
        """(lats, lons, values) of one GRIB message on the regular grid. A field with another number of cells than the
        mapping (DWD changed the grid) rebuilds the mapping once; when it still does not fit that is an error."""
        v = _values(msg, nan_missing)
        if self.index is None or len(v) != self.n_cells:
            with self._lock:
                if self.index is None or len(v) != self.n_cells:
                    self.build(run)
            if len(v) != self.n_cells:
                raise RuntimeError(f'{self.model}: a field has {len(v)} cells, the cell centres {self.n_cells}')
        out = np.append(v, np.nan)[self.index]                          # the extra NaN is the 'no cell' value n
        return self.lats, self.lons, out
