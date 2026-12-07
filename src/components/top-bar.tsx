import { Menu, Plus, Search, X } from 'lucide-react';

export interface TopBarProps {
  /** Rótulo da visão ativa exibido na trilha de navegação */
  viewTitle: string;
  /** Valor atual da busca em tempo real */
  searchQuery: string;
  /** Placeholder contextual do campo de busca */
  searchPlaceholder?: string;
  /** Rótulo do botão de ação primária */
  primaryActionLabel?: string;
  /** Callback ao digitar na busca */
  onSearchChange: (value: string) => void;
  /** Callback para abrir o modal de criação principal */
  onPrimaryAction: () => void;
  /** Callback para abrir a gaveta lateral em dispositivos móveis */
  onOpenMobileMenu: () => void;
}

/**
 * Barra superior compacta de 1 linha seguindo o contrato de layout SaaS:
 * Trilha de navegação à esquerda, busca ao centro e 1 ação primária à direita.
 */
export function TopBar({
  viewTitle,
  searchQuery,
  searchPlaceholder = 'Buscar atividades...',
  primaryActionLabel = 'Nova tarefa',
  onSearchChange,
  onPrimaryAction,
  onOpenMobileMenu,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-14 bg-[var(--bg-surface)]/95 backdrop-blur-xs border-b border-[var(--border-hairline)] px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
      {/* Zona 1: Menu mobile + Trilha de navegação */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu lateral"
          className="lg:hidden p-2 -ml-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <nav aria-label="Localização atual" className="flex items-center gap-2 text-sm min-w-0">
          <span className="lg:hidden font-display font-bold text-[var(--text-primary)] whitespace-nowrap shrink-0">
            DiaKanban
          </span>
          <span
            aria-hidden="true"
            className="lg:hidden text-[var(--text-muted)] shrink-0"
          >
            /
          </span>
          <h1 className="font-display font-semibold text-[var(--text-primary)] truncate">
            {viewTitle}
          </h1>
        </nav>
      </div>

      {/* Zona 2: Busca em tempo real */}
      <div className="hidden sm:flex items-center flex-1 max-w-md relative">
        <Search
          className="w-4 h-4 text-[var(--text-muted)] absolute left-3 pointer-events-none"
          aria-hidden="true"
        />
        <label htmlFor="task-search-input" className="sr-only">
          {searchPlaceholder}
        </label>
        <input
          id="task-search-input"
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full h-9 pl-9 pr-8 text-sm rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] focus:bg-[var(--bg-surface)] transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Limpar busca"
            className="absolute right-2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Zona 3: Ação primária única */}
      <div className="shrink-0">
        <button
          type="button"
          onClick={onPrimaryAction}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{primaryActionLabel}</span>
        </button>
      </div>
    </header>
  );
}
