/**
 * Estado de carregamento em esqueleto alinhado à geometria das colunas Kanban.
 */
export function BoardSkeleton() {
  return (
    <div
      className="grid grid-cols-1 md:grid-cols-3 gap-5"
      role="status"
      aria-label="Carregando quadro de tarefas"
    >
      {[0, 1, 2].map((col) => (
        <div
          key={col}
          className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border-hairline)]">
            <div className="h-4 w-28 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            <div className="h-4 w-6 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
          </div>
          {[0, 1, 2].map((card) => (
            <div
              key={card}
              className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 space-y-3"
            >
              <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-3 w-3/5 rounded bg-slate-100 dark:bg-slate-800/70 animate-pulse" />
              <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-hairline)]">
                <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
