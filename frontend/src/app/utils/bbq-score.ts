// BBQ score 0-10 for one evening, window 17:00-19:00 local time.

export interface BbqWindow {
    rain: number;       // mm between 17:00 and 19:00
    feels: number;      // average apparent temperature, °C
    wind: number;       // strongest hourly mean wind, km/h
    clouds: number;     // average cloud cover, %
    wmo: number;        // worst WMO weather code
}

export interface BbqScore {
    score: number;
    verdict: string;
    reason: string;
}

// Upper limit in km/h of Beaufort 0, 1, 2, ...
const BEAUFORT_LIMITS = [1, 5, 11, 19, 28, 38, 49, 61, 74, 88, 102, 117];

export function beaufort(kmh: number): number {
    const i = BEAUFORT_LIMITS.findIndex(limit => Math.round(kmh) <= limit);
    return i < 0 ? 12 : i;
}

export function bbqScore(w: BbqWindow): BbqScore {
    const bft = beaufort(w.wind);
    const problems: string[] = [];
    let score = 10;

    if (w.feels < 10)      { score -= Math.min(7, 4 + (10 - w.feels) * 0.4); problems.push('koud'); }
    else if (w.feels < 20) { score -= (20 - w.feels) * 0.4; if (w.feels < 16) problems.push('fris'); }

    if (bft >= 6)       { score -= 6; problems.push('harde wind'); }
    else if (bft === 5) { score -= 4; problems.push('veel wind'); }
    else if (bft === 4) { score -= 2; problems.push('flinke bries'); }

    if (score < 10 && w.clouds < 30) score += 0.5;

    const wet = w.rain > 0.2;
    if (wet)             score = Math.min(score, w.rain > 2 ? 1 : 3);
    else if (w.rain > 0) score -= 1;
    if (w.wmo >= 95) { score = Math.min(score, 2); problems.unshift('kans op onweer'); }

    score = Math.max(0, Math.min(10, Math.round(score)));

    const verdict = score >= 8 ? 'kan de barbecue aan'
        : score >= 6 ? 'kan het best'
        : score >= 4 ? 'is het voor doorzetters'
        : 'blijft het deksel dicht';

    const start = wet ? (w.rain > 2 ? 'Nat' : 'Kans op een bui') : 'Droog';
    const reason = problems.length
        ? `${start}, ${wet ? 'en' : 'maar'} ${problems.join(' en ')}.`
        : wet ? `${start}.` : `${start}, aangenaam en weinig wind.`;

    return { score, verdict, reason };
}
