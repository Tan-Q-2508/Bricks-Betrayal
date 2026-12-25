// The first screen: your name, then make a room or join one.
import { useState } from 'preact/hooks';
import { REALMS } from '../../engine/defs';
import { mapById } from '../../engine/maps';
import { createRoom, enter, roomExists } from '../net';
import { play, wakeSound } from '../sound';
import { S, keep, open, set } from '../store';
import { showcase, nextShow } from '../show';
import { Btn, goFull } from './bits';

const saved = () => { try { return localStorage.getItem('bb.room') ?? ''; } catch { return ''; } }, invite = () => { const c = location.hash.replace('#', '').toUpperCase(); return /^[A-Z]{4}$/.test(c) ? c : ''; };
export async function go(code: string, name: string): Promise<string> { const err = await enter(code, name); if (err) return err; keep('bb.name', S.name); keep('bb.room', code); history.replaceState(null, '', `#${code}`); return ''; }
export function Home() {
  const inv = invite(), last = saved(), [name, setName] = useState(S.name), [code, setCode] = useState(inv), [err, setErr] = useState(''), [busy, setBusy] = useState(''), m = mapById(showcase());
  const run = async (what: string, f: () => Promise<string>) => { wakeSound(); const n = name.trim(); if (!n) { setErr('Type your name first.'); document.getElementById('name')?.focus(); return; } if (S.opts.full) goFull(); setErr(''); setBusy(what); try { const e = await f(); if (e) { setErr(e); play('no'); } } catch (x) { setErr((x as Error).message || 'Something went wrong. Try again.'); } setBusy(''); };
  const make = () => run('make', async () => go(await createRoom(), name.trim())), join = (c: string) => run('join', async () => { if (!/^[A-Z]{4}$/.test(c)) return 'A room code has 4 letters.'; if (!(await roomExists(c))) return `There is no room ${c} right now. Ask for the code again, or create a room.`; return go(c, name.trim()); });
  return <main class="home"><div class="lead" data-pad="l"><h1>Bricks <span>&amp; Betrayal</span></h1><p class="tag">Settle an island that fights back.</p>
    <form class="box" onSubmit={(e) => { e.preventDefault(); void (inv || code.length === 4 ? join(code || inv) : make()); }}>
      <label for="name">Your name</label><input id="name" value={name} maxLength={12} autocomplete="nickname" autocapitalize="words" spellcheck={false} placeholder="Up to 12 letters" onInput={(e) => { setName(e.currentTarget.value); setErr(''); }} />
      {inv ? <><Btn k="main big" n={busy === 'join' ? 'Joining…' : `Join room ${inv}`} off={!!busy} on={() => join(inv)} /><Btn k="quiet" n="Create my own room instead" off={!!busy} on={make} /></>
        : <><Btn k="main big" n={busy === 'make' ? 'Opening a room…' : 'Create a room'} off={!!busy} on={make} /><div class="join"><label for="code">Or join with a code</label><div><input id="code" class="code" value={code} maxLength={4} autocomplete="off" autocapitalize="characters" spellcheck={false} placeholder="ABCD" onInput={(e) => { setCode(e.currentTarget.value.toUpperCase().replace(/[^A-Z]/g, '')); setErr(''); }} /><Btn n={busy === 'join' ? 'Joining…' : 'Join'} off={!!busy || code.length < 4} on={() => join(code)} /></div></div></>}
      {last && last !== inv && <Btn k="quiet" ic="back" n={`Back to room ${last}`} off={!!busy} on={() => join(last)} />}
      <p class="err" role="alert">{err || S.gone}</p></form></div>
    <div class="corner tr"><Btn k="glass" ic="book" n="How to play" on={() => open('rules')} /><Btn k="glass" ic="gear" title="Options" on={() => open('options')} /></div>
    {m && <button type="button" class="where" onClick={() => { play('tap'); nextShow(); set({}); }} title="Show another map"><b>{m.name}</b><span>{REALMS[m.realm].name}. Tap for another map</span></button>}</main>;
}
