import { FolderInput, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import * as act from '@/app/actions';
import type { AppProps } from '@/app/registry';
import { useSystem } from '@/app/systemStore';
import type { FsNode } from '@/app/systemTypes';
import { Button, Empty, IconButton, Slider } from '@/components/ui';
import { pickFiles, urlForRef } from '@/services/assets';
import { fileType, isTrashed, MUSIC } from '@/services/filesystem';
import { TRACKS, trackUrl } from '@/services/music';

const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
interface Track { id: string; title: string; artist: string; note: string; hue: [string, string]; node: FsNode }
const toTrack = (n: FsNode): Track => { const t = TRACKS.find((x) => n.ref === `track:${x.id}`); return t ? { ...t, id: n.id, node: n } : { id: n.id, title: n.name.replace(/\.[^.]+$/, ''), artist: 'Imported audio', note: 'Stored in this browser', hue: ['#5b8cff', '#6fbf8b'], node: n }; };
function Cover({ t, size, spin }: { t: Track; size: number; spin?: boolean }) { return <span className="cover" data-spin={spin || undefined} style={{ width: size, height: size, '--a': t.hue[0], '--b': t.hue[1] } as React.CSSProperties} aria-hidden><i /><i /><i /></span>; }

export default function MediaPlayer({ win }: AppProps) {
  const fs = useSystem((s) => s.fs), volume = useSystem((s) => s.settings.volume), muted = useSystem((s) => s.settings.muted);
  const list = useMemo(() => Object.values(fs).filter((n) => fileType(n) === 'audio' && n.ref && !isTrashed(fs, n.id)).sort((a, b) => a.created - b.created).map(toTrack), [fs]);
  const [id, setId] = useState<string | null>(win.params.fileId || null), [playing, setPlaying] = useState(false), [loading, setLoading] = useState(false), [pos, setPos] = useState(0), [dur, setDur] = useState(0), [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('all'), [shuffle, setShuffle] = useState(false), [error, setError] = useState('');
  const audio = useRef<HTMLAudioElement>(null), want = useRef(false), cur = list.find((t) => t.id === id) ?? list[0] ?? null;
  const curId = cur?.id, curRef = cur?.node.ref;
  useEffect(() => { if (win.params.fileId) { want.current = true; setId(win.params.fileId); } }, [win.params.fileId, win.params.nonce]);
  useEffect(() => { if (audio.current) audio.current.volume = muted ? 0 : volume / 100; }, [volume, muted]);
  useEffect(() => { act.setWindowTitle(win.id, cur && playing ? `${cur.title} - Media Player` : 'Media Player'); }, [win.id, cur, playing]);
  useEffect(() => {
    const el = audio.current;
    if (!el || !curRef) return;
    let live = true;
    setLoading(true); setError(''); setPos(0); setDur(0); el.pause();
    (curRef.startsWith('track:') ? trackUrl(curRef.slice(6)) : urlForRef(curRef)).then((u) => {
      if (!live) return;
      setLoading(false);
      if (!u) { setError('This file’s data is no longer in browser storage.'); return; }
      el.src = u;
      if (want.current) el.play().catch(() => setPlaying(false));
    }).catch(() => { if (live) { setLoading(false); setError('This track couldn’t be prepared.'); } });
    return () => { live = false; };
  }, [curId, curRef]);
  // Closing the window must stop playback immediately.
  useEffect(() => { const el = audio.current; return () => { el?.pause(); el?.removeAttribute('src'); }; }, []);
  const toggle = () => { const el = audio.current; if (!el || !cur) return; if (playing) { want.current = false; el.pause(); } else { want.current = true; if (el.src) void el.play().catch(() => setError('The browser blocked playback. Press play again.')); } };
  const jump = (d: 1 | -1, auto = false) => {
    const el = audio.current;
    if (!cur || !el) return;
    if (d < 0 && el.currentTime > 3) { el.currentTime = 0; return; }
    const i = list.indexOf(cur);
    if (auto && repeat === 'one' || list.length === 1) { el.currentTime = 0; if (!auto || repeat !== 'off') void el.play(); return; }
    if (auto && repeat === 'off' && !shuffle && i === list.length - 1) { want.current = false; return; }
    const n = shuffle ? (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length : (i + d + list.length) % list.length;
    if (auto) want.current = true;
    setId(list[n].id);
  };
  const importAudio = async () => { const f = await pickFiles('audio/*'); if (f.length) { const out = await act.importFiles(f, MUSIC, 'audio'); if (out[0]) { want.current = false; setId(out[0].id); } } };
  const onKey = (e: KeyboardEvent) => { if (e.key === ' ' && !(e.target as HTMLElement).closest('button, input')) { e.preventDefault(); toggle(); } };
  return (
    <div className="media" tabIndex={-1} data-autofocus onKeyDown={onKey} style={cur ? ({ '--a': cur.hue[0], '--b': cur.hue[1] } as React.CSSProperties) : undefined}>
      <audio ref={audio} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDur(e.currentTarget.duration)} onEnded={() => jump(1, true)} onError={() => { if (audio.current?.src) setError('This browser can’t play that format.'); }} />
      {!cur ? <Empty art="music" title="No music yet" action={<Button variant="primary" onClick={() => void importAudio()}><FolderInput size={15} />Import audio</Button>}>Choose audio from your device. It’s copied into this browser and nowhere else.</Empty> : <>
        <div className="media-main">
          <section className="now"><Cover t={cur} size={190} spin={playing} /><div><h2 className="truncate">{cur.title}</h2><p>{cur.artist}</p><small>{error || (loading ? 'Synthesizing audio…' : cur.note)}</small></div></section>
          <section className="queue"><div className="head-row"><h3>Tracks</h3><Button variant="ghost" onClick={() => void importAudio()}><FolderInput size={15} />Import</Button></div>
            <ol className="scroll">{list.map((t) => <li key={t.id}><button type="button" className="result" aria-current={t.id === cur.id || undefined} onClick={() => { if (t.id === cur.id) toggle(); else { want.current = true; setId(t.id); } }} onContextMenu={(e) => act.openMenu(e, [{ label: 'Play', onSelect: () => { want.current = true; setId(t.id); } }, { label: 'Show in File Explorer', onSelect: () => { act.openApp('explorer', { folderId: t.node.parentId! }); } }, { label: 'Delete', danger: true, onSelect: () => act.trashItems([t.id]) }], t.title)}><Cover t={t} size={36} /><span className="grow"><span className="truncate" style={{ display: 'block' }}>{t.title}</span><small>{t.artist}</small></span>{t.id === cur.id && playing && <span className="eq" aria-label="Playing"><i /><i /><i /></span>}</button></li>)}</ol></section>
        </div>
        <footer className="transport"><div className="seek num"><span>{mmss(pos)}</span><Slider label="Position" max={dur || 1} step={0.1} value={Math.min(pos, dur || 1)} valueText={`${mmss(pos)} of ${mmss(dur)}`} onChange={(v) => { if (audio.current && dur) { audio.current.currentTime = v; setPos(v); } }} /><span>{mmss(dur)}</span></div>
          <div className="row"><IconButton label="Shuffle" on={shuffle} onClick={() => setShuffle(!shuffle)}><Shuffle size={16} /></IconButton><IconButton label="Previous" onClick={() => jump(-1)}><SkipBack size={18} /></IconButton><button type="button" className="play" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>{playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}</button><IconButton label="Next" onClick={() => { want.current = playing; jump(1); }}><SkipForward size={18} /></IconButton><IconButton label={`Repeat: ${repeat}`} on={repeat !== 'off'} onClick={() => setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off')}>{repeat === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}</IconButton>
            <span className="media-vol"><IconButton label={muted ? 'Unmute' : 'Mute'} onClick={() => act.updateSettings({ muted: !muted })}>{muted || !volume ? <VolumeX size={17} /> : <Volume2 size={17} />}</IconButton><Slider label="Volume" value={muted ? 0 : volume} onChange={act.setVolume} /></span></div></footer>
      </>}
    </div>
  );
}
