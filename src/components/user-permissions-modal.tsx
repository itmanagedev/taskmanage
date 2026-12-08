import { useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  LogOut,
  RefreshCw,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ROLE_LABELS, UserProfileRecord, UserRole } from '@/src/types/user';

export interface UserPermissionsModalProps {
  /** Controla visibilidade do modal */
  isOpen: boolean;
  /** Usuário Google autenticado */
  user: User;
  /** Perfil RBAC sincronizado do Firestore */
  profile: UserProfileRecord;
  /** Quantidade de solicitações pendentes (para administradores) */
  pendingRequestsCount: number;
  /** Indica se a autorização de Calendar/Meet/Gmail está ativa nesta sessão */
  hasWorkspaceToken: boolean;
  /** Indica renovação de autorização em andamento */
  isReconnectingWorkspace: boolean;
  /** Callback para fechar o modal */
  onClose: () => void;
  /** Callback para abrir o painel de gestão de acessos e administradores */
  onOpenAdminPanel?: () => void;
  /** Callback para renovar autorização Google Calendar/Meet/Gmail */
  onReconnectWorkspace: () => void;
  /** Callback para sair da conta */
  onSignOut: () => void;
}

/**
 * Painel de conta e permissões do usuário autenticado.
 * Exibe papel RBAC (Administrador ou Membro), isolamento de dados por UID,
 * atalho para gerenciamento de acessos (quando admin) e status do Google Workspace.
 */
export function UserPermissionsModal({
  isOpen,
  user,
  profile,
  pendingRequestsCount,
  hasWorkspaceToken,
  isReconnectingWorkspace,
  onClose,
  onOpenAdminPanel,
  onReconnectWorkspace,
  onSignOut,
}: UserPermissionsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayName = profile.displayName || user.displayName || user.email?.split('@')[0] || 'Usuário';
  const initial = displayName.charAt(0).toUpperCase();
  const isAdmin = profile.role === UserRole.ADMIN;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-permissions-title"
    >
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <ShieldCheck
              className="w-4 h-4 text-[var(--accent-primary)] shrink-0"
              aria-hidden="true"
            />
            <h2
              id="user-permissions-title"
              className="font-display text-base font-semibold text-[var(--text-primary)]"
            >
              Minha conta e permissões
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Dados da conta conectada */}
          <div className="flex items-center gap-3.5">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-full object-cover border border-[var(--border-hairline)] shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-[var(--accent-primary)] text-white font-display font-semibold flex items-center justify-center text-base shrink-0">
                {initial}
              </div>
            )}

            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                {displayName}
              </p>
              <p className="text-xs text-[var(--text-muted)] truncate">{user.email}</p>
              <p className="font-mono-tabular text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                Perfil: <strong className="font-semibold text-[var(--text-primary)]">{ROLE_LABELS[profile.role]}</strong> · Acesso aprovado
              </p>
            </div>
          </div>

          {/* Atalho rápido para o administrador gerenciar solicitações e promover outros admins */}
          {isAdmin && onOpenAdminPanel && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdminPanel();
              }}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-primary)] hover:bg-blue-100 dark:hover:bg-blue-950/60 transition-colors text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">
                    Gerenciar solicitações e administradores
                  </p>
                  <p className="text-[11px] opacity-85 truncate">
                    {pendingRequestsCount > 0
                      ? `${pendingRequestsCount} ${
                          pendingRequestsCount === 1
                            ? 'solicitação aguardando aprovação'
                            : 'solicitações aguardando aprovação'
                        }`
                      : 'Aprovar novos acessos e definir permissões de admin'}
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          )}

          {/* Regras de isolamento e permissões ativas */}
          <div className="border-t border-[var(--border-hairline)] pt-4 space-y-3">
            <h3 className="font-display text-xs font-semibold text-[var(--text-primary)]">
              Isolamento e permissões de acesso
            </h3>

            <dl className="divide-y divide-[var(--border-hairline)] text-xs">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[var(--text-secondary)]">Nível de permissão</dt>
                <dd
                  className={`font-semibold whitespace-nowrap ${
                    isAdmin ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {ROLE_LABELS[profile.role]}
                </dd>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[var(--text-secondary)]">Tarefas e comentários</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Somente sua conta</span>
                </dd>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[var(--text-secondary)]">Agenda de compromissos</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Somente sua conta</span>
                </dd>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[var(--text-secondary)]">Acesso de outros usuários</dt>
                <dd className="font-medium text-[var(--text-primary)] whitespace-nowrap">
                  Bloqueado por UID
                </dd>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-[var(--text-secondary)]">Google Calendar, Meet e Gmail</dt>
                <dd className="whitespace-nowrap">
                  {hasWorkspaceToken ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sessão ativa</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={isReconnectingWorkspace}
                      onClick={onReconnectWorkspace}
                      className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isReconnectingWorkspace ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Ativar na sessão</span>
                    </button>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sair da conta</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
