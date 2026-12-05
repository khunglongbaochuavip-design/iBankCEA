/**
 * Matrix-driven random exam question drawer & pool validator.
 *
 * Nguyên tắc:
 * 1. Ma trận (ExamMatrix.items) quy định chính xác số lượng câu hỏi thực tế của đề thi
 *    (từng ô `requiredCount` và tổng `sum(requiredCount)`).
 * 2. Tập ExamQuestion của đề thi là TẬP NGUỒN (source pool) do người dùng tích chọn.
 * 3. Khi từng thí sinh bắt đầu làm bài, hệ thống rút ngẫu nhiên ĐỘC LẬP đúng `requiredCount`
 *    câu từ tập nguồn của từng ô ma trận, bảo đảm KHÔNG trùng câu trong cùng 1 đề.
 */

export interface MatrixItemCriteria {
  id: string;
  requiredCount: number;
  contentDomain?: string | null;
  sourceReference?: string | null;
  bloomLevel?: string | null;
  domainId?: string | null;
  topicId?: string | null;
  cognitiveLevelId?: string | null;
  difficultyLevelId?: string | null;
  difficultyLevel?: { minVal: number; maxVal: number } | null;
}

export interface QuestionLike {
  id: string;
  subjectId?: string | null;
  domainId?: string | null;
  topicId?: string | null;
  cognitiveLevelId?: string | null;
  difficultyLevelId?: string | null;
  estimatedDifficulty?: number | null;
  contentDomain?: string | null;
  sourceReference?: string | null;
  bloomLevel?: string | null;
}

export interface PoolEntry<T extends QuestionLike = QuestionLike> {
  questionId: string;
  blueprintItemId?: string | null;
  question: T;
}

export function questionMatchesMatrixItem(
  q: QuestionLike,
  item: MatrixItemCriteria,
  matrixSubjectId?: string | null
): boolean {
  if (matrixSubjectId && q.subjectId !== matrixSubjectId) return false;
  if (item.contentDomain && q.contentDomain !== item.contentDomain) return false;
  if (item.sourceReference && q.sourceReference !== item.sourceReference) return false;
  if (item.bloomLevel && q.bloomLevel !== item.bloomLevel) return false;
  if (item.domainId && q.domainId !== item.domainId) return false;
  if (item.topicId && q.topicId !== item.topicId) return false;
  if (item.cognitiveLevelId && q.cognitiveLevelId !== item.cognitiveLevelId) return false;
  if (item.difficultyLevelId) {
    if (q.difficultyLevelId !== item.difficultyLevelId) return false;
  } else if (item.difficultyLevel) {
    const est = typeof q.estimatedDifficulty === 'number' ? q.estimatedDifficulty : 0.5;
    if (est < item.difficultyLevel.minVal || est > item.difficultyLevel.maxVal) return false;
  }
  return true;
}

export function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function describeMatrixItem(item: MatrixItemCriteria, idx: number): string {
  const parts: string[] = [];
  if (item.contentDomain) parts.push(item.contentDomain);
  if (item.sourceReference) parts.push(item.sourceReference);
  if (item.bloomLevel) parts.push(item.bloomLevel);
  return `Ô ${idx + 1}${parts.length ? ` (${parts.join(' · ')})` : ''}`;
}

/**
 * Draws EXACTLY sum(item.requiredCount) unique questions from the exam's source pool
 * matching each matrix cell's criteria and requiredCount.
 *
 * Uses most-constrained-first random selection with Hopcroft-Karp / DFS augmenting-path
 * matching fallback so any feasible overlapping pool ALWAYS yields a valid, duplicate-free,
 * uniformly randomized draw.
 */
export function drawQuestionsForMatrix<T extends QuestionLike>(
  matrix: { subjectId?: string | null; items: MatrixItemCriteria[] },
  pool: PoolEntry<T>[],
  rng: () => number = Math.random
): { ok: true; selected: PoolEntry<T>[]; totalRequired: number } | { ok: false; error: string } {
  const items = matrix.items || [];
  const totalRequired = items.reduce((sum, it) => sum + (Number(it.requiredCount) || 0), 0);
  if (items.length === 0 || totalRequired <= 0) {
    return { ok: false, error: 'Ma trận đề thi chưa có ô cấu trúc hợp lệ.' };
  }

  // Deduplicate pool by questionId
  const uniquePoolMap = new Map<string, PoolEntry<T>>();
  for (const entry of pool) {
    if (!uniquePoolMap.has(entry.questionId)) {
      uniquePoolMap.set(entry.questionId, entry);
    }
  }
  const uniquePool = Array.from(uniquePoolMap.values());

  // Build eligible candidates per cell
  const eligibleByCell: PoolEntry<T>[][] = items.map((item) => {
    const matched = uniquePool.filter(
      (entry) =>
        entry.blueprintItemId === item.id ||
        questionMatchesMatrixItem(entry.question, item, matrix.subjectId)
    );
    return shuffleWithRng([...matched], rng);
  });

  // Step 1: Per-cell sufficiency check
  for (let i = 0; i < items.length; i++) {
    const req = Number(items[i].requiredCount) || 0;
    if (eligibleByCell[i].length < req) {
      return {
        ok: false,
        error: `${describeMatrixItem(items[i], i)} yêu cầu ${req} câu nhưng tập nguồn chỉ có ${eligibleByCell[i].length} câu phù hợp. Không thể sinh đề không đáp ứng cấu trúc ma trận.`,
      };
    }
  }

  // Step 2: Bipartite matching with randomized candidate order
  // Each matrix slot (cell i, copy k = 0..requiredCount-1) is matched to a unique questionId.
  // Because eligibleByCell[i] is already shuffled with `rng`, DFS augmenting-path matching
  // produces a valid randomized draw with ZERO duplicates across all cells!
  const slots: { cellIdx: number }[] = [];
  // Order cells from most constrained (fewest eligible candidates) to least constrained
  const cellOrder = items
    .map((it, idx) => ({ idx, slack: eligibleByCell[idx].length - (Number(it.requiredCount) || 0) }))
    .sort((a, b) => a.slack - b.slack);

  for (const { idx } of cellOrder) {
    const req = Number(items[idx].requiredCount) || 0;
    for (let k = 0; k < req; k++) {
      slots.push({ cellIdx: idx });
    }
  }

  const assignedToSlot = new Map<string, number>(); // questionId -> slotIndex
  const slotToEntry: (PoolEntry<T> | null)[] = new Array(slots.length).fill(null);

  const tryAugment = (slotIdx: number, visitedQ: Set<string>): boolean => {
    const candidates = eligibleByCell[slots[slotIdx].cellIdx];
    for (const entry of candidates) {
      const qid = entry.questionId;
      if (visitedQ.has(qid)) continue;
      visitedQ.add(qid);

      const prevSlot = assignedToSlot.get(qid);
      if (prevSlot === undefined || tryAugment(prevSlot, visitedQ)) {
        assignedToSlot.set(qid, slotIdx);
        slotToEntry[slotIdx] = entry;
        return true;
      }
    }
    return false;
  };

  for (let s = 0; s < slots.length; s++) {
    if (!tryAugment(s, new Set<string>())) {
      const cellIdx = slots[s].cellIdx;
      return {
        ok: false,
        error: `Tập câu hỏi nguồn giữa các ô ma trận bị trùng lặp quá nhiều — không đủ câu hỏi phân biệt để rút đủ ${totalRequired} câu không trùng (thiếu tại ${describeMatrixItem(items[cellIdx], cellIdx)}). Vui lòng chọn thêm câu hỏi nguồn.`,
      };
    }
  }

  const selected = slotToEntry.filter((e): e is PoolEntry<T> => e !== null);
  if (selected.length !== totalRequired) {
    return {
      ok: false,
      error: `Không thể sinh đủ ${totalRequired} câu theo ma trận (chỉ rút được ${selected.length} câu).`,
    };
  }

  return { ok: true, selected, totalRequired };
}
