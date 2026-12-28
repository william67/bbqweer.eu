export function formatBytes(bytes: number | null | undefined): string {
    if (bytes == null) return '—';
    if (!bytes) return '0';
    if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(0) + ' KB';
    if (bytes < 1024 ** 3) return (bytes / 1024 ** 2).toFixed(bytes < 10 * 1024 ** 2 ? 1 : 0) + ' MB';
    return (bytes / 1024 ** 3).toFixed(1) + ' GB';
}

export function formatDuration(sec: number | null | undefined): string {
    if (sec == null) return '—';
    if (sec < 60) return sec + ' s';
    const m = Math.floor(sec / 60);
    return m < 60 ? `${m} min ${sec % 60} s` : `${Math.floor(m / 60)} u ${m % 60} min`;
}
