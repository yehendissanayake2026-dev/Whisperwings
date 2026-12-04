import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Pause, Play, RotateCcw, Upload, Link2 } from 'lucide-react';
import { ZeldaGameEngine } from './game/GameEngine';
import { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  hp: 12,
  maxHp: 12,
  stamina: 100,
  maxStamina: 100,
  rupees: 0,
  shards: 0,
  totalShards: 3,
  keys: 0,
  gateOpen: false,
  lockedTargetName: null,
  interactPrompt: null,
  dialogueSpeaker: null,
  dialogueText: null,
  bannerText: null,
  bossName: null,
  bossHp: 18,
  bossMaxHp: 18,
  regionName: 'Emerald Valley',
  customHeroModelName: null,
  customModelStatus: null,
  muted: false,
};

function HeartIcon({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
      <defs>
        <clipPath id="half-heart">
          <rect x="0" y="0" width="12" height="24" />
        </clipPath>
      </defs>
      {/* Empty outline */}
      <path
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        fill="#1e2822"
        stroke="#c9a84c"
        strokeWidth="1.4"
      />
      {state === 'full' && (
        <path
          d="M12 20.1l-1.2-1.1C6 14.65 3.1 11.9 3.1 8.55 3.1 6.1 5 4.2 7.45 4.2c1.45 0 2.85.75 3.65 1.9l.9 1.25.9-1.25c.8-1.15 2.2-1.9 3.65-1.9 2.45 0 4.35 1.9 4.35 4.35 0 3.35-2.9 6.1-7.7 10.45L12 20.1z"
          fill="#e23b4a"
        />
      )}
      {state === 'half' && (
        <path
          d="M12 20.1l-1.2-1.1C6 14.65 3.1 11.9 3.1 8.55 3.1 6.1 5 4.2 7.45 4.2c1.45 0 2.85.75 3.65 1.9l.9 1.25.9-1.25c.8-1.15 2.2-1.9 3.65-1.9 2.45 0 4.35 1.9 4.35 4.35 0 3.35-2.9 6.1-7.7 10.45L12 20.1z"
          fill="#e23b4a"
          clipPath="url(#half-heart)"
        />
      )}
    </svg>
  );
}

function RupeeSvg() {
  return (
    <svg viewBox="0 0 24 32" className="w-4 h-5">
      <polygon points="12,1 22,8 22,24 12,31 2,24 2,8" fill="#2be06c" stroke="#c9a84c" strokeWidth="1.6" />
      <polygon points="12,5 18,10 18,22 12,27 6,22 6,10" fill="#7cf7a6" opacity="0.45" />
    </svg>
  );
}

function ShardSvg({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5">
      <polygon
        points="12,2 20,12 12,22 4,12"
        fill={filled ? '#ffd447' : '#1b241f'}
        stroke="#c9a84c"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function SuncrestTitleEmblem() {
  return (
    <svg viewBox="0 0 380 120" className="w-full max-w-[440px] mx-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]">
      {/* Golden Triforce-inspired Sacred Crest */}
      <g transform="translate(190, 32)">
        <polygon points="0,-24 14,0 -14,0" fill="#eab949" stroke="#fff3c4" strokeWidth="1.2" />
        <polygon points="-15,2 -1,26 -29,26" fill="#eab949" stroke="#fff3c4" strokeWidth="1.2" />
        <polygon points="15,2 29,26 1,26" fill="#eab949" stroke="#fff3c4" strokeWidth="1.2" />
        <line x1="-64" y1="12" x2="-36" y2="12" stroke="#c9a84c" strokeWidth="1.6" />
        <line x1="36" y1="12" x2="64" y2="12" stroke="#c9a84c" strokeWidth="1.6" />
      </g>
      <text
        x="190"
        y="92"
        textAnchor="middle"
        fill="#f9f3df"
        fontSize="42"
        fontWeight="700"
        letterSpacing="6"
        style={{ fontFamily: 'Cinzel, Georgia, serif' }}
      >
        VERDANTIA
      </text>
      <text
        x="190"
        y="114"
        textAnchor="middle"
        fill="#dfc16d"
        fontSize="12"
        fontWeight="600"
        letterSpacing="4.5"
        style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
      >
        ECHOES OF THE SUNCREST
      </text>
    </svg>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ZeldaGameEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [githubUrl, setGithubUrl] = useState('');

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new ZeldaGameEngine(mountRef.current, setHud);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const totalHearts = Math.ceil(hud.maxHp / 2);
  const hearts = Array.from({ length: totalHearts }, (_, i) => {
    const val = hud.hp - i * 2;
    if (val >= 2) return 'full';
    if (val === 1) return 'half';
    return 'empty';
  });

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubUrl.trim() || !engineRef.current) return;
    engineRef.current.loadHeroGltf(githubUrl.trim());
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !engineRef.current) return;
    engineRef.current.loadHeroGltf(file, file.name);
    e.target.value = '';
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b120e]">
      {/* Isolated WebGL Canvas Mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* TITLE SCREEN */}
      {hud.phase === 'title' && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-between py-14 px-6 pointer-events-auto"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,14,10,0.45) 0%, rgba(8,14,10,0.12) 45%, rgba(8,14,10,0.72) 100%)',
          }}
        >
          <div className="mt-4 w-full flex flex-col items-center">
            <SuncrestTitleEmblem />
          </div>

          <div className="flex flex-col items-center gap-5 mb-4">
            <button
              onClick={() => engineRef.current?.startGame()}
              className="px-10 py-3.5 rounded-lg bg-[#1d5e37] hover:bg-[#247645] active:scale-[0.98] text-[#f9f3df] font-display font-bold tracking-[0.18em] text-base border border-[#d6b356] shadow-[0_8px_28px_rgba(0,0,0,0.55)] transition-transform cursor-pointer whitespace-nowrap"
            >
              BEGIN QUEST
            </button>

            <p className="text-xs sm:text-sm text-[#e8e2ce] tracking-wide bg-[rgba(12,18,14,0.8)] px-4 py-2 rounded-md border border-[#c9a84c]/30">
              WASD Move · Click or J Sword · K Spin · Space Roll · Shift or Right-Click Shield · Tab Lock-On · E Interact
            </p>
          </div>
        </div>
      )}

      {/* IN-GAME LOW-OCCLUSION HUD (No backdrop-filter over active WebGL!) */}
      {hud.phase === 'playing' && (
        <div className="absolute inset-0 z-10 pointer-events-none p-5 flex flex-col justify-between">
          {/* Top Perimeter Row */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-Left: Hearts + Stamina + Region */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1 bg-[rgba(12,18,14,0.82)] px-3 py-2 rounded-lg border border-[#c9a84c]/40">
                {hearts.map((state, idx) => (
                  <HeartIcon key={idx} state={state} />
                ))}
              </div>
              <div className="flex items-center gap-2.5 bg-[rgba(12,18,14,0.82)] px-3 py-1.5 rounded-lg border border-[#c9a84c]/30 w-fit">
                <span className="text-[11px] font-medium text-[#b9d8be] tracking-wide">Stamina</span>
                <div className="w-28 h-2 rounded-full bg-[#1b271f] overflow-hidden">
                  <div
                    className="h-full bg-[#45d975] transition-all duration-75"
                    style={{ width: `${(hud.stamina / hud.maxStamina) * 100}%` }}
                  />
                </div>
                <span className="text-[11px] text-[#d9d2be] pl-1 border-l border-white/15">
                  {hud.regionName}
                </span>
              </div>
            </div>

            {/* Top-Center: Boss Bar OR Banner */}
            <div className="flex flex-col items-center gap-2 max-w-md w-full">
              {hud.bossName && (
                <div className="w-full bg-[rgba(14,16,15,0.88)] px-4 py-2.5 rounded-lg border border-[#c9a84c]/55">
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="font-display text-xs tracking-wider text-[#f5e7be] font-bold">
                      {hud.bossName}
                    </span>
                    <span className="font-mono-num text-xs text-[#e0b84c]">
                      {hud.bossHp}/{hud.bossMaxHp}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[#251717] rounded-sm overflow-hidden border border-white/10">
                    <div
                      className="h-full bg-[#d94141] transition-all duration-100"
                      style={{ width: `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {hud.bannerText && (
                <div className="bg-[rgba(14,20,16,0.9)] px-5 py-2 rounded-lg border border-[#d6b356]/60 text-[#f9f0d2] font-display text-sm tracking-wide text-center shadow-lg">
                  {hud.bannerText}
                </div>
              )}
            </div>

            {/* Top-Right: Shards, Rupees, Audio & Pause */}
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-3 bg-[rgba(12,18,14,0.82)] px-3.5 py-2 rounded-lg border border-[#c9a84c]/40">
                <div className="flex items-center gap-1" title="Sacred Sun-Shards">
                  {[0, 1, 2].map((i) => (
                    <ShardSvg key={i} filled={i < hud.shards} />
                  ))}
                  <span className="font-mono-num text-xs text-[#f2e8c9] ml-1">
                    {hud.shards}/{hud.totalShards}
                  </span>
                </div>
                <span className="text-white/20">|</span>
                <div className="flex items-center gap-1.5">
                  <RupeeSvg />
                  <span className="font-mono-num text-sm font-bold text-[#f9f3df]">
                    {hud.rupees}
                  </span>
                </div>
              </div>

              <button
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="pointer-events-auto p-2.5 rounded-lg bg-[rgba(12,18,14,0.84)] hover:bg-[rgba(24,36,28,0.94)] border border-[#c9a84c]/40 text-[#f3efe2] cursor-pointer"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                onClick={() => engineRef.current?.togglePause()}
                aria-label="Pause game"
                className="pointer-events-auto p-2.5 rounded-lg bg-[rgba(12,18,14,0.84)] hover:bg-[rgba(24,36,28,0.94)] border border-[#c9a84c]/40 text-[#f3efe2] cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Bottom-Center: Lock-on indicator, Interact prompt, or Dialogue box */}
          <div className="flex flex-col items-center gap-3 mb-2">
            {hud.lockedTargetName && !hud.dialogueText && (
              <div className="bg-[rgba(12,18,14,0.84)] px-3.5 py-1 rounded-md border border-[#e0b84c]/60 text-xs text-[#ffe066]">
                Locked: {hud.lockedTargetName}
              </div>
            )}

            {hud.interactPrompt && !hud.dialogueText && (
              <div className="bg-[rgba(12,18,14,0.9)] px-5 py-2 rounded-lg border border-[#d6b356]/70 text-sm text-[#f9f3df] font-medium">
                Press <span className="font-mono-num text-[#ffd447] font-bold">E</span> · {hud.interactPrompt}
              </div>
            )}

            {hud.dialogueText && (
              <div
                onClick={() => engineRef.current?.dismissDialogue()}
                className="pointer-events-auto max-w-xl w-full bg-[rgba(12,17,14,0.94)] px-6 py-4 rounded-xl border border-[#c9a84c]/70 shadow-2xl cursor-pointer"
              >
                {hud.dialogueSpeaker && (
                  <div className="font-display text-xs tracking-wider text-[#eab949] font-bold mb-1">
                    {hud.dialogueSpeaker}
                  </div>
                )}
                <p className="text-sm text-[#f3efe2] leading-relaxed">{hud.dialogueText}</p>
                <div className="text-[11px] text-[#c9a84c] mt-2 text-right">
                  Press E or Click to close
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PAUSE & CUSTOM GITHUB 3D MODEL LOADER MODAL */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[rgba(7,11,9,0.78)] p-4">
          <div className="w-full max-w-lg bg-[#111914] border border-[#c9a84c]/60 rounded-xl p-6 shadow-2xl flex flex-col gap-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="font-display text-xl font-bold text-[#f9f3df] tracking-wider">
                Quest Paused
              </h2>
              <span className="text-xs text-[#c9a84c]">
                {hud.shards}/3 Sun-Shards · {hud.rupees} Rupees
              </span>
            </div>

            {/* Custom 3D Model Connector for GitHub .glb/.gltf */}
            <div className="bg-[#0b110e] border border-white/10 rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#f3efe2]">
                  Hero 3D Model (.glb / .gltf)
                </span>
                <span className="text-xs text-[#9ec4a7]">
                  {hud.customHeroModelName ? hud.customHeroModelName : 'Built-in Procedural Knight'}
                </span>
              </div>
              <p className="text-xs text-[#b7c2b9] leading-relaxed">
                Paste a GitHub file URL (or raw .glb link) when your model is uploaded, or load a local .glb file to swap the hero mesh immediately.
              </p>

              <form onSubmit={handleLoadUrl} className="flex gap-2">
                <input
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/user/repo/blob/main/hero.glb"
                  className="flex-1 min-w-0 px-3 py-2 text-xs rounded-md bg-[#16201a] border border-white/15 text-[#f3efe2] placeholder:text-white/35 focus:outline-none focus:border-[#d6b356]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-md bg-[#23633c] hover:bg-[#2b7a4a] text-xs font-semibold text-[#f9f3df] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Load URL
                </button>
              </form>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".glb,.gltf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-md bg-[#1c2820] hover:bg-[#24342a] border border-white/15 text-xs text-[#e6e0cc] flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Local .GLB
                </button>
                {hud.customHeroModelName && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.resetHeroModel()}
                    className="px-3 py-1.5 rounded-md bg-[#2a1d1d] hover:bg-[#3a2626] border border-white/10 text-xs text-[#f2c4c4] cursor-pointer"
                  >
                    Restore Built-in
                  </button>
                )}
              </div>

              {hud.customModelStatus && (
                <div className="text-xs text-[#e0b84c]">{hud.customModelStatus}</div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                onClick={() => engineRef.current?.restartGame()}
                className="px-4 py-2.5 rounded-lg bg-[#232b26] hover:bg-[#2e3832] text-sm font-medium text-[#e8e2ce] flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Quest
              </button>
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="px-6 py-2.5 rounded-lg bg-[#1d5e37] hover:bg-[#247645] border border-[#d6b356] text-sm font-semibold text-[#f9f3df] flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Resume
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / GAME OVER MODAL */}
      {(hud.phase === 'victory' || hud.phase === 'gameover') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[rgba(7,11,9,0.82)] p-4">
          <div className="w-full max-w-md bg-[#111914] border border-[#c9a84c]/70 rounded-xl p-7 text-center shadow-2xl flex flex-col items-center gap-4">
            <h2 className="font-display text-2xl font-bold text-[#f9f3df] tracking-wider">
              {hud.phase === 'victory' ? 'Suncrest Restored' : 'Fallen in Battle'}
            </h2>
            <p className="text-sm text-[#cfd8cf] leading-relaxed">
              {hud.phase === 'victory'
                ? `You conquered the Ancient Guardian and claimed the Suncrest Relic with ${hud.rupees} Rupees collected.`
                : 'Your hearts ran dry in Emerald Valley. Rise again to unseal the Suncrest Sanctum.'}
            </p>
            <button
              onClick={() => engineRef.current?.restartGame()}
              className="mt-2 px-7 py-3 rounded-lg bg-[#1d5e37] hover:bg-[#247645] border border-[#d6b356] font-display font-bold tracking-wider text-sm text-[#f9f3df] flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              {hud.phase === 'victory' ? 'Play Again' : 'Rise Again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
