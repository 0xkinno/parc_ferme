import type { Coverage, NodeKind } from './model.js';
import type { Reason } from './independence.js';
import type { RefusalReason } from './signature.js';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const KIND_WORD: Record<NodeKind, [string, string]> = {
  change: ['change', 'changes'], requirement: ['requirement', 'requirements'], verification: ['test', 'tests'],
  page: ['page', 'pages'], code: ['code item', 'code items'], decision: ['earlier decision', 'earlier decisions'],
  component: ['component', 'components'], person: ['person', 'people'], team: ['team', 'teams'],
};
export const kindWord = (k: NodeKind, n = 1) => KIND_WORD[k][n === 1 ? 0 : 1];

export function coverageSentence(c: Coverage): string {
  const total = c.seen + c.hiddenFromYou + c.notYetInGraph;
  return `You can see ${c.seen} of ${total} connected ${total === 1 ? 'item' : 'items'}.`;
}

export function hiddenSentence(c: Coverage): string {
  if (c.hiddenFromYou === 0) return '';
  const parts = Object.entries(c.hiddenByKind).filter(([, n]) => (n ?? 0) > 0)
    .sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => plural(n!, kindWord(k as NodeKind, 1), kindWord(k as NodeKind, 2)));
  return `${c.hiddenFromYou} connected ${c.hiddenFromYou === 1 ? 'item is' : 'items are'} hidden from you (${parts.join(', ')}). This analysis cannot be signed yet.`;
}

export const REFUSAL: Record<RefusalReason, string> = {
  COVERAGE_INCOMPLETE: 'Something connected to this change is hidden from you, or a graph scope is missing. Signing is held until you can see all of it.',
  ITEMS_UNDECIDED: 'Every traced item needs a state and a reason before signing.',
  NOT_ELIGIBLE: 'You are not eligible to sign this analysis under the independence level it needs.',
  STALE: 'The change reaches different items than when it was traced. Trace again.',
  REST_VIEW_RISK: 'Some items are not in Teamwork Graph yet, so this view cannot be signed. Turn on Teamwork Graph or wait for indexing.',
};
export const INELIGIBLE: Record<Reason, string> = {
  IS_AUTHOR: 'You authored this change.',
  IS_CODE_AUTHOR: 'You authored code in this change.',
  SAME_TEAM: 'You share a team with the author.',
  SAME_DEPARTMENT: 'You work in the same department as the author.',
  NO_MEMBERSHIP_DATA: 'No team or group data is available to check independence.',
};
export const GATE = {
  unsigned: 'Parc fermé: this change has no signed impact analysis.',
  changed: 'Parc fermé: the change reaches different items than when it was signed. Trace and sign again.',
  ok: 'Parc fermé: the signed analysis still matches.',
};
