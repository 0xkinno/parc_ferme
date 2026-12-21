import { describe, it, expect } from 'vitest';
import { checkSigner, eligibleSigners, requiredIndependence, type IndependenceContext } from '../src/independence';
import { DEFAULT_POLICY, type Asil, type Independence } from '../src/model';

const ASILS: Asil[] = ['QM', 'A', 'B', 'C', 'D'];
type Relation = 'author' | 'codeAuthor' | 'sameTeam' | 'sameDepartment' | 'independent';
const RELATIONS: Relation[] = ['author', 'codeAuthor', 'sameTeam', 'sameDepartment', 'independent'];

// Independent oracle: written from the policy text, not from the implementation.
function oracle(level: Independence, rel: Relation, teamsAvailable: boolean): boolean {
  if (level === 'I0') return true;
  if (rel === 'author' || rel === 'codeAuthor') return false;
  if (level === 'I1') return true;
  if (!teamsAvailable) return false;                 // fail closed, no membership data
  if (rel === 'sameTeam') return false;
  if (level === 'I2') return true;
  return rel !== 'sameDepartment';
}

function ctxFor(level: Independence, rel: Relation, teamsAvailable: boolean) {
  const membership: Record<string, string[]> = teamsAvailable
    ? { author: ['t1'], cand: rel === 'sameTeam' ? ['t1'] : rel === 'sameDepartment' ? ['t2'] : ['t9'] }
    : {};
  const ctx: IndependenceContext = {
    required: level,
    author: rel === 'author' ? 'cand' : 'author',
    codeAuthors: rel === 'codeAuthor' ? ['cand'] : [],
    membership,
    membershipSource: teamsAvailable ? 'teams' : 'none',
    teamToDepartment: { t1: 'chassis', t2: 'chassis', t9: 'infotainment' },
  };
  return ctx;
}

describe('independence oracle table', () => {
  let combos = 0;
  for (const asil of ASILS) for (const rel of RELATIONS) for (const teams of [true, false]) {
    const level = requiredIndependence(asil, DEFAULT_POLICY);
    it(`ASIL ${asil} (${level}), ${rel}, teams ${teams ? 'available' : 'missing'}`, () => {
      combos++;
      expect(checkSigner('cand', ctxFor(level, rel, teams)).eligible).toBe(oracle(level, rel, teams));
    });
  }
  it('covers 50 combinations', () => expect(combos).toBe(50));
});

describe('independence details', () => {
  it('names the reason', () => {
    expect(checkSigner('a', { ...ctxFor('I1', 'author', true), author: 'a' }).reason).toBe('IS_AUTHOR');
    expect(checkSigner('cand', ctxFor('I1', 'codeAuthor', true)).reason).toBe('IS_CODE_AUTHOR');
    expect(checkSigner('cand', ctxFor('I2', 'sameTeam', true)).reason).toBe('SAME_TEAM');
    expect(checkSigner('cand', ctxFor('I3', 'sameDepartment', true)).reason).toBe('SAME_DEPARTMENT');
    expect(checkSigner('cand', ctxFor('I2', 'independent', false)).reason).toBe('NO_MEMBERSHIP_DATA');
  });
  it('falls back to groups when told membership comes from groups', () => {
    const c = { ...ctxFor('I2', 'independent', true), membershipSource: 'groups' as const };
    expect(checkSigner('cand', c).eligible).toBe(true);
  });
  it('lists eligible signers sorted and deduplicated', () => {
    const c = ctxFor('I1', 'independent', true);
    expect(eligibleSigners(['zed', 'cand', 'cand', 'author'], c)).toEqual(['cand', 'zed']);
  });
  it('a team with no department mapping is its own department', () => {
    const c: IndependenceContext = { required: 'I3', author: 'a', codeAuthors: [], membership: { a: ['x'], b: ['y'] }, membershipSource: 'teams', teamToDepartment: {} };
    expect(checkSigner('b', c).eligible).toBe(true);
  });
  it('maps ASIL by the default policy', () => {
    expect(ASILS.map(a => requiredIndependence(a))).toEqual(['I0', 'I1', 'I1', 'I2', 'I3']);
  });
});
