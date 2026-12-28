import logging
import time
from datetime import datetime
from contextlib import closing

import pymysql

from . import traffic

log = logging.getLogger('maps.db')

TASK_CODE = 'weather-maps-sync'


class TaskStatus:
    """The server-tasks status row of this service (same columns the Node bridges use, seeded by
    database/updates/weather-maps-sync-task-20261024.sql). One short-lived connection per call: it is
    written a few times per round, so no pool. A MySQL problem must never stop the sync, so every call swallows errors."""

    def __init__(self, cfg, task_code=TASK_CODE):
        self.code = task_code
        # run log (server_tasks_runs + server_tasks_run_parts, one run per round; updates/server-tasks-runs-20261228.sql)
        self.run_id = None
        self.run_items = None
        self.run_errors = 0
        self.run_last_error = None
        self.last_prune = 0.0
        if not cfg.has_section('mysql'):
            self.params = None
            return
        self.params = dict(
            host=cfg.get('mysql', 'host'),
            port=int(cfg.get('mysql', 'port', fallback='3306')),
            user=cfg.get('mysql', 'user'),
            password=cfg.get('mysql', 'password'),
            database=cfg.get('mysql', 'database'),
            charset='utf8mb4', connect_timeout=5, read_timeout=10, write_timeout=10, autocommit=True,
        )

    def _run(self, sql, args=()):
        if not self.params:
            return
        try:
            with closing(pymysql.connect(**self.params)) as conn:
                with conn.cursor() as cur:
                    cur.execute(sql, args)
        except Exception as e:
            log.warning('task status not written: %s', e)

    def _run_start(self):
        """Open a row in the run log (a round that never finished is closed as aborted first) and start counting."""
        self.run_id, self.run_items, self.run_errors, self.run_last_error = None, None, 0, None
        traffic.take(self.code)
        traffic.take_parts(self.code)
        if not self.params:
            return
        try:
            with closing(pymysql.connect(**self.params)) as conn:
                with conn.cursor() as cur:
                    cur.execute("UPDATE server_tasks_runs SET finishedAt=UTC_TIMESTAMP(), status='aborted', "
                                "durationSec=TIMESTAMPDIFF(SECOND, startedAt, UTC_TIMESTAMP()), message='run afgebroken (niet afgerond)' "
                                "WHERE taskCode=%s AND finishedAt IS NULL", (self.code,))
                    cur.execute('INSERT INTO server_tasks_runs (taskCode, startedAt) VALUES (%s, UTC_TIMESTAMP())', (self.code,))
                    self.run_id = cur.lastrowid
        except Exception as e:
            log.warning('run log not started: %s', e)

    def _run_finish(self, status, message):
        run_id, self.run_id = self.run_id, None
        total, parts = traffic.take(self.code), traffic.take_parts(self.code)
        if not run_id:
            return
        # the model sync counts only what its runs downloaded (not the listings that look for a new run), the radar everything
        if self.code == TASK_CODE:
            total = sum(n for n, _sec, _from, _to in parts.values())
        for part, (n, sec, started, finished) in parts.items():
            self._run('INSERT INTO server_tasks_run_parts (runId, part, startedAt, finishedAt, durationSec, bytesDownloaded) '
                      'VALUES (%s, %s, %s, %s, %s, %s)',
                      (run_id, part, datetime.utcfromtimestamp(started), datetime.utcfromtimestamp(finished), round(sec), n))
        self._run('UPDATE server_tasks_runs SET finishedAt=UTC_TIMESTAMP(), durationSec=TIMESTAMPDIFF(SECOND, startedAt, UTC_TIMESTAMP()), '
                  'status=%s, message=%s, errorCount=%s, lastErrorMessage=%s, items=%s, bytesDownloaded=%s WHERE id=%s',
                  (status, (message or '')[:500] or None, self.run_errors, self.run_last_error, self.run_items, total, run_id))
        if time.time() - self.last_prune > 3600:        # 30 days of runs are kept
            self.last_prune = time.time()
            self._run('DELETE p FROM server_tasks_run_parts p JOIN server_tasks_runs r ON r.id = p.runId '
                      'WHERE r.startedAt < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)')
            self._run('DELETE FROM server_tasks_runs WHERE startedAt < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)')

    def start(self, total):
        self._run_start()
        self._run('UPDATE `server-tasks` SET isRunning=1, startedAt=UTC_TIMESTAMP(), finishedAt=NULL, currentProgress=0, '
                  'progressTotal=%s, errorCount=0, lastStatus=NULL, lastMessage=NULL, updatedAt=UTC_TIMESTAMP() '
                  'WHERE taskCode=%s', (total, self.code))

    def progress(self, current, total, message):
        self.run_items = current
        self._run('UPDATE `server-tasks` SET currentProgress=%s, progressTotal=%s, lastMessage=%s, updatedAt=UTC_TIMESTAMP() '
                  'WHERE taskCode=%s', (current, total, message[:500], self.code))

    def error(self, message):
        self.run_errors += 1
        self.run_last_error = message[:500]
        self._run('UPDATE `server-tasks` SET errorCount=errorCount+1, lastErrorAt=UTC_TIMESTAMP(), lastErrorMessage=%s, '
                  'updatedAt=UTC_TIMESTAMP() WHERE taskCode=%s', (message[:500], self.code))

    def finish(self, status, message):
        """End of a round: same columns as taskFinish() in the backend helper."""
        self._run('UPDATE `server-tasks` SET isRunning=0, finishedAt=UTC_TIMESTAMP(), '
                  'lastDurationSec=TIMESTAMPDIFF(SECOND, startedAt, UTC_TIMESTAMP()), currentProgress=progressTotal, '
                  'lastStatus=%s, lastMessage=%s, updatedAt=UTC_TIMESTAMP() WHERE taskCode=%s',
                  (status, message[:500], self.code))
        self._run_finish(status, message)

    def stopped(self):
        """The service was stopped in the middle of a round (container restart): do not leave the row on running."""
        self._run('UPDATE `server-tasks` SET isRunning=0, finishedAt=UTC_TIMESTAMP(), lastMessage=%s, '
                  'updatedAt=UTC_TIMESTAMP() WHERE taskCode=%s', ('stopped (container restart)', self.code))
        self._run_finish('aborted', 'stopped (container restart)')
