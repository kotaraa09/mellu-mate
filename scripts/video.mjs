// Everyday video jobs on FFmpeg, which is free and runs on this computer: cut, join, shrink,
// burn in captions, and make a silent loop for a website. /mellu:edit-video is the way in.
//
//   node video.mjs info <file>                        length, size, sound, and pictures to look at
//   node video.mjs trim <file> --from 0:05 --to 1:10  keep that part
//   node video.mjs join <a> <b> [...]                 one after another, at the first one's size
//   node video.mjs shrink <file> [--mb 25]            smaller, or under that many megabytes
//   node video.mjs caption <file> --srt words.srt     draw the captions into the picture
//   node video.mjs loop <file> [--from 0] [--to 8]    silent, starts again without a jump
//   Any of them: --out <file>.  loop and shrink: --width 1280
//
// The original is never changed, and no file is ever written over. Every result is opened again
// and measured: FFmpeg can end happily with a file that is black, silent or cut short.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LOOKS = '.claude/mellu-shots/video';
const H264 = ['-c:v', 'libx264', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
const AAC = ['-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2'];

const tool = (name) => process.env[`MELLU_${name.toUpperCase()}`] || name;
class Say extends Error {}

/** FFmpeg, or a plain line about how to get it. It is never installed from here. */
function ffmpeg(args, { cwd } = {}) {
  const r = spawnSync(tool('ffmpeg'), ['-hide_banner', '-nostdin', '-n', ...args], { cwd, encoding: 'utf8', maxBuffer: 1 << 26, windowsHide: true });
  if (r.error?.code === 'ENOENT') throw Object.assign(new Say(missing()), { code: 3 });
  if (r.status !== 0) {
    const lines = (r.stderr ?? '').split(/\r?\n/).filter((l) => /error|invalid|no such|unable|not found|failed/i.test(l));
    throw new Say(`FFmpeg could not do it: ${(lines.slice(-3).join('\n') || r.stderr || String(r.error)).slice(-600)}`);
  }
  return r.stderr ?? '';
}

export function missing(platform = process.platform) {
  const how = platform === 'win32' ? 'winget install Gyan.FFmpeg' : platform === 'darwin' ? 'brew install ffmpeg' : 'sudo apt install ffmpeg';
  return 'This needs FFmpeg, and it is not on this computer. It is free, works without the internet once installed, and takes about ' +
    `200 MB. Tell the user that, and ask before installing it:\n  ${how}\nAfterwards a new terminal, or a new conversation, finds it.`;
}

/** { seconds, width, height, fps, hasSound, bytes }. A phone's sideways video is turned upright. */
export function look(file) {
  if (!existsSync(file)) throw new Say(`There is no ${file} here.`);
  const r = spawnSync(tool('ffprobe'), ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { encoding: 'utf8', windowsHide: true });
  if (r.error?.code === 'ENOENT') throw Object.assign(new Say(missing()), { code: 3 });
  let data;
  try { data = JSON.parse(r.stdout); } catch { data = {}; }
  const v = data.streams?.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  const a = data.streams?.find((s) => s.codec_type === 'audio');
  if (!v && !a) throw new Say(`${basename(file)} is not a video or sound file that can be read. It may be damaged, or not finished copying.`);
  const turned = Math.abs(v?.side_data_list?.find((s) => 'rotation' in s)?.rotation ?? 0) % 180 === 90;
  const [n, d] = String(v?.avg_frame_rate ?? '0/1').split('/').map(Number);
  return {
    seconds: Number(data.format?.duration) || 0, bytes: statSync(file).size,
    width: v ? (turned ? v.height : v.width) : 0, height: v ? (turned ? v.width : v.height) : 0,
    fps: d && n ? n / d : 0, hasVideo: !!v, hasSound: !!a,
  };
}

/** "1:05", "0:01:05.5" or "65" as seconds. */
export function seconds(text) {
  const m = /^(?:(?:(\d+):)?(\d{1,2}):)?(\d+(?:\.\d+)?)$/.exec(String(text ?? '').trim());
  if (!m) throw new Say(`"${text}" is not a time. Write 65, 1:05 or 0:01:05.`);
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3]);
}

export const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
export const size = (b) => (b >= 1 << 20 ? `${(b / (1 << 20)).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

/** A name beside the original that is free. */
function nameFor(file, word, given, ext = '.mp4') {
  if (given) {
    if (existsSync(given)) throw new Say(`${given} is already there, and nothing is written over. Choose another name.`);
    mkdirSync(dirname(resolve(given)), { recursive: true });
    return given;
  }
  const base = join(dirname(file), basename(file, extname(file)));
  for (let n = 1; ; n += 1) {
    const out = `${base}-${word}${n > 1 ? `-${n}` : ''}${ext}`;
    if (!existsSync(out)) return out;
  }
}

// --- the jobs -----------------------------------------------------------------------------
const within = (o, all) => {
  const from = o.from === undefined ? 0 : seconds(o.from);
  const to = o.to === undefined ? all : seconds(o.to);
  if (to <= from) throw new Say('The end comes before the start.');
  if (from >= all) throw new Say(`It starts at ${clock(from)}, but the video is ${clock(all)} long.`);
  return [from, Math.min(to, all)];
};

const JOBS = {
  trim([file], o) {
    const v = look(file);
    if (o.from === undefined && o.to === undefined) throw new Say('Say which part to keep: --from 0:05 --to 1:10.');
    const [from, to] = within(o, v.seconds);
    const out = nameFor(file, 'cut', o.out);
    // Coded again, not copied: a copy can only cut where the camera stored a whole picture,
    // which may be seconds away from the moment that was asked for.
    ffmpeg(['-ss', String(from), '-i', file, '-t', String(to - from), '-map', '0:v:0?', '-map', '0:a:0?', ...H264, '-crf', '19', ...AAC, out]);
    return { out, expect: { seconds: to - from, hasSound: v.hasSound } };
  },
  join(files, o) {
    if (files.length < 2) throw new Say('Give at least two videos, in order.');
    const all = files.map(look);
    if (all.some((v) => !v.hasVideo)) throw new Say('One of them has no picture.');
    const [w, h] = [even(all[0].width), even(all[0].height)];
    const fps = Math.min(60, Math.round(all[0].fps) || 30);
    const hasSound = all.some((v) => v.hasSound);
    const out = nameFor(files[0], 'joined', o.out);
    const parts = all.map((v, i) => [
      `[${i}:v:0]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps},format=yuv420p,setpts=PTS-STARTPTS[v${i}]`,
      // A silent one gets silence of its own length, or the sound of the next would start early.
      !hasSound ? '' : v.hasSound ? `[${i}:a:0]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${v.seconds},asetpts=PTS-STARTPTS[a${i}]`
        : `anullsrc=r=48000:cl=stereo,atrim=0:${v.seconds}[a${i}]`,
    ].filter(Boolean).join(';'));
    const graph = `${parts.join(';')};${all.map((_, i) => `[v${i}]${hasSound ? `[a${i}]` : ''}`).join('')}concat=n=${all.length}:v=1:a=${hasSound ? 1 : 0}[v]${hasSound ? '[a]' : ''}`;
    ffmpeg([...files.flatMap((f) => ['-i', f]), '-filter_complex', graph, '-map', '[v]', ...(hasSound ? ['-map', '[a]', ...AAC] : []), ...H264, '-crf', '20', out]);
    const odd = all.some((v) => Math.abs(v.width / v.height - w / h) > 0.02);
    return { out, expect: { seconds: all.reduce((n, v) => n + v.seconds, 0), hasSound }, note: odd ? 'They are not all the same shape, so some have black bars.' : '' };
  },
  shrink([file], o) {
    const v = look(file);
    const out = nameFor(file, 'small', o.out);
    const width = Math.min(v.width, Number(o.width) || 1920);
    const scale = ['-vf', `scale=${even(width)}:-2`];
    const map = ['-map', '0:v:0', '-map', '0:a:0?'];
    if (o.mb === undefined) {
      ffmpeg(['-i', file, ...map, ...scale, ...H264, '-crf', '27', ...AAC, out]);
    } else {
      const wanted = Number(o.mb);
      if (!(wanted > 0)) throw new Say('--mb is a number of megabytes, such as 25.');
      // The smaller of the two megabytes in use, so it fits whichever one the limit means.
      const limit = wanted * 1e6;
      if (v.bytes <= limit) throw new Say(`It is ${size(v.bytes)} already, under ${wanted} MB. Nothing to do.`);
      const sound = v.hasSound ? 96 : 0;
      const rate = Math.floor((limit * 8 * 0.94) / v.seconds / 1000) - sound;
      if (rate < 80) throw new Say(`${clock(v.seconds)} does not fit in ${wanted} MB and still look like anything. Cut it shorter, or allow about ${Math.ceil((v.seconds * (200 + sound) * 1000) / 8 / 1024 / 1024)} MB.`);
      // At a low rate a smaller picture looks better than a large one full of squares.
      const fits = rate < 350 ? 640 : rate < 900 ? 960 : rate < 2000 ? 1280 : 1920;
      const vf = ['-vf', `scale=${even(Math.min(width, v.height > v.width ? fits * 0.5625 : fits))}:-2`];
      const log = join(mkdtempSync(join(tmpdir(), 'mellu-video-')), 'pass');
      try {
        const two = (n, rest) => ffmpeg(['-i', file, '-map', '0:v:0', ...vf, '-c:v', 'libx264', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-b:v', `${rate}k`, '-maxrate', `${rate * 2}k`, '-bufsize', `${rate * 4}k`, '-pass', String(n), '-passlogfile', log, ...rest]);
        two(1, ['-an', '-f', 'null', process.platform === 'win32' ? 'NUL' : '/dev/null']);
        two(2, ['-map', '0:a:0?', ...AAC, '-b:a', '96k', '-movflags', '+faststart', out]);
      } finally { rmSync(dirname(log), { recursive: true, force: true }); }
    }
    const now = statSync(out).size;
    const note = now >= v.bytes ? 'It did not get smaller: it was already packed tightly. Keep the original, or give --mb.' : `${size(v.bytes)} is now ${size(now)}.`;
    return { out, expect: { seconds: v.seconds, hasSound: v.hasSound, atMost: o.mb && Number(o.mb) * 1e6 }, note };
  },
  caption([file], o) {
    const v = look(file);
    if (!o.srt || !existsSync(o.srt)) throw new Say('Give the captions as a file: --srt words.srt.');
    const text = readFileSync(o.srt, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n');
    const times = [...text.matchAll(/^(\d+):(\d\d):(\d\d)[,.](\d+)\s+-->\s+(\d+):(\d\d):(\d\d)[,.](\d+)/gm)];
    if (!times.length) throw new Say(`${basename(o.srt)} has no captions in it. Each one is a number, a line such as 00:00:01,000 --> 00:00:03,500, and its words.`);
    const at = (m, i) => Number(m[i]) * 3600 + Number(m[i + 1]) * 60 + Number(m[i + 2]);
    const late = times.filter((m) => at(m, 1) >= v.seconds).length;
    const isThai = /[฀-๿]/.test(text);
    const font = o.font ?? (isThai ? { win32: 'Leelawadee UI', darwin: 'Thonburi' }[process.platform] ?? 'Noto Sans Thai' : { win32: 'Segoe UI', darwin: 'Helvetica' }[process.platform] ?? 'DejaVu Sans');
    const out = nameFor(file, 'captions', o.out);
    // Run from a folder with the captions in it: a Windows path inside a filter is read as options.
    const dir = mkdtempSync(join(tmpdir(), 'mellu-video-'));
    try {
      writeFileSync(join(dir, 'c.srt'), text);
      const tall = v.height > v.width;
      const style = `FontName=${font},FontSize=${tall ? 11 : isThai ? 20 : 18},PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=1.6,Shadow=0,Bold=-1,MarginV=${tall ? 60 : 22},MarginL=24,MarginR=24`;
      ffmpeg(['-i', resolve(file), '-map', '0:v:0', '-map', '0:a:0?', '-vf', `subtitles=c.srt:charenc=UTF-8:force_style='${style}'`, ...H264, '-crf', '19', ...AAC, resolve(out)], { cwd: dir });
    } finally { rmSync(dir, { recursive: true, force: true }); }
    const middle = times.slice(0, 40).filter((_, i, all) => [0, Math.floor(all.length / 2), all.length - 1].includes(i)).map((m) => (at(m, 1) + at(m, 5)) / 2 + 0.2);
    return { out, expect: { seconds: v.seconds, hasSound: v.hasSound }, at: middle, note: late ? `${late} of the ${times.length} captions come after the end of the video, so they never show.` : `${times.length} captions.` };
  },
  loop([file], o) {
    const v = look(file);
    const [from, to] = within({ from: o.from, to: o.to ?? (o.from === undefined ? String(Math.min(8, v.seconds)) : undefined) }, v.seconds);
    const long = to - from;
    if (long < 1.5) throw new Say('A loop needs at least a second and a half.');
    const out = nameFor(file, 'loop', o.out);
    const fade = Math.min(0.6, long / 4);
    const width = even(Math.min(v.width, Number(o.width) || 1280));
    // The end melts into the start, so nobody sees where it begins again.
    const graph = `[0:v:0]scale=${width}:-2,fps=${Math.min(30, Math.round(v.fps) || 30)},setpts=PTS-STARTPTS,split[a][b];` +
      `[a]trim=${fade}:${long},setpts=PTS-STARTPTS[m];` +
      `[b]trim=0:${fade},setpts=PTS-STARTPTS,format=yuva420p,fade=in:st=0:d=${fade}:alpha=1,setpts=PTS+${long - 2 * fade}/TB[s];[m][s]overlay=eof_action=pass,format=yuv420p[v]`;
    ffmpeg(['-ss', String(from), '-t', String(long), '-i', file, '-filter_complex', graph, '-map', '[v]', '-an', ...H264, '-crf', '27', out]);
    const still = nameFor(out, 'first', undefined, '.jpg');
    ffmpeg(['-i', out, '-frames:v', '1', '-q:v', '4', still]);
    const name = (f) => basename(f);
    return {
      out, expect: { seconds: long - fade, hasSound: false },
      note: `${statSync(out).size > 4 * (1 << 20) ? 'Over 4 MB is slow on a phone: make it shorter, or --width 960. ' : ''}On the page, with the folder you put them in:\n` +
        `  <video autoplay muted loop playsinline poster="${name(still)}" src="${name(out)}" aria-hidden="true"></video>\n` +
        '  For people who turned motion off, show the still picture instead (prefers-reduced-motion).',
    };
  },
  info([file]) { return { out: file, expect: null }; },
};

// --- looking at what came out ----------------------------------------------------------------
/** What is wrong with a finished file, and pictures from it to look at. */
export function check(file, expect, { at, cwd = process.cwd() } = {}) {
  const v = look(file);
  const problems = [];
  if (expect) {
    if (Math.abs(v.seconds - expect.seconds) > Math.max(0.5, expect.seconds * 0.02)) problems.push(`it is ${clock(v.seconds)} long, and should be ${clock(expect.seconds)}`);
    if (expect.hasSound && !v.hasSound) problems.push('the sound is gone');
    if (expect.atMost && v.bytes > expect.atMost) problems.push(`it is ${size(v.bytes)}, over what was asked`);
  }
  let loud = null;
  if (v.hasSound) {
    const log = ffmpeg(['-i', file, '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-']);
    loud = Number(/mean_volume: (-?[\d.]+) dB/.exec(log)?.[1] ?? NaN);
    const top = Number(/max_volume: (-?[\d.]+) dB/.exec(log)?.[1] ?? NaN);
    if (top < -50) problems.push('its sound is silent');
    else if (loud < -35) problems.push('its sound is very quiet');
  }
  const files = [];
  if (v.hasVideo) {
    const dark = ffmpeg(['-i', file, '-map', '0:v:0', '-vf', 'scale=320:-2,blackdetect=d=1:pix_th=0.08', '-an', '-f', 'null', '-']);
    for (const m of dark.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)) problems.push(`it is black from ${clock(Number(m[1]))} to ${clock(Number(m[2]))}`);
    const dir = join(cwd, LOOKS);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '..', '.gitignore'), '# Mellu.mate: pictures Claude took to check its work.\n*\n');
    const moments = at?.length ? at : [0.03, 0.35, 0.65, 0.97].map((p) => v.seconds * p);
    for (const [i, t] of moments.entries()) {
      const picture = join(dir, `${i + 1}.jpg`);
      ffmpeg(['-ss', String(Math.max(0, Math.min(t, v.seconds - 0.1))), '-i', file, '-frames:v', '1', '-vf', "scale='min(960,iw)':-2", '-q:v', '4', picture]);
      if (existsSync(picture)) files.push(`${LOOKS}/${i + 1}.jpg`);
    }
  }
  return { ...v, loud, problems, files };
}

export function parse(argv) {
  const [job, ...rest] = argv;
  const files = [];
  const o = {};
  for (let i = 0; i < rest.length; i += 1) {
    const m = /^--(from|to|mb|srt|out|width|font)$/.exec(rest[i]);
    if (m) {
      if (rest[i + 1] === undefined) throw new Say(`${rest[i]} needs a value.`);
      o[m[1]] = rest[i += 1];
    } else if (rest[i].startsWith('--')) throw new Say(`There is no ${rest[i]}.`);
    else files.push(rest[i]);
  }
  if (!Object.hasOwn(JOBS, job ?? '') || !files.length) throw Object.assign(new Say(`Usage: node video.mjs ${Object.keys(JOBS).join(' | ')} <file> [...]`), { code: 2 });
  if (job !== 'join' && files.length > 1) throw new Say(`${job} takes one file. Put a name with spaces in quotes.`);
  return { job, files, o };
}

function main() {
  try {
    const { job, files, o } = parse(process.argv.slice(2));
    const done = JOBS[job](files, o);
    const r = check(done.out, done.expect, { at: done.at });
    console.log(`${job === 'info' ? '' : 'Made: '}${done.out.replaceAll('\\', '/')}`);
    console.log(`  ${clock(r.seconds)} long, ${size(r.bytes)}${r.hasVideo ? `, ${r.width}x${r.height}` : ''}, ${r.hasSound ? `with sound (average ${r.loud} dB)` : 'no sound'}`);
    if (done.note) console.log(`  ${done.note}`);
    for (const p of r.problems) console.log(`  PROBLEM: ${p}`);
    if (r.files.length) console.log(`\nNothing is checked until you Read these pictures from it:\n${r.files.map((f) => `  ${f}`).join('\n')}`);
    return r.problems.length && job !== 'info' ? 1 : 0;
  } catch (e) {
    if (!(e instanceof Say)) throw e;
    console.error(e.message);
    return e.code ?? 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
