// Wizard arcane school (Core pp. 79-82): the school, two opposition schools for a specialist, and the power's own
// choice (Abjuration: resisted energy; Transmutation: enhanced ability).
import { ENERGIES, PHYSICAL, SCHOOLS, SPECIALIST_SCHOOLS, defaultOpposition, schoolProblem, type SchoolId } from '../engine/data/schools';

export interface SchoolChoice { school?: string; opposition?: string[]; schoolOption?: string }
const ABILITY_NAME: Record<string, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution' };

export function SchoolPick({ value, onChange, disabled }: { value: SchoolChoice; onChange: (v: SchoolChoice) => void; disabled?: string }) {
  const school = (value.school ?? 'universalist') as SchoolId;
  const def = SCHOOLS[school];
  const opp = value.opposition ?? [];
  const problem = schoolProblem(school, opp);
  const pickSchool = (id: SchoolId) => onChange(id === 'universalist' ? { school: undefined, opposition: undefined, schoolOption: undefined }
    : { school: id, opposition: defaultOpposition(id), schoolOption: SCHOOLS[id].option === 'energy' ? 'fire' : SCHOOLS[id].option === 'ability' ? 'con' : undefined });
  const setOpp = (i: number, id: string) => { const o = [...(opp.length === 2 ? opp : defaultOpposition(school))]; o[i] = id; onChange({ ...value, opposition: o }); };
  return (
    <div className="school-pick">
      <label>Arcane school
        <select value={school} disabled={!!disabled} title={disabled} onChange={(e) => pickSchool(e.target.value as SchoolId)}>
          <option value="universalist">Universalist (no specialty)</option>
          {SPECIALIST_SCHOOLS.map((id) => <option key={id} value={id}>{SCHOOLS[id].name}</option>)}
        </select>
      </label>
      {school !== 'universalist' && (
        <div className="slot-grid">
          {[0, 1].map((i) => (
            <label key={i}>Opposition school {i + 1}
              <select value={opp[i] ?? ''} disabled={!!disabled} onChange={(e) => setOpp(i, e.target.value)}>
                {SPECIALIST_SCHOOLS.filter((id) => id !== school).map((id) => <option key={id} value={id} disabled={opp[1 - i] === id}>{SCHOOLS[id].name}</option>)}
              </select>
            </label>
          ))}
          {def.option === 'energy' && (
            <label>Resistance to
              <select value={value.schoolOption ?? 'fire'} disabled={!!disabled} onChange={(e) => onChange({ ...value, schoolOption: e.target.value })}>
                {ENERGIES.map((en) => <option key={en} value={en}>{en}</option>)}
              </select>
            </label>
          )}
          {def.option === 'ability' && (
            <label>Physical Enhancement
              <select value={value.schoolOption ?? 'con'} disabled={!!disabled} onChange={(e) => onChange({ ...value, schoolOption: e.target.value })}>
                {PHYSICAL.map((a) => <option key={a} value={a}>{ABILITY_NAME[a]}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <p className="small muted">
        {school === 'universalist' ? 'No extra spell slot and no opposition schools.' : 'One extra spell slot per spell level for a spell of your school (the first one in your list). A spell from an opposition school takes two slots.'}
        {problem && <span className="warn"> {problem}</span>}
        {disabled && <span> {disabled}</span>}
      </p>
      <ul className="small school-powers">{def.powers.map((p) => <li key={p.name}><b>{p.name}:</b> {p.desc}</li>)}</ul>
    </div>
  );
}
