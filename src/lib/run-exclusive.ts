// Runs `task` unless a previous run that shares `lock` is still pending.
// The lock is checked and set synchronously, so a second click that arrives
// before React re-renders (and disables the button) is still ignored.
export async function runExclusive(
  lock: { current: boolean },
  task: () => Promise<void>,
): Promise<boolean> {
  if (lock.current) return false;
  lock.current = true;
  try {
    await task();
    return true;
  } finally {
    lock.current = false;
  }
}
