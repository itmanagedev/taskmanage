import { FormEvent, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Loader2,
  LogOut,
  Moon,
  Send,
  Sun,
} from 'lucide-react';
import { ThemeMode } from '@/src/hooks/use-theme';
import { AccessStatus, UserProfileRecord } from '@/src/types/user';

export interface AccessPendingScreenProps {
  /** Perfil do usuário autenticado aguardando aprovação ou recusado */
  profile: UserProfileRecord;
  /** Tema atual (claro/escuro) */
  theme: ThemeMode;
  /** Callback para salvar observação opcional para o administrador */
  onSaveRequestNote: (note: string) => Promise<void>;
  /** Callback para alternar tema claro/escuro */
  onToggleTheme: () => void;
  /** Callback para sair da conta */
  onSignOut: () => void;
}

/**
 * Tela exibida para usuários autenticados cuja solicitação de acesso está pendente
 * ou foi recusada por um administrador. O acesso é liberado automaticamente em tempo real
 * assim que um administrador aprova a conta.
 */
export function AccessPendingScreen({
  profile,
  theme,
  onSaveRequestNote,
  onToggleTheme,
  onSignOut,
}: AccessPendingScreenProps) {
  const [note, setNote] = useState<string>(profile.requestNote || '');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedOk, setSavedOk] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setNote(profile.requestNote || '');
  }, [profile.requestNote]);

  const isRejected = profile.accessStatus === AccessStatus.REJECTED;
  const initial = profile.displayName.charAt(0).toUpperCase();

  const handleSubmitNote = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveError(null);
    setSavedOk(false);
    try {
      await onSaveRequestNote(note);
      setSavedOk(true);
      window.setTimeout(() => setSavedOk(false), 3000);
    } catch {
      setSaveError('Não foi possível salvar sua observação agora. Tente novamente.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Cabeçalho simples */}
      <header className="h-14 px-6 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-4">
        <span className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
          DiaKanban
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Ativar modo escuro' : 'Ativar modo claro'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Modo escuro</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Modo claro</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sair da conta</span>
          </button>
        </div>
      </header>

      {/* Conteúdo centralizado */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <section
          aria-labelledby="access-status-title"
          className="w-full max-w-lg rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden"
        >
          <div className="p-6 sm:p-8 space-y-6">
            {/* Cabeçalho de status */}
            <div className="flex items-start gap-3.5">
              <div
                className={`p-2.5 rounded-lg shrink-0 ${
                  isRejected
                    ? 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                }`}
              >
                {isRejected ? (
                  <Ban className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Clock className="w-5 h-5" aria-hidden="true" />
                )}
              </div>

              <div className="space-y-1.5 min-w-0">
                <h1
                  id="access-status-title"
                  className="font-display text-lg sm:text-xl font-bold text-[var(--text-primary)]"
                >
                  {isRejected
                    ? 'Solicitação de acesso não aprovada'
                    : 'Aguardando aprovação de acesso'}
                </h1>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  {isRejected
                    ? 'Um administrador restringiu o acesso desta conta ao DiaKanban. Caso precise entrar, solicite a liberação diretamente ao administrador do sistema.'
                    : 'Sua solicitação de acesso foi registrada automaticamente. Assim que um administrador aprovar sua conta, seu quadro privado será liberado nesta tela.'}
                </p>
              </div>
            </div>

            {/* Identificação da conta autenticada */}
            <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-[var(--bg-subtle)]/70 border border-[var(--border-hairline)]">
              {profile.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-[var(--border-hairline)] shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[var(--accent-primary)] text-white font-display font-semibold flex items-center justify-center text-sm shrink-0">
                  {initial}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                  {profile.displayName}
                </p>
                <p className="text-xs text-[var(--text-muted)] truncate">{profile.email}</p>
              </div>

              <span
                className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                  isRejected
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {isRejected ? 'Recusado' : 'Pendente'}
              </span>
            </div>

            {/* Campo opcional de mensagem para o administrador (somente enquanto pendente) */}
            {!isRejected && (
              <form
                onSubmit={handleSubmitNote}
                className="space-y-3 pt-2 border-t border-[var(--border-hairline)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="access-request-note"
                    className="text-xs font-medium text-[var(--text-primary)]"
                  >
                    Observação para o administrador (opcional)
                  </label>
                  <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                    {note.length}/300
                  </span>
                </div>
                <textarea
                  id="access-request-note"
                  rows={3}
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ex.: Sou da equipe comercial e preciso organizar minhas atividades e reuniões."
                  className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
                />

                {saveError && (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {saveError}
                  </p>
                )}

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--text-muted)]">
                    {savedOk ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Observação enviada ao administrador
                      </span>
                    ) : (
                      'Atualização automática ao aprovar.'
                    )}
                  </span>

                  <button
                    type="submit"
                    disabled={isSaving || note.trim() === (profile.requestNote || '').trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {isSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Salvar observação</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="px-6 sm:px-8 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 flex items-center justify-between gap-3">
            <span className="text-xs text-[var(--text-muted)]">
              Deseja entrar com outra conta Google?
            </span>
            <button
              type="button"
              onClick={onSignOut}
              className="text-xs font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap shrink-0"
            >
              Trocar de conta
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
