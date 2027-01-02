// Downloads Material Symbols (Apache 2.0, Google) with only the icons the app uses.
// New icon: add its name (https://fonts.google.com/icons) and run: node scripts/fetch-icons.mjs
import { writeFile } from 'node:fs/promises';

const ICONS = [
    'add',
    'arrow_back',
    'arrow_downward',
    'arrow_upward',
    'bar_chart',
    'bolt',
    'bookmark',
    'calendar_month',
    'cancel',
    'check',
    'check_circle',
    'chevron_left',
    'chevron_right',
    'circle',
    'close',
    'cloud',
    'database',
    'delete',
    'directions_car',
    'dns',
    'download',
    'edit',
    'filter_alt',
    'folder_open',
    'history',
    'home',
    'image',
    'info',
    'keyboard_arrow_down',
    'keyboard_arrow_up',
    'keyboard_double_arrow_left',
    'keyboard_double_arrow_right',
    'list',
    'location_on',
    'login',
    'manage_accounts',
    'map',
    'menu',
    'my_location',
    'pause',
    'person',
    'play_arrow',
    'power_settings_new',
    'progress_activity',
    'refresh',
    'save',
    'schedule',
    'search',
    'send',
    'settings',
    'show_chart',
    'skip_next',
    'skip_previous',
    'star',
    'sunny',
    'swap_vert',
    'table',
    'tune',
    'undo',
    'upload',
    'warning',
];

const url = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,300,0,0&display=block&icon_names='
    + [...ICONS].sort().join(',');
// a browser user agent: without it the answer is an uncompressed ttf
const css = await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' } })).text();
const font = css.match(/src: url\((https:[^)]+)\) format\('woff2'\)/)?.[1];
if (!font) throw new Error('No woff2 in the answer:\n' + css.slice(0, 500));
const bytes = Buffer.from(await (await fetch(font)).arrayBuffer());
await writeFile(new URL('../src/assets/fonts/material-symbols.woff2', import.meta.url), bytes);
console.log(ICONS.length, 'icons,', bytes.length, 'bytes');
