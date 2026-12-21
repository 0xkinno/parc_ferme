import type { Asil, Independence, Policy } from './model.js';
import { DEFAULT_POLICY, INDEPENDENCE_ORDER } from './model.js';

export const requiredIndependence = (asilMax: Asil, policy: Policy = DEFAULT_POLICY): Independence => policy.asilToIndependence[asilMax];
const atLeast = (level: Independence, min: Independence) => INDEPENDENCE_ORDER.indexOf(level) >= INDEPENDENCE_ORDER.indexOf(min);

export type MembershipSource = 'teams' | 'groups' | 'none';
export interface IndependenceContext {
  required: Independence;
  author: string;
  codeAuthors: string[];
  /** accountId -> team ids (or Jira group names when source is "groups") */
  membership: Record<string, string[]>;
  membershipSource: MembershipSource;
  /** team id -> department. A team with no mapping is its own department. */
  teamToDepartment: Record<string, string>;
}
export type Reason = 'IS_AUTHOR' | 'IS_CODE_AUTHOR' | 'SAME_TEAM' | 'SAME_DEPARTMENT' | 'NO_MEMBERSHIP_DATA';
export interface Eligibility { eligible: boolean; reason?: Reason }

export function checkSigner(account: string, c: IndependenceContext): Eligibility {
  if (!atLeast(c.required, 'I1')) return { eligible: true };
  if (account === c.author) return { eligible: false, reason: 'IS_AUTHOR' };
  if (c.codeAuthors.includes(account)) return { eligible: false, reason: 'IS_CODE_AUTHOR' };
  if (!atLeast(c.required, 'I2')) return { eligible: true };
  if (c.membershipSource === 'none') return { eligible: false, reason: 'NO_MEMBERSHIP_DATA' };
  const mine = new Set(c.membership[account] ?? []);
  const theirs = c.membership[c.author] ?? [];
  if (theirs.some(t => mine.has(t))) return { eligible: false, reason: 'SAME_TEAM' };
  if (!atLeast(c.required, 'I3')) return { eligible: true };
  const dept = (t: string) => c.teamToDepartment[t] ?? t;
  const myDepts = new Set([...mine].map(dept));
  if (theirs.some(t => myDepts.has(dept(t)))) return { eligible: false, reason: 'SAME_DEPARTMENT' };
  return { eligible: true };
}

export function eligibleSigners(candidates: string[], c: IndependenceContext): string[] {
  return [...new Set(candidates)].filter(a => checkSigner(a, c).eligible).sort();
}
