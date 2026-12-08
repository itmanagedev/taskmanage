import { useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  Lock,
  Shield,
  ShieldOff,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { isBootstrapAdminEmail } from '@/src/services/firebase';
import {
  ACCESS_STATUS_LABELS,
  AccessStatus,
  ROLE_LABELS,
  UserProfileRecord,
  UserRole,
} from '@/src/types/user';

type AdminFilterTab = 'all' | AccessStatus;

export interface AdminUsersViewProps {
  /** Lista de usuários filtrados pela busca global */
  users: UserProfileRecord[];
  /** UID do administrador autenticado atualmente */
  currentAdminUid: string;
  /** Carregamento inicial dos usuários */
  isLoading: boolean;
  /** UID do usuário com ação em execução */
  busyUserId: string | null;
  /** Callback para aprovar uma solicitação de acesso */
  onApproveUser: (target: UserProfileRecord) => void;
  /** Callback para solicitar recusa/revogação de acesso (com confirmação) */
  onRequestRejectUser: (target: UserProfileRecord) => void;
  /** Callback para solicitar promoção de usuário a administrador (com confirmação) */
  onRequestPromoteAdmin: (target: UserProfileRecord) => void;
  /** Callback para solicitar remoção do papel de administrador (com confirmação) */
  onRequestDemoteAdmin: (target: UserProfileRecord) => void;
}

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  } catch {
    return '';
  }
}

/**
 * Painel administrativo para aprovação de solicitações de acesso ao DiaKanban
 * e controle de permissão de administradores entre os usuários aprovados.
 */
export function AdminUsersView({
  users,
  currentAdminUid,
  isLoading,
  busyUserId,
  onApproveUser,
  onRequestRejectUser,
  onRequestPromoteAdmin,
  onRequestDemoteAdmin,
}: AdminUsersViewProps) {
  const [activeTab, setActiveTab] = useState<AdminFilterTab>('all');

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    let admins = 0;
    for (const u of users) {
      if (u.accessStatus === AccessStatus.PENDING) pending += 1;
      else if (u.accessStatus === AccessStatus.APPROVED) approved += 1;
      else if (u.accessStatus === AccessStatus.REJECTED) rejected += 1;
      if (u.role === UserRole.ADMIN && u.accessStatus === AccessStatus.APPROVED) {
        admins += 1;
      }
    }
    return { pending, approved, rejected, admins, total: users.length };
  }, [users]);

  const filteredUsers = useMemo(() => {
    if (activeTab === 'all') return users;
    return users.filter((u) => u.accessStatus === activeTab);
  }, [users, activeTab]);

  const tabs: { id: AdminFilterTab; label: string; count: number }[] = [
    { id: 'all', label: 'Todos', count: counts.total },
    { id: AccessStatus.PENDING, label: 'Pendentes', count: counts.pending },
    { id: AccessStatus.APPROVED, label: 'Aprovados', count: counts.approved },
    { id: AccessStatus.REJECTED, label: 'Recusados', count: counts.rejected },
  ];

  return (
    <div className="space-y-5">
      {/* Resumo limpo e nota de privacidade */}
      <section className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-sm sm:text-base font-semibold text-[var(--text-primary)]">
              Controle de solicitações e administradores
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
              Aprove ou recuse novas contas que solicitarem acesso e defina quais usuários aprovados também terão permissão de administrador.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] shrink-0">
            <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Tarefas e agendas continuam privadas por usuário</span>
          </div>
        </div>

        {/* Métricas objetivas sem cartões aninhados */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[var(--border-hairline)]">
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Aguardando aprovação</dt>
            <dd
              className={`font-mono-tabular text-xl font-bold mt-0.5 ${
                counts.pending > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {String(counts.pending).padStart(2, '0')}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Usuários aprovados</dt>
            <dd className="font-mono-tabular text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {String(counts.approved).padStart(2, '0')}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Administradores</dt>
            <dd className="font-mono-tabular text-xl font-bold text-[var(--accent-primary)] mt-0.5">
              {String(counts.admins).padStart(2, '0')}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--text-muted)]">Recusados / bloqueados</dt>
            <dd className="font-mono-tabular text-xl font-bold text-[var(--text-secondary)] mt-0.5">
              {String(counts.rejected).padStart(2, '0')}
            </dd>
          </div>
        </dl>
      </section>

      {/* Filtros de status */}
      <div
        role="tablist"
        aria-label="Filtrar usuários por situação de acesso"
        className="flex flex-wrap items-center gap-2"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`font-mono-tabular text-[11px] ${
                  isActive ? 'text-blue-100' : 'text-[var(--text-muted)]'
                }`}
              >
                {String(tab.count).padStart(2, '0')}
              </span>
            </button>
          );
        })}
      </div>

      {/* Lista de usuários e controles de permissão */}
      {isLoading ? (
        <div
          className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-8 flex items-center justify-center gap-2 text-sm text-[var(--text-secondary)]"
          role="status"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Carregando usuários e solicitações...</span>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-12 text-center">
          <Users
            className="w-8 h-8 text-[var(--text-muted)] mx-auto mb-3 opacity-60"
            aria-hidden="true"
          />
          <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
            {activeTab === AccessStatus.PENDING
              ? 'Nenhuma solicitação pendente no momento'
              : 'Nenhum usuário encontrado neste filtro'}
          </h3>
          <p className="text-sm text-[var(--text-muted)] mt-1 max-w-md mx-auto">
            {activeTab === AccessStatus.PENDING
              ? 'Quando novos usuários entrarem com o Google pela primeira vez, as solicitações aparecerão aqui automaticamente.'
              : 'Altere o filtro ou limpe a busca para visualizar todas as contas cadastradas.'}
          </p>
        </div>
      ) : (
        <section className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden">
          <ul className="divide-y divide-[var(--border-hairline)]">
            {filteredUsers.map((item) => {
              const isSelf = item.uid === currentAdminUid;
              const isBootstrap = isBootstrapAdminEmail(item.email);
              const isBusy = busyUserId === item.uid;
              const isItemAdmin = item.role === UserRole.ADMIN;
              const initial = item.displayName.charAt(0).toUpperCase();
              const joinedDate = formatShortDate(item.createdAt);

              const statusColor =
                item.accessStatus === AccessStatus.APPROVED
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : item.accessStatus === AccessStatus.PENDING
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-red-600 dark:text-red-400';

              return (
                <li
                  key={item.uid}
                  className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[var(--bg-subtle)]/35 transition-colors"
                >
                  {/* Identidade e metadados do usuário */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    {item.photoURL ? (
                      <img
                        src={item.photoURL}
                        alt={item.displayName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-[var(--border-hairline)] shrink-0 mt-0.5"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[var(--accent-primary)] text-white font-display font-semibold text-sm flex items-center justify-center shrink-0 mt-0.5">
                        {initial}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                          {item.displayName}
                        </span>
                        {isSelf && (
                          <span className="text-xs font-medium text-[var(--accent-primary)]">
                            (Você)
                          </span>
                        )}
                        {isBootstrap && (
                          <span className="text-xs font-medium text-[var(--text-muted)]">
                            · Admin principal
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] truncate">{item.email}</p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs pt-0.5">
                        <span className={`font-medium ${statusColor}`}>
                          {ACCESS_STATUS_LABELS[item.accessStatus]}
                        </span>
                        <span className="text-[var(--text-muted)]" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={
                            isItemAdmin
                              ? 'font-semibold text-[var(--accent-primary)]'
                              : 'text-[var(--text-muted)]'
                          }
                        >
                          {ROLE_LABELS[item.role]}
                        </span>
                        {joinedDate && (
                          <>
                            <span className="text-[var(--text-muted)]" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono-tabular text-[var(--text-muted)]">
                              Cadastro em {joinedDate}
                            </span>
                          </>
                        )}
                      </div>

                      {item.requestNote && (
                        <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-subtle)]/70 rounded-md px-3 py-2 mt-2 border border-[var(--border-hairline)] leading-relaxed">
                          “{item.requestNote}”
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Controles de aprovação e papel de administrador */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isSelf || isBootstrap ? (
                      <span className="text-xs text-[var(--text-muted)] px-2 py-1">
                        {isBootstrap
                          ? 'Administrador principal protegido'
                          : 'Sua conta administrativa'}
                      </span>
                    ) : (
                      <>
                        {item.accessStatus === AccessStatus.PENDING && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onApproveUser(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              {isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>Aprovar acesso</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onRequestRejectUser(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/70 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Recusar</span>
                            </button>
                          </>
                        )}

                        {item.accessStatus === AccessStatus.APPROVED && (
                          <>
                            {isItemAdmin ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onRequestDemoteAdmin(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] bg-[var(--bg-canvas)] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>Remover admin</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onRequestPromoteAdmin(item)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--accent-primary)] bg-[var(--accent-soft)] hover:bg-blue-100 dark:hover:bg-blue-950/60 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>Tornar admin</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onRequestRejectUser(item)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Revogar acesso</span>
                            </button>
                          </>
                        )}

                        {item.accessStatus === AccessStatus.REJECTED && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onApproveUser(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>Aprovar acesso</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
