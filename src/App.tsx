import { useCallback, useEffect, useRef, useState } from 'react';
import { ALL_MAPS, Biome, WEATHER, WeatherId } from './game/biomes';
import { Game, Hud, Quality, ReviewGroup } from './game/game';

const ICON: Record<string, string> = { temperada: '🌲', nevada: '🏔️', deserto: '🏜️', tropical: '🌴', europeu: '🌾', rochosas: '⛰️', brasil: '🐂', escandinava: '❄️', vulcanica: '🌋', costa: '🌊', lab: '🧪' };
const fmt = (t: number) => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`; };

function Speedo({ h }: { h: Hud }) {
  const rpmFrac = Math.min(1, h.rpm / 8000);
  const R = 74, C = 2 * Math.PI * R, arc = 0.75;
  return (
    <div className="relative h-48 w-48 select-none">
      <svg viewBox="0 0 180 180" className="absolute inset-0 -rotate-[225deg]">
        <circle cx="90" cy="90" r="82" fill="rgba(8,8,10,0.62)" stroke="rgba(255,255,255,0.08)" />
        <circle cx="90" cy="90" r={R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="9" strokeDasharray={`${C * arc} ${C}`} strokeLinecap="round" />
        <circle cx="90" cy="90" r={R} fill="none" stroke={rpmFrac > 0.86 ? '#ff3b30' : '#ffffff'} strokeWidth="9" strokeDasharray={`${C * arc * rpmFrac} ${C}`} strokeLinecap="round" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-6xl font-bold leading-none text-white tabular-nums" style={{ fontFamily: 'ui-monospace, monospace' }}>{Math.round(h.gear === 'R' ? h.speed : h.speed) }</div>
        <div className="mt-1 text-[10px] tracking-[0.3em] text-white/60">KM/H</div>
        <div className="mt-1 flex items-baseline gap-2"><span className="text-3xl font-semibold text-amber-300">{h.gear}</span><span className="text-xs text-white/50">{Math.round(h.rpm / 10) * 10} rpm</span></div>
      </div>
    </div>
  );
}

function Minimap({ game, h }: { game: Game; h: Hud }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext('2d')!;
    const w = game.world;
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (let i = 0; i < w.N; i += 5) { minx = Math.min(minx, w.xs[i]); maxx = Math.max(maxx, w.xs[i]); minz = Math.min(minz, w.zs[i]); maxz = Math.max(maxz, w.zs[i]); }
    const W = c.width, H = c.height, pad = 14;
    const sc = Math.min((W - pad * 2) / Math.max(1, maxx - minx), (H - pad * 2) / Math.max(1, maxz - minz));
    const tx = (x: number) => W - pad - (x - minx) * sc - ((W - pad * 2) - (maxx - minx) * sc) / 2;
    const tz = (z: number) => H - pad - (z - minz) * sc;
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath();
    for (let i = 0; i < w.N; i += 3) { const X = tx(w.xs[i]), Z = tz(w.zs[i]); i ? ctx.lineTo(X, Z) : ctx.moveTo(X, Z); }
    ctx.stroke();
    const upto = Math.floor((h.progress + 70) / 2);
    ctx.strokeStyle = '#ffd34a'; ctx.beginPath();
    for (let i = 0; i < Math.min(w.N, upto); i += 3) { const X = tx(w.xs[i]), Z = tz(w.zs[i]); i ? ctx.lineTo(X, Z) : ctx.moveTo(X, Z); }
    ctx.stroke();
    ctx.fillStyle = '#ff3b30'; ctx.beginPath(); ctx.arc(tx(h.px), tz(h.pz), 4.5, 0, 7); ctx.fill();
  }, [game, h.px, h.pz, h.progress]);
  return <canvas ref={ref} width={190} height={250} className="h-[200px] w-[150px] rounded-xl bg-black/45 backdrop-blur" />;
}

function HudView({ game, h, onMenu }: { game: Game; h: Hud; onMenu: () => void }) {
  const frac = Math.min(1, h.progress / h.length);
  return (
    <div className="pointer-events-none fixed inset-0 text-white">
      <div className="absolute left-5 top-4 rounded-lg bg-black/45 px-4 py-2 backdrop-blur">
        <div className="text-3xl font-bold tabular-nums" style={{ fontFamily: 'ui-monospace, monospace' }}>{fmt(h.time)}</div>
        <div className="text-[11px] text-white/60">{(h.progress / 1000).toFixed(2)} / {(h.length / 1000).toFixed(2)} km {h.best ? `· melhor ${fmt(h.best)}` : ''}</div>
      </div>
      <div className="absolute left-5 top-[88px] h-[38vh] w-1.5 overflow-hidden rounded bg-white/15">
        <div className="absolute bottom-0 w-full bg-amber-400" style={{ height: `${frac * 100}%` }} />
      </div>
      <div className="absolute right-5 top-4 flex flex-col items-end gap-1 text-xs">
        <div className="rounded bg-black/45 px-3 py-1 backdrop-blur">☁ {h.weather}</div>
        <div className="rounded bg-black/45 px-3 py-1 backdrop-blur">Superfície: <b>{h.surface || '—'}</b></div>
        <div className="rounded bg-black/45 px-3 py-1 backdrop-blur">Umidade {Math.round(h.wet * 100)}% · Sujeira {Math.round(h.dirt * 100)}%</div>
        <div className="rounded bg-black/45 px-3 py-1 backdrop-blur">Lente suja {Math.round(h.lens * 100)}% · FOV {h.fovName} {Math.round(h.fovDeg)}° · Blur {h.mb ? 'ON' : 'OFF'}</div>
        <div className="rounded bg-black/45 px-3 py-1 backdrop-blur">Dano <span className="inline-block h-1.5 w-20 overflow-hidden rounded bg-white/20 align-middle"><span className="block h-full bg-red-500" style={{ width: `${h.damage * 100}%` }} /></span></div>
        <div className="rounded bg-black/30 px-3 py-1 text-[10px] text-white/70">{h.fps.toFixed(0)} fps · assist {h.assist ? 'ON' : 'OFF'}</div>
      </div>
      {/* notas do co-piloto */}
      <div className="absolute left-1/2 top-16 flex -translate-x-1/2 flex-col items-center gap-1">
        {h.notes.slice(0, 2).map((n, i) => (
          <div key={i} className={`flex items-center gap-3 rounded-lg bg-black/50 px-4 py-1.5 backdrop-blur ${i ? 'scale-90 opacity-70' : ''}`}>
            <span className="text-2xl">{n.dir > 0 ? '⬅' : '➡'}</span>
            <span className={`text-2xl font-bold ${n.sev <= 2 ? 'text-red-400' : n.sev <= 4 ? 'text-amber-300' : 'text-white'}`}>{n.sev}</span>
            <span className="text-sm text-white/70">{n.sev === 1 ? 'GRAMPO' : n.sev <= 2 ? 'fechada' : n.sev <= 4 ? 'média' : 'rápida'} · {Math.round(n.dist / 10) * 10} m</span>
          </div>
        ))}
      </div>
      <div className="absolute bottom-5 left-5"><Minimap game={game} h={h} /></div>
      <div className="absolute bottom-5 right-5"><Speedo h={h} /></div>
      {h.state === 'ready' && <div className="absolute inset-0 flex items-center justify-center"><div className="text-[160px] font-black text-white drop-shadow-[0_6px_30px_rgba(0,0,0,0.7)]">{h.countdown > 0 ? Math.ceil(h.countdown - 0.4) > 0 ? Math.ceil(h.countdown - 0.4) : 'GO!' : ''}</div></div>}
      {h.flipped && <div className="absolute left-1/2 top-1/2 -translate-x-1/2 rounded-xl bg-black/60 px-6 py-3 text-xl">Capotado — pressione <b>R</b> para voltar à pista (+8 s)</div>}
      {h.state === 'finished' && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-sm">
          <div className="w-[420px] rounded-2xl bg-neutral-900/95 p-8 text-center shadow-2xl">
            <div className="text-xs tracking-[0.4em] text-amber-300">PROVA CONCLUÍDA</div>
            <div className="my-3 text-5xl font-black tabular-nums">{fmt(h.time)}</div>
            <div className="mb-4 space-y-1 text-sm text-white/70">{h.splits.map((s, i) => <div key={i}>Parcial {i + 1}: {fmt(s)}</div>)}<div>Dano: {Math.round(h.damage * 100)}%</div></div>
            <div className="flex justify-center gap-3"><button className="rounded-lg bg-amber-400 px-5 py-2 font-semibold text-black" onClick={() => game.restart()}>Correr de novo</button><button className="rounded-lg bg-white/10 px-5 py-2" onClick={onMenu}>Menu</button></div>
          </div>
        </div>
      )}
      {h.paused && (
        <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-[460px] rounded-2xl bg-neutral-900/95 p-8 shadow-2xl">
            <div className="mb-4 text-center text-2xl font-bold">Pausado</div>
            <Controls />
            <div className="mt-5 flex justify-center gap-3"><button className="rounded-lg bg-amber-400 px-5 py-2 font-semibold text-black" onClick={() => { game.paused = false; }}>Continuar</button><button className="rounded-lg bg-white/10 px-5 py-2" onClick={() => game.restart()}>Reiniciar</button><button className="rounded-lg bg-white/10 px-5 py-2" onClick={onMenu}>Menu</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

function Controls() {
  const rows: [string, string][] = [['W / ↑', 'Acelerar'], ['S / ↓', 'Frear / ré'], ['A D / ← →', 'Direção'], ['Espaço', 'Freio de mão'], ['R', 'Voltar à pista'], ['C  ·  + / −', 'Distância da câmera'], ['T', 'Alternar clima'], ['B', 'Motion blur on/off'], ['X', 'Limpar a lente (lama/chuva)'], ['F', 'Campo de visão (FOV)'], ['G', 'Assistências (tração/contra-esterço)'], ['M', 'Som'], ['Esc / P', 'Pausar']];
  return <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><span className="font-mono text-amber-300">{k}</span><span className="text-white/70">{v}</span></div>)}</div>;
}

function ReviewPanel({ game, onClose }: { game: Game; onClose: () => void }) {
  const [rev, setRev] = useState<ReviewGroup[]>(() => game.review());
  useEffect(() => { const t = setInterval(() => setRev(game.review()), 1000); return () => clearInterval(t); }, [game]);
  return (
    <div className="pointer-events-auto fixed right-4 top-16 z-20 max-h-[80vh] w-[430px] overflow-auto rounded-xl bg-neutral-950/90 p-4 text-xs text-white shadow-2xl backdrop-blur">
      <div className="mb-2 flex items-center justify-between"><b className="text-sm">Revisão dos 8 agentes — {game.world.biome.name}</b><button onClick={onClose} className="rounded bg-white/10 px-2 py-0.5">fechar</button></div>
      {rev.map((g) => (
        <div key={g.agent} className="mb-3">
          <div className="font-semibold text-amber-300">{g.agent}</div><div className="mb-1 text-white/40">{g.role}</div>
          {g.items.map((it) => <div key={it.label} className="flex gap-2 py-0.5"><span className={it.ok ? 'text-emerald-400' : 'text-red-400'}>{it.ok ? '✔' : '✖'}</span><span><b>{it.label}.</b> <span className="text-white/60">{it.detail}</span></span></div>)}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [screen, setScreen] = useState<'menu' | 'loading' | 'play'>('menu');
  const [sel, setSel] = useState(0);
  const [weather, setWeather] = useState<'dynamic' | WeatherId>('dynamic');
  const [quality, setQuality] = useState<Quality>('medium');
  const [prog, setProg] = useState({ p: 0, msg: '' });
  const [hud, setHud] = useState<Hud | null>(null);
  const [showRev, setShowRev] = useState(false);
  const [hideHud, setHideHud] = useState(false);
  const [err, setErr] = useState('');
  const [session, setSession] = useState(0);
  const gameRef = useRef<Game | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timer = useRef<number>(0);

  const stop = useCallback(() => {
    clearInterval(timer.current);
    gameRef.current?.dispose(); gameRef.current = null;
    setHud(null); setShowRev(false); setSession((s) => s + 1); setScreen('menu');
  }, []);

  const launch = async () => {
    if (!canvasRef.current) return;
    setErr(''); setScreen('loading'); setProg({ p: 0, msg: 'Iniciando…' });
    const biome: Biome = ALL_MAPS[sel];
    try {
      const g = new Game({ canvas: canvasRef.current, biome, weather, quality, onProgress: (p, msg) => setProg({ p, msg }) });
      gameRef.current = g;
      await g.init();
      g.start();
      setScreen('play');
      timer.current = window.setInterval(() => setHud(g.getHud()), 80);
    } catch (e: any) {
      console.error(e); setErr(String(e?.message ?? e)); gameRef.current?.dispose(); gameRef.current = null; setSession((s) => s + 1); setScreen('menu');
    }
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const g = gameRef.current; if (!g || screen !== 'play') return;
      if (e.code === 'Escape' || e.code === 'KeyP') g.paused = !g.paused;
      if (e.code === 'KeyH') setHideHud((v) => !v);
      if (e.code === 'KeyV') setShowRev((v) => !v);
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, [screen]);
  useEffect(() => () => { clearInterval(timer.current); gameRef.current?.dispose(); }, []);

  const b = ALL_MAPS[sel];
  return (
    <div className="fixed inset-0 overflow-hidden bg-black text-white">
      <canvas key={session} ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {screen === 'play' && hud && gameRef.current && !hideHud && <HudView game={gameRef.current} h={hud} onMenu={stop} />}
      {screen === 'play' && gameRef.current && (
        <div className="pointer-events-none fixed bottom-2 left-1/2 -translate-x-1/2 text-[11px] text-white/45">V: revisão · H: HUD · Esc: pausa · C: câmera · T: clima · B: motion blur · X: limpar lente · F: FOV</div>
      )}
      {screen === 'play' && showRev && gameRef.current && <ReviewPanel game={gameRef.current} onClose={() => setShowRev(false)} />}
      {screen === 'loading' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center" style={{ background: `linear-gradient(160deg, ${b.art[0]}, #050505 70%)` }}>
          <div className="mb-2 text-xs tracking-[0.5em] text-white/50">REAL RALLY</div>
          <div className="mb-6 text-4xl font-black">{ICON[b.id]} {b.name}</div>
          <div className="h-2 w-[420px] overflow-hidden rounded bg-white/10"><div className="h-full rounded bg-amber-400 transition-all" style={{ width: `${prog.p * 100}%` }} /></div>
          <div className="mt-4 h-5 text-sm text-white/60">{prog.msg}</div>
        </div>
      )}
      {screen === 'menu' && (
        <div className="absolute inset-0 z-20 overflow-auto" style={{ background: `radial-gradient(1200px 700px at 70% 10%, ${b.art[1]}55, transparent), linear-gradient(160deg, ${b.art[0]}, #060606 75%)` }}>
          <div className="mx-auto max-w-6xl px-6 py-8">
            <div className="flex items-end justify-between">
              <div><div className="text-xs tracking-[0.6em] text-amber-300">SIMULADOR DE RALLY</div><h1 className="text-5xl font-black tracking-tight md:text-6xl">REAL RALLY</h1><p className="mt-2 max-w-xl text-sm text-white/60">Terrenos procedurais, lama dinâmica, florestas densas, clima que muda a física. Dez mapas, pistas de 5–6 km, física de suspensão independente.</p></div>
              <button disabled={false} onClick={launch} className="rounded-xl bg-amber-400 px-8 py-4 text-lg font-bold text-black shadow-lg shadow-amber-500/30 transition hover:scale-105">▶ CORRER</button>
            </div>
            {err && <div className="mt-4 rounded bg-red-900/60 p-3 text-sm">Erro: {err}</div>}
            <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
              {ALL_MAPS.map((m, i) => (
                <button key={m.id} onClick={() => setSel(i)} className={`group relative h-36 overflow-hidden rounded-xl text-left transition ${sel === i ? 'ring-2 ring-amber-300' : 'opacity-85 hover:opacity-100'}`} style={{ background: `linear-gradient(135deg, ${m.art[0]}, ${m.art[1]} 60%, ${m.art[2]})` }}>
                  <div className="absolute right-2 top-1 text-5xl opacity-90 drop-shadow">{ICON[m.id]}</div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3"><div className="font-bold leading-tight">{m.name}</div><div className="text-[10px] text-white/60">{(m.track.length / 1000).toFixed(1)} km · {m.cold ? 'frio' : m.id === 'deserto' ? 'seco' : 'úmido'}</div></div>
                </button>
              ))}
            </div>
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              <div className="rounded-xl bg-black/40 p-4 backdrop-blur"><div className="mb-1 text-xs text-amber-300">MAPA SELECIONADO</div><div className="text-xl font-bold">{b.name}</div><p className="mt-1 text-sm text-white/65">{b.tagline}</p></div>
              <div className="rounded-xl bg-black/40 p-4 backdrop-blur">
                <div className="mb-2 text-xs text-amber-300">CLIMA</div>
                <div className="flex flex-wrap gap-2">
                  {(['dynamic', 'clear', 'partly', 'overcast', 'fog', 'lightRain', 'storm'] as const).map((w) => <button key={w} onClick={() => setWeather(w)} className={`rounded-full px-3 py-1 text-xs ${weather === w ? 'bg-amber-400 text-black' : 'bg-white/10'}`}>{w === 'dynamic' ? 'Dinâmico' : WEATHER[w].label}</button>)}
                </div>
                <div className="mb-2 mt-4 text-xs text-amber-300">QUALIDADE GRÁFICA</div>
                <div className="flex gap-2">{(['low', 'medium', 'high'] as const).map((q) => <button key={q} onClick={() => setQuality(q)} className={`rounded-full px-3 py-1 text-xs ${quality === q ? 'bg-amber-400 text-black' : 'bg-white/10'}`}>{q === 'low' ? 'Baixa' : q === 'medium' ? 'Média' : 'Alta'}</button>)}</div>
              </div>
              <div className="rounded-xl bg-black/40 p-4 backdrop-blur"><div className="mb-2 text-xs text-amber-300">CONTROLES</div><Controls /></div>
            </div>
            <p className="mt-6 text-xs text-white/35">Dica: comece pela “Área de Teste — Lama” para validar a qualidade do terreno, da lama e da física. Pressione V durante a corrida para ver a revisão dos 8 agentes.</p>
          </div>
        </div>
      )}
    </div>
  );
}
