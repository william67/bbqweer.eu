-- Run log of the scheduled tasks: one row per run in server_tasks_runs, and one row per part that downloaded something
-- (weather model, KNMI dataset) in server_tasks_run_parts. `server-tasks` stays the current state; this is the history.
-- A run that is still open (finishedAt IS NULL) when the same task starts again was killed: it is closed as 'aborted'.
-- Runs older than 30 days are pruned, with their parts, by the task helpers (backend/helpers/server-tasks.js and
-- weather-maps/maps/db.py). Apply on production BEFORE deploying the code, and check that the tables are there.
CREATE TABLE IF NOT EXISTS `server_tasks_runs` (
  `id`               bigint       NOT NULL AUTO_INCREMENT,
  `taskCode`         varchar(50)  NOT NULL,
  `startedAt`        datetime     NOT NULL,
  `finishedAt`       datetime     DEFAULT NULL,
  `durationSec`      int          DEFAULT NULL,
  `status`           varchar(20)  DEFAULT NULL,
  `message`          varchar(500) DEFAULT NULL,
  `errorCount`       int          NOT NULL DEFAULT 0,
  `lastErrorMessage` varchar(500) DEFAULT NULL,
  `items`            int          DEFAULT NULL,
  `bytesDownloaded`  bigint       NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_server_tasks_runs_task_started` (`taskCode`, `startedAt`),
  KEY `idx_server_tasks_runs_started` (`startedAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `server_tasks_run_parts` (
  `runId`           bigint      NOT NULL,
  `part`            varchar(30) NOT NULL,
  `startedAt`       datetime    NOT NULL,   -- first piece of work of this part in the run
  `finishedAt`      datetime    NOT NULL,   -- last one, also when it failed; the parts of a dataset need not be contiguous
  `durationSec`     int         NOT NULL DEFAULT 0,
  `bytesDownloaded` bigint      NOT NULL DEFAULT 0,
  PRIMARY KEY (`runId`, `part`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
