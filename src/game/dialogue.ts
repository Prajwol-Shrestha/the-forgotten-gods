import { Group, Vector3 } from "three";
import {
  npcs,
  type DialogueNode,
  type Effect,
  type NpcDef,
  type NpcId,
} from "../content/dialogue";
import type { GameFacts } from "../content/facts";
import { clues, type ClueId } from "../content/investigation";
import type { FactDef, Facts } from "./facts";
import { foundClues } from "./investigation";
import { Mannequin } from "./mannequin";
import { loadNpcFigure, type Figure } from "./character";
import type { CameraRig } from "./camera";
import type { PlayerSystem } from "./player";
import type { Game, System, Zone } from "./runtime";

type F = Facts<GameFacts>;
const NPCS = npcs as Record<NpcId, NpcDef>;

export interface DialogueView {
  npc: NpcId;
  role: string;
  lines: { who: string; text: string }[];
  choices: string[];
  /** Parallel to choices: already picked in this conversation thread (dimmed in the UI). */
  seen: boolean[];
  /** What the traveller just said (the picked choice), shown above the reply. */
  asked: string | null;
  /** -3..3, shown as a mood word. */
  trust: number;
  /** Evidence presentation: pick one of these clues (or cancel). */
  present: { id: ClueId; title: string }[] | null;
}

/** Applies dialogue effects; numeric adds are clamped to the fact's range. */
export function applyEffects(
  facts: F,
  effects: readonly Effect[] | undefined,
  source: string,
): void {
  for (const e of effects ?? []) {
    if ("clue" in e) facts.set(`clue.${e.clue}`, true, source);
    else if ("set" in e) facts.set(e.set, e.value as never, source);
    else {
      const def = facts.registry[e.add] as FactDef & {
        min?: number;
        max?: number;
      };
      const next = Math.min(
        def.max ?? Infinity,
        Math.max(def.min ?? -Infinity, (facts.get(e.add) as number) + e.by),
      );
      facts.set(e.add, next as never, source);
    }
  }
}

/** Conversation state machine over content + facts (pure; no rendering). */
export class DialogueRunner {
  npc: NpcId | null = null;
  private node: DialogueNode | null = null;
  private nodeId = "";
  private asked: string | null = null;
  /** Picked choices, per NPC and node (session memory; not saved). */
  private readonly picked = new Set<string>();

  constructor(private readonly facts: F) {}

  start(npc: NpcId): DialogueView | null {
    this.npc = npc;
    const entry = NPCS[npc].entry.find(
      (e) => !e.when || this.facts.evaluate(e.when),
    )!;
    this.asked = null;
    return this.enter(entry.node);
  }

  /** Picks visible choice `i`; null when the conversation ends. */
  choose(i: number): DialogueView | null {
    const c = this.visibleChoices()[i];
    if (!c) return this.view();
    this.picked.add(`${this.npc}:${this.nodeId}:${c.text}`);
    this.asked = c.text.startsWith("[") || c.goto === null ? null : c.text;
    applyEffects(this.facts, c.then, `dialogue:${this.npc}`);
    return this.enter(c.goto);
  }

  /** Presents a clue (or cancels with null, back to the opening). */
  present(clue: ClueId | null): DialogueView | null {
    const p = this.node?.present;
    if (!p) return this.view();
    if (clue === null) return this.start(this.npc!);
    this.asked = null;
    return this.enter(p.clues[clue] ?? p.default);
  }

  private enter(id: string | null): DialogueView | null {
    if (id === null) {
      this.node = null;
      return null;
    }
    const node = NPCS[this.npc!].nodes[id];
    if (!node) throw new Error(`dialogue ${this.npc}: no node "${id}"`);
    this.node = node;
    this.nodeId = id;
    applyEffects(this.facts, node.then, `dialogue:${this.npc}:${id}`);
    return this.view();
  }

  private visibleChoices() {
    return (this.node?.choices ?? []).filter(
      (c) => !c.when || this.facts.evaluate(c.when),
    );
  }

  view(): DialogueView | null {
    if (!this.node || !this.npc) return null;
    const def = NPCS[this.npc];
    return {
      npc: this.npc,
      role: def.role,
      lines: this.node.lines.map((l) => ({
        who: l.who === "traveller" ? "You" : NPCS[l.who].role,
        text: l.alt?.find((a) => this.facts.evaluate(a.when))?.text ?? l.text,
      })),
      choices: this.visibleChoices().map((c) => c.text),
      seen: this.visibleChoices().map((c) =>
        this.picked.has(`${this.npc}:${this.nodeId}:${c.text}`),
      ),
      asked: this.asked,
      trust: this.facts.get(`trust.${this.npc}`) as number,
      present: this.node.present
        ? foundClues(this.facts).map((id) => ({ id, title: clues[id].title }))
        : null,
    };
  }

  get current(): string {
    return this.nodeId;
  }
}

export const npcTuning = {
  talkRadiusBark: 6,
  barkEverySeconds: 11,
  faceWithin: 4,
  personalSpace: 0.55,
};

const DOWN = new Vector3(0, -1, 0);
const _v = new Vector3();

interface Placed {
  id: NpcId;
  root: Group;
  figure: Figure;
  spot: string;
  baseFacing: number;
  barkAt: number;
}

/**
 * Zone NPCs (village, Kethven): placed by fact rules for their own zone, turn
 * toward the traveller, keep personal space, bark, and talk through DialogueRunner
 * (systems §9).
 * ponytail: no waypoint walking yet; NPCs stand at their rule's spot. Add paths when a scene needs movement.
 */
export class NpcSystem implements System {
  readonly name = "npcs";
  readonly runner: DialogueRunner;
  private placed: Placed[] = [];
  private zone: Zone | null = null;
  private time = 0;
  private tick = 0;

  constructor(
    private readonly game: Game,
    private readonly facts: F,
    private readonly player: PlayerSystem,
    private readonly rig: CameraRig,
  ) {
    this.runner = new DialogueRunner(facts);
  }

  enterZone(zone: Zone): void {
    this.zone = zone;
    for (const id of Object.keys(NPCS) as NpcId[]) {
      const def = NPCS[id];
      if (def.zone !== zone.id) continue;
      const figure = new Mannequin(def.colors);
      const root = new Group();
      root.name = `npc_${id}`;
      root.add(figure.root);
      root.scale.setScalar(def.scale ?? 1);
      zone.root.add(root);
      zone.disposer.trackObject(root);
      const placed: Placed = {
        id,
        root,
        figure,
        spot: "",
        baseFacing: 0,
        barkAt: 3 + Math.random() * 6,
      };
      zone.disposer.track(() => placed.figure.dispose());
      this.placed.push(placed);
      // The mannequin stands in until the villager's GLB arrives (and stays if it fails).
      loadNpcFigure(`${import.meta.env.BASE_URL}assets/characters/npc_${id}.glb`).then(
        (fig) => {
          if (!this.placed.includes(placed)) return fig.dispose(); // left the zone meanwhile
          root.remove(placed.figure.root);
          placed.figure.dispose();
          placed.figure = fig;
          root.add(fig.root);
          fig.root.traverse((o) => (o.castShadow = true));
          root.scale.setScalar(1); // the model carries its own size (the child is modelled small)
        },
        (err: unknown) => console.warn(`[aethra] npc_${id}.glb failed; keeping the mannequin.`, err),
      );
    }
    this.place();
  }

  exitZone(): void {
    this.end();
    this.placed = [];
    this.zone = null;
  }

  /** Interaction candidates (chest height). */
  candidates(): { id: string; position: Vector3 }[] {
    return this.placed.map((p) => ({
      id: `npc:${p.id}`,
      position: p.root.position
        .clone()
        .setY(p.root.position.y + 1.3 * (NPCS[p.id].scale ?? 1)),
    }));
  }

  role(id: string): string {
    return NPCS[id.slice(4) as NpcId]?.role ?? id;
  }

  talk(id: string): void {
    const npc = id.slice(4) as NpcId;
    const p = this.placed.find((x) => x.id === npc);
    if (!p) return;
    this.player.frozen = true;
    this.rig.inspect(
      p.root.position.clone().setY(p.root.position.y + 1.4 * (NPCS[p.id].scale ?? 1)),
      2.6,
      0.12,
      0.7,
    ); // over the traveller's shoulder
    this.game.openPanel("dialogue");
    this.show(this.runner.start(npc));
  }

  choose(i: number): void {
    this.show(this.runner.choose(i));
  }

  present(clue: ClueId | null): void {
    this.show(this.runner.present(clue));
  }

  end(): void {
    if (!this.runner.npc) return;
    this.runner.npc = null;
    this.player.frozen = false;
    this.rig.inspect(null);
    this.game.setDialogue(null);
    if (this.game.hud.getSnapshot().mode === "dialogue") this.game.closePanel();
  }

  update(dt: number): void {
    if (!this.placed.length) return;
    this.time += dt;
    if (++this.tick % 30 === 0) this.place();
    const c = this.player.controller;
    if (!c) return;
    for (const p of this.placed) {
      _v.subVectors(c.position, p.root.position).setY(0);
      const d = _v.length();
      // Personal space: push the traveller out (NPCs are not in the static collision world).
      const r = npcTuning.personalSpace * (NPCS[p.id].scale ?? 1) + 0.3;
      if (d < r && d > 1e-4) c.position.addScaledVector(_v.normalize(), r - d);
      const goal =
        d < npcTuning.faceWithin
          ? Math.atan2(
              -(c.position.x - p.root.position.x),
              -(c.position.z - p.root.position.z),
            )
          : p.baseFacing;
      let delta = goal - p.root.rotation.y;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      p.root.rotation.y += delta * (1 - Math.exp(-5 * dt));
      if (
        d < npcTuning.talkRadiusBark &&
        !this.runner.npc &&
        this.time > p.barkAt
      ) {
        p.barkAt = this.time + npcTuning.barkEverySeconds + Math.random() * 6;
        const lines = NPCS[p.id].barks.filter(
          (b) => !b.when || this.facts.evaluate(b.when),
        );
        const pick = lines[Math.floor(Math.random() * lines.length)];
        if (pick) {
          this.game.bark(`${NPCS[p.id].role}: ${pick.text}`);
          this.onSpeak?.(p.id);
        }
      }
    }
  }

  render(_alpha: number, frameTime: number): void {
    for (const p of this.placed) p.figure.update(0, 1.8, 4.4, frameTime);
  }

  /** Voice cue per NPC line (set by main: plays the speaker's hum). */
  onSpeak?: (npc: NpcId) => void;

  private show(view: DialogueView | null): void {
    if (view && this.runner.npc && view.lines.some((l) => l.who !== "You")) this.onSpeak?.(this.runner.npc);
    if (view) this.game.setDialogue(view);
    else this.end();
  }

  /** Applies place rules; moves NPCs whose rule changed, grounded on the collision world. */
  private place(): void {
    for (const p of this.placed) {
      const rule = NPCS[p.id].places.find(
        (r) => !r.when || this.facts.evaluate(r.when),
      )!;
      const key = rule.at.join(",");
      if (key === p.spot) continue;
      p.spot = key;
      const [x, z, facing] = rule.at;
      // From below interior ceilings, so NPCs indoors land on the floor, not the roof.
      const hit = this.zone?.collision.raycast(_v.set(x, 2.2, z), DOWN, 12);
      p.root.position.set(x, hit ? 2.2 - hit.distance : 0, z);
      p.root.rotation.y = p.baseFacing = facing;
    }
  }
}
