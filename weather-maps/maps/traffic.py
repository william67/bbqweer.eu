"""Bytes downloaded per task (scope = the server-tasks code). http_get adds, TaskStatus.start() resets and TaskStatus.finish()
reads. A part is one weather model inside a round: its download and time. A lock, because the downloads run in worker threads
and the radar has a thread of its own. Memory only: nothing is written per request."""
import threading

_lock = threading.Lock()
_bytes = {}
_parts = {}


def add(scope, n):
    if n > 0:
        with _lock:
            _bytes[scope] = _bytes.get(scope, 0) + n


def peek(scope):
    """The bytes of this scope so far, without resetting (the sync takes the difference per model)."""
    with _lock:
        return _bytes.get(scope, 0)


def take(scope):
    """The bytes of this scope since the last take, and start counting again."""
    with _lock:
        return _bytes.pop(scope, 0)


def add_part(scope, part, n, started, finished):
    """started / finished: time.time() of this piece of work. The seconds add up; the part runs from the first start to the
    last finish."""
    if n <= 0:
        return
    with _lock:
        p = _parts.setdefault(scope, {}).setdefault(part, [0, 0.0, started, finished])
        p[0] += n
        p[1] += finished - started
        p[2] = min(p[2], started)
        p[3] = max(p[3], finished)


def take_parts(scope):
    """{part: (bytes, seconds, started, finished)} since the last take."""
    with _lock:
        return {k: tuple(v) for k, v in _parts.pop(scope, {}).items()}
