import {
  AlertCircle,
  CalendarDays,
  Columns3,
  Lock,
  Moon,
  Sun,
  Video,
} from 'lucide-react';
import { GoogleSignInButton } from '@/src/components/google-signin-button';
import { ThemeMode } from '@/src/hooks/use-theme';

export interface LoginScreenProps {
  /** Tema atual (claro/escuro) */
  theme: ThemeMode;
  /** Indica login com Google em andamento */
  isSigningIn: boolean;
  /** Mensagem de erro de autenticação, se houver */
  authError: string | null;
  /** Callback para iniciar autenticação com conta Google */
  onSignInGoogle: () => void;
  /** Callback para alternar entre modo claro e escuro */
  onToggleTheme: () => void;
}

/**
 * Tela de login multiusuário do DiaKanban com autenticação via Google.
 * Garante que cada usuário acesse apenas suas próprias tarefas, comentários e agenda.
 */
export function LoginScreen({
  theme,
  isSigningIn,
  authError,
  onSignInGoogle,
  onToggleTheme,
}: LoginScreenProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Cabeçalho simples com marca e alternador de tema */}
      <header className="h-14 px-6 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-4">
        <span className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          DiaKanban
        </span>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {theme === 'light' ? (
            <>
              <Moon className="w-4 h-4" aria-hidden="true" />
              <span>Modo escuro</span>
            </>
          ) : (
            <>
              <Sun className="w-4 h-4" aria-hidden="true" />
              <span>Modo claro</span>
            </>
          )}
        </button>
      </header>

      {/* Conteúdo principal dividido em duas colunas equilibradas */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 gap-12 lg:gap-16 items-center">
        {/* Coluna 1: Proposta de valor e recursos */}
        <section className="space-y-8">
          <div className="space-y-3">
            <h1
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)] leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Suas tarefas, seus dias e suas reuniões em um só lugar
            </h1>
            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Organize atividades em modelo Kanban por status ou por dia da semana, registre comentários das ações e controle sua agenda de calls com Google Meet.
            </p>
          </div>

          <ul className="space-y-4 border-t border-[var(--border-hairline)] pt-6">
            <li className="flex items-start gap-3.5">
              <Columns3
                className="w-5 h-5 text-[var(--accent-primary)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Kanban intuitivo com dias, status e comentários
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  Visualize e arraste atividades entre colunas ou dias da semana, acompanhando cada atualização no histórico do cartão.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3.5">
              <Video
                className="w-5 h-5 text-[var(--accent-primary)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Agenda integrada ao Google Calendar, Meet e Gmail
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  Agende compromissos, gere links de salas do Google Meet em um clique e envie convites diretamente pela ferramenta.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3.5">
              <Lock
                className="w-5 h-5 text-[var(--accent-primary)] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Espaço privado e isolado por usuário
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  Ambiente multiusuário protegido: cada pessoa autenticada visualiza e gerencia exclusivamente suas próprias atividades e compromissos.
                </p>
              </div>
            </li>
          </ul>
        </section>

        {/* Coluna 2: Cartão de autenticação Google */}
        <section
          aria-label="Acesso à conta"
          className="w-full max-w-md mx-auto lg:ml-auto rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
              <CalendarDays className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <span>Acesso seguro multiusuário</span>
            </div>
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Entrar no DiaKanban
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Use sua conta Google para acessar seu quadro pessoal, sincronizar em nuvem e habilitar reuniões com o Google Meet.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3.5 py-3 text-xs font-medium text-red-700 dark:text-red-400"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <div className="flex flex-col">
            <GoogleSignInButton
              onClick={onSignInGoogle}
              isLoading={isSigningIn}
              label="Continuar com o Google"
            />
          </div>

          <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2 text-xs text-[var(--text-muted)] leading-relaxed">
            <p>
              Permissões isoladas por conta: novos acessos passam por aprovação do administrador e cada usuário visualiza apenas suas próprias tarefas, comentários e compromissos.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
