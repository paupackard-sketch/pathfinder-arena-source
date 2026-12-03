import { useState } from 'react';
import { has, hpBarForViewer, hpForViewer, profileOf, type BattleState, type Combatant, targetAC, cmdFor } from '../engine/combat';
import { fmtDice } from '../engine/dice';
import { ARMORS, WEAPONS, armorPrice, weaponPrice } from '../engine/data/items';
import { featName } from '../engine/data/feats';
import { traitNames } from '../engine/data/races';
import { ABILITIES, type CharacterSheet, type StatBlock } from '../engine/types';
import { Portrait } from './Portrait';
import { castableSpells, channelInfo, concentrationBonus, domainPowers, domainPowerUses } from '../engine/magic';
import { DOMAINS, METAMAGIC, SPELLS, preparedName } from '../engine/data/spells';
import { FAMILIARS } from '../engine/data/familiars';
import { SKILLS, SKILL_IDS } from '../engine/data/skills';
import { CONSUMABLES } from '../engine/data/consumables';

const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const wname = (id: string) => WEAPONS[id]?.name ?? id;

export function StatSummary({ sb, sheet, compact }: { sb: StatBlock; sheet?: CharacterSheet; compact?: boolean }) {
  const ac = sb.ac.base + sb.ac.dex + sb.ac.dodge;
  return (
    <div className={`statblock ${compact ? 'compact' : ''}`}>
      <div className="sb-line"><b>HP</b> {sb.hpMax} · <b>AC</b> {ac} / T {sb.ac.touchBase + sb.ac.dex + sb.ac.dodge} / FF {sb.ac.base} · <b>Init</b> {sgn(sb.init)} · <b>Speed</b> {sb.speed} ft</div>
      <div className="sb-line"><b>Fort</b> {sgn(sb.saves.fort)} <b>Ref</b> {sgn(sb.saves.ref)} <b>Will</b> {sgn(sb.saves.will)} · <b>BAB</b> {sgn(sb.bab)} <b>CMB</b> {sgn(sb.cmb)} <b>CMD</b> {sb.cmdBase + sb.mod.dex + sb.ac.dodge}</div>
      <div className="sb-line abil">{ABILITIES.map((a) => <span key={a}><b>{a.toUpperCase()}</b> {sb.abilities[a]}</span>)}</div>
      {[...sb.weapons, ...sb.naturals].map((w) => (
        <div className="sb-line" key={w.key}>
          <b>{w.name}</b> {sgn(w.bonus)} · {fmtDice(w.dmg)} · {w.critRange < 20 ? `${w.critRange}–20/` : ''}×{w.critMult}
          {w.kind !== 'melee' ? ` · ${w.rangeInc} ft` : w.reach > 5 ? ` · reach ${w.reach} ft` : ''}
        </div>
      ))}
      {sb.sneakDice > 0 && <div className="sb-line"><b>Sneak attack</b> +{sheet?.archetype === 'knife_master' ? `${sb.sneakDice}d8 with knives, ${sb.sneakDice}d4 otherwise (Knife Master)` : `${sb.sneakDice}d6`}</div>}
      {sheet?.spells && (
        <div className="sb-line small"><b>Spells</b> {sheet.spells.map((ids, l) => ids.length ? `${l === 0 ? '0' : l}: ${[...new Set(ids)].map((id) => `${preparedName(id)}${ids.filter((x) => x === id).length > 1 ? ` ×${ids.filter((x) => x === id).length}` : ''}`).join(', ')}` : '').filter(Boolean).join(' · ')}</div>
      )}
      {sheet?.channel && <div className="sb-line small"><b>Channel</b> {sheet.channel} energy · <b>Domains</b> {(sheet.domains ?? []).map((d) => DOMAINS[d]?.name ?? d).join(', ')}</div>}
      {sb.skills && <div className="sb-line small"><b>Skills</b> {SKILL_IDS.map((s) => `${SKILLS[s].name} ${sgn(sb.skills[s])}`).join(' · ')}</div>}
      {sheet?.items?.length ? <div className="sb-line small"><b>Items</b> {[...new Set(sheet.items)].map((id) => `${CONSUMABLES[id]?.name ?? id}${sheet.items!.filter((x) => x === id).length > 1 ? ` ×${sheet.items!.filter((x) => x === id).length}` : ''}`).join(', ')}</div> : null}
      {sheet?.familiar && FAMILIARS[sheet.familiar] && <div className="sb-line small"><b>Familiar</b> {FAMILIARS[sheet.familiar].base.portrait.glyph} {FAMILIARS[sheet.familiar].name} (master: {FAMILIARS[sheet.familiar].masterBonus})</div>}
      {sheet?.preBuffs?.length ? <div className="sb-line small muted">Pre-buffs: {sheet.preBuffs.map((id) => (id.startsWith('item:') ? CONSUMABLES[id.slice(5)]?.name : SPELLS[id]?.name) ?? id).join(' → ')}</div> : null}
      {!compact && <div className="sb-line"><b>Feats</b> {sb.feats.map((f) => featName(f, wname)).join(', ') || '—'}</div>}
      {compact && sb.feats.length > 0 && <div className="sb-line small muted">{sb.feats.map((f) => featName(f, wname)).join(' · ')}</div>}
      {sheet && !compact && <div className="sb-line small muted">{traitNames(sheet.raceId).join(' · ')}</div>}
    </div>
  );
}

export function CombatantPanel({ st, c }: { st: BattleState; c: Combatant }) {
  const [tab, setTab] = useState<'status' | 'gear' | 'spells' | 'sheet'>('status');
  const sb = c.sb;
  const ac = targetAC(st, null, c, null).ac;
  const touch = targetAC(st, null, c, null, {}, true).ac;
  const ff = sb.ac.base;
  const wield = profileOf(c, c.wielded);
  const effects: string[] = [];
  if (has(c, 'prone')) effects.push('Prone (−4 melee attack; −4 AC vs melee, +4 vs ranged)');
  if (has(c, 'totalDefense')) effects.push('Total defense (+4 dodge AC, no AoOs) — until your next turn');
  if (has(c, 'charging')) effects.push('Charged (−2 AC) — until your next turn');
  if (has(c, 'fightingDefensively')) effects.push('Fighting defensively (+2 dodge AC)');
  if (has(c, 'ferocity')) effects.push('Orc ferocity — fighting on below 0 HP');
  if (c.toggles.powerAttack) effects.push(`Power Attack on (−${1 + Math.floor(sb.bab / 4)} attack)`);
  if (c.toggles.combatExpertise) effects.push(`Combat Expertise on`);
  if (c.toggles.fightingDefensively) effects.push(`Will fight defensively (−4 attack, +2 AC)`);
  if (c.dormantUntilRound && st.round < c.dormantUntilRound) effects.push(`Caged until round ${c.dormantUntilRound}`);
  for (const e of c.effects) {
    if (e.id.endsWith('_immune')) continue;
    const extra = e.images ? ` — ${e.images} image${e.images === 1 ? '' : 's'}` : '';
    effects.push(`${e.name}${extra} (${Number.isFinite(e.rounds) ? `${e.rounds}/${e.total}` : '—'})`);
  }
  if (c.tempHp > 0) effects.push(`Temporary HP: ${c.tempHp}`);
  const hpPct = hpBarForViewer(st, c);
  const hidden = !!st.settings.hideEnemyHp && c.controller !== 'human';

  return (
    <div className="combatant-panel">
      <div className="cp-head">
        <Portrait hue={sb.portrait.hue} glyph={sb.portrait.glyph} who={c.sheet} size={64} down={c.hp < 0} />
        <div className="grow">
          <div className="cp-name">{sb.name}</div>
          <div className="small muted">{sb.summary}{c.team !== 'beast' ? ` · Team ${c.team === 'A' ? 'Blue' : 'Red'}` : ' · Arena beast'}{c.controller === 'ai' ? ` · AI: ${c.ai}` : ''}</div>
          <div className="hpbar" aria-label={`HP ${hpForViewer(st, c)}`}><div style={{ width: `${hpPct * 100}%`, background: hpPct > 0.5 ? '#5f9e4f' : hpPct > 0.25 ? '#d4a24c' : '#b8432f' }} /></div>
          <div className="small">HP <b>{hpForViewer(st, c)}</b>{hidden ? <span className="muted"> (exact HP hidden on this difficulty)</span> : null}</div>
        </div>
      </div>
      <div className="tabs" role="tablist">
        {(['status', 'gear', ...(c.slots.length || c.channelLeft ? ['spells' as const] : []), 'sheet'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'status' ? 'Status' : t === 'gear' ? 'Inventory' : t === 'spells' ? 'Spells' : 'Sheet'}</button>)}
      </div>
      {tab === 'status' && (
        <div className="cp-body">
          <div className="kv"><span>AC / Touch / FF</span><b>{ac} / {touch} / {ff}</b></div>
          <div className="kv"><span>CMB / CMD</span><b>{sgn(sb.cmb)} / {cmdFor(c, 'trip').cmd - sb.cmdTripBonus}</b></div>
          <div className="kv"><span>Fort / Ref / Will</span><b>{sgn(sb.saves.fort)} / {sgn(sb.saves.ref)} / {sgn(sb.saves.will)}</b></div>
          <div className="kv"><span>Speed</span><b>{sb.speed} ft</b></div>
          <div className="kv"><span>In hand</span><b>{wield ? wield.name : sb.naturals.map((n) => n.name).join(', ')}</b></div>
          <div className="kv"><span>AoOs left</span><b>{c.aooLeft}</b></div>
          <div className="effects">
            <div className="small muted">Temporary effects</div>
            {effects.length ? effects.map((e) => <div key={e} className="effect">{e}</div>) : <div className="small muted">None</div>}
          </div>
        </div>
      )}
      {tab === 'gear' && <Inventory c={c} />}
      {tab === 'spells' && <SpellList c={c} />}
      {tab === 'sheet' && <StatSummary sb={sb} sheet={c.sheet} />}
    </div>
  );
}

function SpellList({ c }: { c: Combatant }) {
  const cast = castableSpells(c);
  const ch = channelInfo(c);
  const byLevel = new Map<number, typeof cast>();
  for (const k of cast) byLevel.set(k.level, [...(byLevel.get(k.level) ?? []), k]);
  return (
    <div className="cp-body">
      {c.sb.caster && <div className="small muted">Caster level {c.sb.caster.cl} · {c.sb.caster.stat.toUpperCase()} {sgn(c.sb.caster.statMod)} · concentration {sgn(concentrationBonus(c))}{c.sheet?.domains?.length ? ` · domains: ${c.sheet.domains.map((d) => DOMAINS[d]?.name ?? d).join(', ')}` : ''}</div>}
      {ch && <div className="kv"><span>Channel {ch.kind} energy ({ch.dice}, DC {ch.dc})</span><b>{c.channelLeft}/{ch.uses}</b></div>}
      {domainPowers(c).map((p) => <div key={p.id} className="kv" title={p.desc}><span>{p.name} (domain power)</span><b>{c.powerUses?.[p.id] ?? 0}/{p.kind === 'liberation' ? `${c.sheet?.level ?? 1} rounds` : domainPowerUses(c)}</b></div>)}
      {[...byLevel.entries()].map(([lvl, list]) => (
        <div key={lvl}>
          <div className="small muted">{lvl === 0 ? 'Cantrips / orisons (at will)' : `Level ${lvl}`}{c.known && lvl > 0 ? ` — ${list[0]?.left ?? 0}/${c.slots.filter((s) => s.spell === '*' && s.level === lvl).length} slots, any known spell` : ''}</div>
          {list.map((k) => {
            const total = c.known ? c.slots.filter((s) => s.spell === '*' && s.level === lvl).length : c.slots.filter((s) => s.spell === k.spell.id && s.level === lvl).length;
            return <div key={k.spell.id} className="kv" title={k.spell.desc}><span>{k.meta ? `${METAMAGIC[k.meta].name} ` : ''}{k.spell.name}</span><b>{lvl === 0 ? '∞' : `${k.left}/${total}`}</b></div>;
          })}
        </div>
      ))}
      {c.sheet?.preBuffs?.length ? <div className="small muted">Pre-buffs: {c.sheet.preBuffs.map((id) => SPELLS[id]?.name ?? id).join(' → ')}</div> : null}
    </div>
  );
}

function Inventory({ c }: { c: Combatant }) {
  const sheet = c.sheet;
  if (!sheet) return <div className="cp-body small">{c.sb.naturals.map((n) => n.name).join(', ')} — beasts carry nothing but teeth.</div>;
  const slots: { slot: string; item?: string; price?: number }[] = [
    ...sheet.weapons.map((w, i) => ({ slot: c.wielded === `w${i}` ? 'In hand' : 'Carried', item: `${w.enh ? `+${w.enh} ` : w.mw ? 'Masterwork ' : ''}${wname(w.id)}${w.compositeRating ? ` (+${w.compositeRating} Str)` : ''}`, price: weaponPrice(w) })),
    { slot: 'Armor', item: sheet.armor ? `${sheet.armor.enh ? `+${sheet.armor.enh} ` : ''}${ARMORS[sheet.armor.id].name}` : undefined, price: sheet.armor ? armorPrice(sheet.armor) : undefined },
    { slot: 'Shield', item: sheet.shield ? `${sheet.shield.enh ? `+${sheet.shield.enh} ` : ''}${ARMORS[sheet.shield.id].name}` : undefined, price: sheet.shield ? armorPrice(sheet.shield) : undefined },
    { slot: 'Ring', item: undefined }, { slot: 'Cloak', item: undefined }, { slot: 'Neck', item: undefined }, { slot: 'Belt', item: undefined },
  ];
  return (
    <div className="cp-body">
      <div className="inv">
        {slots.map((s, i) => (
          <div key={i} className={`inv-slot ${s.item ? '' : 'empty'}`}>
            <span className="small muted">{s.slot}</span>
            <span>{s.item ?? '—'}</span>
            {s.price !== undefined && <span className="small muted">{s.price.toLocaleString()} gp</span>}
          </div>
        ))}
      </div>
      {[...new Set(c.items ?? [])].map((id) => (
        <div key={id} className="kv" title={CONSUMABLES[id]?.desc}><span>{CONSUMABLES[id]?.name ?? id}</span><b>×{(c.items ?? []).filter((x) => x === id).length}</b></div>
      ))}
      <div className="kv"><span>Gold</span><b>{sheet.gold.toLocaleString()} gp</b></div>
      <p className="small muted">Consumables are used up (arena rule); sundered or stolen gear is restored after each bout. Scrolls and wondrous items arrive with the shop.</p>
    </div>
  );
}
