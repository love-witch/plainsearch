/** 기다릴 시간 한도: 이 안에 끝난 것만 쓰고, 나머지는 뒤에서 마저 끝내 다음 검색에 쓰게 함 */
export type Background = (p: Promise<unknown>) => void;

export async function withinBudget(tasks: Promise<unknown>[], ms: number, bg?: Background): Promise<void> {
  if (!tasks.length) return;
  const all = Promise.allSettled(tasks);
  let done = false;
  await Promise.race([all.then(() => (done = true)), new Promise((r) => setTimeout(r, ms))]);
  if (!done && bg) bg(all);
}
