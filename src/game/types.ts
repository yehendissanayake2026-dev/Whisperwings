export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type ModelSlot = 'hero' | 'enemy' | 'boss';

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  rupees: number;
  shards: number;
  totalShards: number;
  keys: number;
  gateOpen: boolean;
  lockedTargetName: string | null;
  interactPrompt: string | null;
  dialogueText: string | null;
  dialogueSpeaker: string | null;
  bannerText: string | null;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  regionName: string;
  customHeroModelName: string | null;
  customModelStatus: string | null;
  muted: boolean;
}

export interface WorldInteractable {
  id: string;
  kind: 'chest' | 'tablet' | 'shard_pedestal' | 'crystal_switch' | 'sanctum_gate' | 'relic_chest';
  label: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  activated: boolean;
  requiresKey?: boolean;
  dialogueSpeaker?: string;
  dialogueText?: string;
  onInteract: () => void;
}
