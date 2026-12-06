import type { Exam, ExamNodeType } from '../types/platform';

export function sortExams(list: Exam[]): Exam[] {
  return [...list].sort(
    (a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name)
  );
}

/**
 * Returns top-level exams (parentId is empty or references a non-existent parent).
 */
export function getRootExams(exams: Exam[]): Exam[] {
  const byId = new Set(exams.map((e) => e.id));
  return sortExams(exams.filter((e) => !e.parentId || !byId.has(e.parentId)));
}

/**
 * Returns direct children of a given parent exam ID.
 */
export function getChildExams(exams: Exam[], parentId: string): Exam[] {
  return sortExams(exams.filter((e) => (e.parentId || '') === parentId));
}

/**
 * Returns the ordered breadcrumb trail from root down to the given exam (inclusive).
 * Guards against accidental cycles.
 */
export function getExamAncestors(exams: Exam[], examId: string): Exam[] {
  const byId = new Map(exams.map((e) => [e.id, e]));
  const trail: Exam[] = [];
  const visited = new Set<string>();
  let current = byId.get(examId);

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    trail.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }

  return trail;
}

/**
 * Returns the full set of exam IDs in the subtree rooted at examId (inclusive).
 */
export function getDescendantExamIds(exams: Exam[], examId: string): Set<string> {
  const result = new Set<string>([examId]);
  const queue: string[] = [examId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const exam of exams) {
      if ((exam.parentId || '') === currentId && !result.has(exam.id)) {
        result.add(exam.id);
        queue.push(exam.id);
      }
    }
  }

  return result;
}

/**
 * Human-readable path string, e.g. "Bank Exam / SBI Exam / Clerk Exam".
 */
export function getFullExamPathLabel(exams: Exam[], examId: string): string {
  const ancestors = getExamAncestors(exams, examId);
  return ancestors.map((e) => e.name).join(' / ');
}

/**
 * Suggests the next hierarchical nodeType when adding a child under a parent node.
 */
export function suggestChildNodeType(parent?: Exam | null): ExamNodeType {
  if (!parent) return 'category';
  if (parent.nodeType === 'category' || !parent.parentId) return 'organization';
  return 'exam';
}

export function getNodeTypeLabel(nodeType?: ExamNodeType): string {
  switch (nodeType) {
    case 'category':
      return 'Exam Category';
    case 'organization':
      return 'Exam Body / Sub-Exam';
    case 'exam':
    default:
      return 'Exam Track';
  }
}
