'use strict';

// Run log of the scheduled tasks (server_tasks_runs + server_tasks_run_parts, written by helpers/server-tasks.js and
// weather-maps). Times are stored in UTC and sent as ISO strings with a Z, so the pool's time zone does not matter.
const express     = require('express');
const router      = express.Router();
const verifyToken = require('../middleware/auth.middleware');
const pool        = require('../helpers/mysqlpool-knmi.helper');

const RANGES = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30 };
const CODE_PATTERN = /^[a-z0-9][a-z0-9-]{0,49}$/;
const RUNS_LIMIT = 300;
const iso = column => `DATE_FORMAT(${column}, '%Y-%m-%dT%H:%i:%sZ')`;

// GET /?code=<taskCode>&range=24h|7d|30d[&onlyDownloads=1] -- the runs of one task, newest first, with their parts, plus
// totals over all runs of the period (also the ones onlyDownloads leaves out of the list).
router.get('/', verifyToken, async (req, res) => {
    const code  = String(req.query.code || '');
    const range = String(req.query.range || '7d');
    const hours = RANGES[range];
    const onlyDownloads = req.query.onlyDownloads === '1';
    if (!CODE_PATTERN.test(code)) return res.status(400).json({ error: 'code must be a task code.' });
    if (!hours) return res.status(400).json({ error: `range must be one of ${Object.keys(RANGES).join(', ')}.` });

    try {
        const db = pool.promise();
        const where = 'taskCode = ? AND startedAt >= UTC_TIMESTAMP() - INTERVAL ? HOUR';
        const [[totals]] = await db.query(
            `SELECT COUNT(*) AS runs, COALESCE(SUM(status = 'error'), 0) AS failed, COALESCE(SUM(status = 'partial'), 0) AS partial,
                    COALESCE(SUM(bytesDownloaded), 0) AS bytes, COALESCE(SUM(bytesDownloaded > 0), 0) AS withDownload,
                    AVG(durationSec) AS avgDurationSec, MAX(durationSec) AS maxDurationSec
               FROM server_tasks_runs WHERE ${where}`,
            [code, hours]
        );
        const [rows] = await db.query(
            `SELECT id, ${iso('startedAt')} AS startedAt, ${iso('finishedAt')} AS finishedAt, durationSec, status, message,
                    errorCount, lastErrorMessage, items, bytesDownloaded
               FROM server_tasks_runs WHERE ${where}${onlyDownloads ? ' AND bytesDownloaded > 0' : ''}
              ORDER BY server_tasks_runs.startedAt DESC, id DESC LIMIT ${RUNS_LIMIT}`,
            [code, hours]
        );
        let parts = [];
        if (rows.length) {
            [parts] = await db.query(
                `SELECT runId, part, ${iso('startedAt')} AS startedAt, ${iso('finishedAt')} AS finishedAt, durationSec, bytesDownloaded
                   FROM server_tasks_run_parts WHERE runId IN (?) ORDER BY server_tasks_run_parts.startedAt, part`,
                [rows.map(r => r.id)]
            );
        }
        const listed = Number(onlyDownloads ? totals.withDownload : totals.runs);
        res.json({
            code,
            range,
            totals: {
                runs: Number(totals.runs),
                failed: Number(totals.failed),
                partial: Number(totals.partial),
                bytes: Number(totals.bytes),
                withDownload: Number(totals.withDownload),
                avgDurationSec: totals.avgDurationSec == null ? null : Math.round(Number(totals.avgDurationSec)),
                maxDurationSec: totals.maxDurationSec == null ? null : Number(totals.maxDurationSec),
            },
            onlyDownloads,
            truncated: listed > rows.length,
            runs: rows.map(r => ({
                ...r,
                bytesDownloaded: Number(r.bytesDownloaded),
                parts: parts.filter(p => p.runId === r.id).map(p => ({ ...p, bytesDownloaded: Number(p.bytesDownloaded) })),
            })),
        });
    } catch (err) {
        console.error('[server-tasks-runs] runs error:', err.message);
        res.status(500).json({ error: 'De runs konden niet worden geladen.' });
    }
});

// GET /tasks -- the codes of the tasks that have a run log (the history button in Taakstatus)
router.get('/tasks', verifyToken, async (req, res) => {
    try {
        const [rows] = await pool.promise().query('SELECT DISTINCT taskCode FROM server_tasks_runs');
        res.json(rows.map(r => r.taskCode));
    } catch (err) {
        console.error('[server-tasks-runs] tasks error:', err.message);
        res.status(500).json({ error: 'De taken met een runlog konden niet worden geladen.' });
    }
});

// GET /downloads -- bytes per UTC hour and component over the whole run log. A component is a task code, or
// "<task code>:<part>" for a run with parts; a part counts in the hour it started, the rest in the hour of the run.
router.get('/downloads', verifyToken, async (req, res) => {
    try {
        const [rows] = await pool.promise().query(
            `SELECT r.id, r.taskCode, p.part, DATE_FORMAT(COALESCE(p.startedAt, r.startedAt), '%Y-%m-%dT%H:00:00Z') AS hour,
                    COALESCE(p.bytesDownloaded, r.bytesDownloaded) AS bytes
               FROM server_tasks_runs r LEFT JOIN server_tasks_run_parts p ON p.runId = r.id
              WHERE r.bytesDownloaded > 0`
        );
        const buckets = new Map();
        for (const r of rows) {
            const key = r.part ? `${r.taskCode}:${r.part}` : r.taskCode;
            const id = `${r.hour}|${key}`;
            const bucket = buckets.get(id) || { hour: r.hour, key, bytes: 0 };
            bucket.bytes += Number(r.bytes);
            buckets.set(id, bucket);
        }
        res.json([...buckets.values()]);
    } catch (err) {
        console.error('[server-tasks-runs] downloads error:', err.message);
        res.status(500).json({ error: 'De downloads konden niet worden geladen.' });
    }
});

module.exports = router;
