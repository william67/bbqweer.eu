'use strict';

const db = require('./mysqlpool-knmi.helper').promise();
const ntfy = require('./ntfy.helper');

// Cooldown per taskCode — tasks on tight schedules (e.g. strike-area-alerts every 15s)
// would otherwise flood the shared servererrors topic if stuck failing.
const TASK_ERROR_DEDUPE_MS = 15 * 60 * 1000;

// Run log (server_tasks_runs, one row per run, and server_tasks_run_parts, one per part that downloaded something):
// the counters of the run in progress live in memory per taskCode, so there is no MySQL write per download. A failure of
// the run log must never break or fail a task, so every call here is wrapped in try/catch.
const runs = new Map(); // taskCode -> { id, bytes, parts, items, errorCount, lastError }
// strike-area-alerts runs every 15 s (5,760 rows a day) and downloads nothing
const NO_RUN_LOG = new Set(['strike-area-alerts']);
const RUN_RETENTION_DAYS = 30;
const PRUNE_EVERY_MS = 60 * 60 * 1000;
let lastPruneAt = 0;

// epoch ms -> UTC 'yyyy-mm-dd hh:mm:ss' (a Date object would be written in local time)
const utc = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');

async function runStart(taskCode) {
    const run = { id: null, bytes: 0, parts: new Map(), items: null, errorCount: 0, lastError: null };
    runs.set(taskCode, run);
    try {
        // An earlier run of this task that never finished was killed: close it.
        await db.execute(
            `UPDATE server_tasks_runs SET finishedAt=UTC_TIMESTAMP(), status='aborted',
             durationSec=TIMESTAMPDIFF(SECOND, startedAt, UTC_TIMESTAMP()), message='run afgebroken (niet afgerond)'
             WHERE taskCode=? AND finishedAt IS NULL`,
            [taskCode]
        );
        const [res] = await db.execute(
            'INSERT INTO server_tasks_runs (taskCode, startedAt) VALUES (?, UTC_TIMESTAMP())',
            [taskCode]
        );
        run.id = res.insertId;
    } catch (e) {
        console.error(`[server-tasks] run log start ${taskCode}:`, e.message);
    }
}

async function runFinish(taskCode, status, message) {
    const run = runs.get(taskCode);
    runs.delete(taskCode);
    if (!run || !run.id) return;
    try {
        for (const [part, p] of run.parts) {
            if (!p.bytes) continue;
            await db.execute(
                `INSERT INTO server_tasks_run_parts (runId, part, startedAt, finishedAt, durationSec, bytesDownloaded)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [run.id, part, utc(p.startedAt), utc(p.finishedAt), Math.round(p.ms / 1000), p.bytes]
            );
        }
        await db.execute(
            `UPDATE server_tasks_runs SET finishedAt=UTC_TIMESTAMP(), durationSec=TIMESTAMPDIFF(SECOND, startedAt, UTC_TIMESTAMP()),
             status=?, message=?, errorCount=?, lastErrorMessage=?, items=?, bytesDownloaded=? WHERE id=?`,
            [status, message ? String(message).slice(0, 500) : null, run.errorCount, run.lastError, run.items, run.bytes, run.id]
        );
        if (Date.now() - lastPruneAt > PRUNE_EVERY_MS) {
            lastPruneAt = Date.now();
            await db.execute(
                `DELETE p FROM server_tasks_run_parts p JOIN server_tasks_runs r ON r.id = p.runId
                 WHERE r.startedAt < DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RUN_RETENTION_DAYS} DAY)`
            );
            await db.execute(
                `DELETE FROM server_tasks_runs WHERE startedAt < DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${RUN_RETENTION_DAYS} DAY)`
            );
        }
    } catch (e) {
        console.error(`[server-tasks] run log finish ${taskCode}:`, e.message);
    }
}

// Bytes received by the run in progress (call per download; memory only).
function taskAddBytes(taskCode, bytes) {
    const run = runs.get(taskCode);
    if (run && bytes > 0) run.bytes += bytes;
}

// The same for one part of a run (a KNMI dataset), with the time it took. The bytes count for the run too.
function taskAddPart(taskCode, part, bytes, ms) {
    const run = runs.get(taskCode);
    if (!run) return;
    const now = Date.now();
    // called right after the piece of work: it started ms ago
    const p = run.parts.get(part) || { bytes: 0, ms: 0, startedAt: now - ms };
    p.bytes += bytes || 0;
    p.ms += ms;
    p.finishedAt = now;
    run.parts.set(part, p);
    taskAddBytes(taskCode, bytes);
}

// Size of an axios response: the transferred size (content-length) when the server sends it, otherwise the body.
function responseBytes(res) {
    const len = Number(res?.headers?.['content-length']);
    if (len > 0) return len;
    const d = res?.data;
    if (d == null) return 0;
    if (Buffer.isBuffer(d) || d instanceof ArrayBuffer) return d.byteLength ?? d.length;
    return Buffer.byteLength(typeof d === 'string' ? d : JSON.stringify(d));
}

// status: persistent services (no taskFinish, always running) pass 'active'; cron tasks leave it null.
// lastErrorAt/lastErrorMessage are deliberately not touched here, so the last error survives a restart.
async function taskStart(taskCode, progressTotal = null, status = null) {
    await db.execute(
        `UPDATE \`server-tasks\` SET isRunning=1, startedAt=UTC_TIMESTAMP(), finishedAt=NULL,
         currentProgress=0, progressTotal=?, errorCount=0, lastStatus=?, lastMessage=NULL, updatedAt=UTC_TIMESTAMP()
         WHERE taskCode=?`,
        [progressTotal, status, taskCode]
    );
    // a persistent service ('active') never finishes, so it has no run
    if (status !== 'active' && !NO_RUN_LOG.has(taskCode)) await runStart(taskCode);
}

async function taskError(taskCode, detail) {
    const run = runs.get(taskCode);
    if (run) { run.errorCount++; run.lastError = String(detail || 'fout opgetreden').slice(0, 500); }
    await db.execute(
        `UPDATE \`server-tasks\` SET errorCount=errorCount+1, lastErrorAt=UTC_TIMESTAMP(), lastErrorMessage=?,
         updatedAt=UTC_TIMESTAMP() WHERE taskCode=?`,
        [String(detail || 'fout opgetreden').slice(0, 500), taskCode]
    );
}

async function taskProgress(taskCode, currentProgress) {
    const run = runs.get(taskCode);
    if (run) run.items = currentProgress;
    await db.execute(
        `UPDATE \`server-tasks\` SET currentProgress=?, updatedAt=UTC_TIMESTAMP() WHERE taskCode=?`,
        [currentProgress, taskCode]
    );
}

async function taskFinish(taskCode, status, message = null) {
    await db.execute(
        `UPDATE \`server-tasks\` SET isRunning=0, finishedAt=UTC_TIMESTAMP(),
         lastDurationSec=TIMESTAMPDIFF(SECOND, startedAt, UTC_TIMESTAMP()),
         currentProgress=progressTotal, lastStatus=?, lastMessage=?, updatedAt=UTC_TIMESTAMP()
         WHERE taskCode=?`,
        [status, message ? message.slice(0, 500) : null, taskCode]
    );
    await runFinish(taskCode, status, message);

    if (status === 'error') {
        ntfy.sendAlert({
            topic: 'servererrors',
            key: `task-error-${taskCode}`,
            dedupeMs: TASK_ERROR_DEDUPE_MS,
            title: '🔴 bbqweer.eu — Taak fout',
            message: `${taskCode}: ${message ?? 'onbekende fout'}`,
            priority: 'high',
            tags: 'warning'
        });
    }
}

module.exports = { taskStart, taskProgress, taskFinish, taskError, taskAddBytes, taskAddPart, responseBytes };
