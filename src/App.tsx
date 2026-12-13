import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, Loader2, LogOut, RefreshCw, Search, X } from 'lucide-react';
import { AccessPendingScreen } from '@/src/components/access-pending-screen';
import { AdminUsersView } from '@/src/components/admin-users-view';
import { AgendaView } from '@/src/components/agenda-view';
import { BoardSkeleton } from '@/src/components/board-skeleton';
import { CompletedList } from '@/src/components/completed-list';
import { ConfirmActionModal } from '@/src/components/confirm-action-modal';
import { DailyKanbanBoard } from '@/src/components/daily-kanban-board';
import { DayStrip } from '@/src/components/day-strip';
import { KanbanBoard } from '@/src/components/kanban-board';
import { LoginScreen } from '@/src/components/login-screen';
import { MeetingModal } from '@/src/components/meeting-modal';
import { SendMeetLinkModal } from '@/src/components/send-meet-link-modal';
import { SidebarNav } from '@/src/components/sidebar-nav';
import { TaskModal } from '@/src/components/task-modal';
import { ToastBanner } from '@/src/components/toast-banner';
import { TopBar } from '@/src/components/top-bar';
import { UserPermissionsModal } from '@/src/components/user-permissions-modal';
import { useAdminUsers } from '@/src/hooks/use-admin-users';
import { useAgenda } from '@/src/hooks/use-agenda';
import { ToastFeedback, useTasks } from '@/src/hooks/use-tasks';
import { useTheme } from '@/src/hooks/use-theme';
import {
  ensureUserProfile,
  subscribeUserProfile,
  updateOwnRequestNote,
} from '@/src/services/firebase';
import {
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
} from '@/src/services/google-auth';
import {
  Appointment,
  AppointmentFormValues,
  AppointmentSource,
  SendMeetEmailValues,
} from '@/src/types/agenda';
import {
  DayFilterValue,
  Task,
  TaskFormValues,
  TaskStatus,
  ViewMode,
} from '@/src/types/task';
import { AccessStatus, UserProfileRecord, UserRole } from '@/src/types/user';
import {
  addDaysISO,
  formatDateBR,
  formatFullDayTitle,
  getTodayISO,
  getWeekDays,
} from '@/src/utils/date-utils';

type PendingConfirmation =
  | {
      kind: 'save_google_event';
      values: AppointmentFormValues;
      existing: Appointment | null;
    }
  | {
      kind: 'delete_appointment';
      appointment: Appointment;
    }
  | {
      kind: 'send_meet_email';
      payload: SendMeetEmailValues;
    }
  | {
      kind: 'reject_user';
      target: UserProfileRecord;
    }
  | {
      kind: 'promote_admin';
      target: UserProfileRecord;
    }
  | {
      kind: 'demote_admin';
      target: UserProfileRecord;
    };

/**
 * Aplicação principal DiaKanban — Gerenciador multiusuário de tarefas em modelo Kanban,
 * agenda de reuniões/calls e controle de aprovação de acesso e administradores.
 */
export default function App() {
  const { theme, toggleTheme } = useTheme();
  const todayISO = getTodayISO();

  // Estado de autenticação Google, perfil RBAC em tempo real e aprovação de acesso
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [profileReady, setProfileReady] = useState<boolean>(false);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState<boolean>(false);

  const initializeProfile = useCallback(async (user: User) => {
    setProfileReady(false);
    setAuthError(null);
    if (!user.emailVerified) {
      setAuthError(
        'Sua conta Google precisa estar com o e-mail verificado para acessar o DiaKanban.'
      );
      await signOutGoogle();
      return;
    }
    try {
      const createdOrLoaded = await ensureUserProfile(user);
      setUserProfile(createdOrLoaded);
      setProfileReady(true);
    } catch (err) {
      let detail = '';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          detail = parsed.error ? ` (${parsed.error})` : ` (${err.message})`;
        } catch {
          detail = err.message ? ` (${err.message})` : '';
        }
      }
      setAuthError(
        `Não foi possível carregar o perfil da sua conta${detail}. Tente novamente em instantes.`
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuthState((user) => {
      if (!active) return;
      if (!user) {
        setCurrentUser(null);
        setUserProfile(null);
        setProfileReady(false);
        setAuthReady(true);
        return;
      }

      setCurrentUser(user);
      setAuthReady(true);
      void initializeProfile(user);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [initializeProfile]);

  // Acompanha em tempo real mudanças no perfil do usuário (aprovação, revogação ou promoção a admin)
  useEffect(() => {
    if (!currentUser || !profileReady) return;
    return subscribeUserProfile(
      currentUser.uid,
      (profile) => {
        if (profile) {
          setUserProfile(profile);
        }
      },
      (msg) => setAuthError(msg)
    );
  }, [currentUser, profileReady]);

  const isApproved = Boolean(
    profileReady && userProfile && userProfile.accessStatus === AccessStatus.APPROVED
  );
  const isAdmin = Boolean(isApproved && userProfile?.role === UserRole.ADMIN);

  const {
    tasks,
    isLoading,
    error,
    toast,
    dismissToast,
    clearError,
    addTask,
    quickAddTask,
    updateTask,
    moveTaskStatus,
    moveTaskDate,
    cycleTaskStatus,
    addComment,
    updateComment,
    deleteComment,
    deleteTask,
    undoDelete,
    resetDemoTasks,
    exportTasksJSON,
  } = useTasks(currentUser, isApproved);

  const {
    appointments,
    googleUser,
    isGoogleConnected,
    isAuthenticating,
    isSyncingCalendar,
    isBusyAction,
    agendaError,
    agendaFeedback,
    clearAgendaError,
    clearAgendaFeedback,
    connectWorkspace,
    disconnectWorkspaceToken,
    syncGoogleCalendar,
    generateInstantMeetLink,
    saveAppointment,
    removeAppointment,
    sendMeetEmail,
  } = useAgenda(currentUser, isApproved);

  const {
    users: managedUsers,
    pendingCount: pendingAccessCount,
    isLoadingUsers,
    busyUserId,
    adminError,
    adminFeedback,
    clearAdminError,
    clearAdminFeedback,
    approveUser,
    rejectUser,
    promoteToAdmin,
    demoteToMember,
  } = useAdminUsers(currentUser?.uid ?? null, isAdmin);

  // Estados de navegação e filtros
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.KANBAN_STATUS);
  const [weekReferenceISO, setWeekReferenceISO] = useState<string>(todayISO);
  const [selectedDayFilter, setSelectedDayFilter] = useState<DayFilterValue>('all');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);

  // Estado do modal de tarefas (por ID para sincronizar comentários em tempo real)
  const [isTaskModalOpen, setIsTaskModalOpen] = useState<boolean>(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [modalInitialStatus, setModalInitialStatus] = useState<TaskStatus>(TaskStatus.TODO);
  const [modalInitialDate, setModalInitialDate] = useState<string>(todayISO);

  // Estados dos modais de Agenda, Envio de Meet e Confirmação obrigatória
  const [isMeetingModalOpen, setIsMeetingModalOpen] = useState<boolean>(false);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [meetingInitialDate, setMeetingInitialDate] = useState<string>(todayISO);

  const [sendMeetTarget, setSendMeetTarget] = useState<{
    appointment: Appointment | null;
    standaloneLink: string;
  } | null>(null);

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  const editingTask = useMemo(
    () => (editingTaskId ? tasks.find((t) => t.id === editingTaskId) ?? null : null),
    [tasks, editingTaskId]
  );

  const weekDays = useMemo(() => getWeekDays(weekReferenceISO), [weekReferenceISO]);

  // Busca em tempo real (tarefas: título, descrição e comentários)
  const searchFilteredTasks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return tasks;
    return tasks.filter(
      (task) =>
        task.title.toLowerCase().includes(query) ||
        task.description.toLowerCase().includes(query) ||
        task.comments.some((comment) => comment.content.toLowerCase().includes(query))
    );
  }, [tasks, searchQuery]);

  // Busca em tempo real (reuniões/calls: título, descrição e participantes)
  const searchFilteredAppointments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return appointments;
    return appointments.filter(
      (appt) =>
        appt.title.toLowerCase().includes(query) ||
        appt.description.toLowerCase().includes(query) ||
        appt.attendees.some((email) => email.toLowerCase().includes(query))
    );
  }, [appointments, searchQuery]);

  // Tarefas visíveis conforme a visão selecionada
  const visibleTasks = useMemo(() => {
    if (viewMode === ViewMode.TODAY) {
      return searchFilteredTasks.filter((t) => t.dueDate === todayISO);
    }

    if (viewMode === ViewMode.COMPLETED) {
      return searchFilteredTasks.filter((t) => t.status === TaskStatus.DONE);
    }

    if (viewMode === ViewMode.KANBAN_DAYS) {
      if (statusFilter === 'all') return searchFilteredTasks;
      return searchFilteredTasks.filter((t) => t.status === statusFilter);
    }

    if (selectedDayFilter === 'all') return searchFilteredTasks;
    if (selectedDayFilter === 'overdue') {
      return searchFilteredTasks.filter(
        (t) => t.status !== TaskStatus.DONE && t.dueDate < todayISO
      );
    }
    return searchFilteredTasks.filter((t) => t.dueDate === selectedDayFilter);
  }, [searchFilteredTasks, viewMode, todayISO, statusFilter, selectedDayFilter]);

  const activeDefaultDate = useMemo(() => {
    if (viewMode === ViewMode.TODAY) return todayISO;
    if (
      viewMode === ViewMode.KANBAN_STATUS &&
      selectedDayFilter !== 'all' &&
      selectedDayFilter !== 'overdue'
    ) {
      return selectedDayFilter;
    }
    return todayISO;
  }, [viewMode, selectedDayFilter, todayISO]);

  // Se o usuário perder permissão de admin enquanto estiver na tela de Gestão de Acessos, volta ao Kanban
  useEffect(() => {
    if (!isAdmin && viewMode === ViewMode.ADMIN_USERS) {
      setViewMode(ViewMode.KANBAN_STATUS);
    }
  }, [isAdmin, viewMode]);

  // Busca em tempo real de usuários no painel administrativo
  const searchFilteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return managedUsers;
    return managedUsers.filter(
      (u) =>
        u.displayName.toLowerCase().includes(query) ||
        u.email.toLowerCase().includes(query) ||
        u.requestNote.toLowerCase().includes(query)
    );
  }, [managedUsers, searchQuery]);

  const viewTitle = useMemo(() => {
    switch (viewMode) {
      case ViewMode.KANBAN_DAYS:
        return 'Quadro por Dias';
      case ViewMode.TODAY:
        return 'Agenda de Hoje';
      case ViewMode.AGENDA:
        return 'Reuniões e Calls';
      case ViewMode.ADMIN_USERS:
        return 'Gestão de Acessos';
      case ViewMode.COMPLETED:
        return 'Atividades Concluídas';
      case ViewMode.KANBAN_STATUS:
      default:
        return 'Quadro Kanban';
    }
  }, [viewMode]);

  const activeContextLabel = useMemo(() => {
    if (viewMode === ViewMode.TODAY) {
      return formatFullDayTitle(todayISO);
    }
    if (viewMode === ViewMode.KANBAN_STATUS) {
      if (selectedDayFilter === 'all') {
        return 'Exibindo todas as atividades por status';
      }
      if (selectedDayFilter === 'overdue') {
        return 'Exibindo atividades pendentes com data anterior a hoje';
      }
      return `Filtrado para ${formatFullDayTitle(selectedDayFilter)}`;
    }
    if (viewMode === ViewMode.KANBAN_DAYS) {
      return 'Arraste os cartões entre colunas para reagendar a data ou clique no status para avançar';
    }
    return 'Histórico organizado por data de entrega';
  }, [viewMode, selectedDayFilter, todayISO]);

  // Handlers de autenticação Google (login básico separado dos escopos do Workspace)
  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle(false, false);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const msg = err instanceof Error ? err.message : '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';

      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        setAuthError('Login cancelado antes da conclusão. Tente novamente quando quiser.');
      } else if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setAuthError(
          `O domínio "${host}" não está autorizado no Firebase Authentication (${code || 'auth/unauthorized-domain'}).`
        );
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthError(
          `O navegador bloqueou a janela de login do Google. Libere popups para "${host}" e tente novamente.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'O provedor de login Google não está ativado no Firebase Authentication (auth/operation-not-allowed).'
        );
      } else {
        const detail = code || msg;
        setAuthError(
          `Não foi possível autenticar com o Google${detail ? ` (${detail})` : ''}. Verifique se popups estão permitidos.`
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setIsPermissionsModalOpen(false);
    setIsTaskModalOpen(false);
    setIsMeetingModalOpen(false);
    setSendMeetTarget(null);
    setPendingConfirm(null);
    setIsMobileSidebarOpen(false);
    setSearchQuery('');
    setSelectedDayFilter('all');
    setStatusFilter('all');
    setViewMode(ViewMode.KANBAN_STATUS);
    await signOutGoogle();
  };

  // Handlers de tarefas (erros já tratados e exibidos pelo hook useTasks)
  const handleOpenNewTask = (status = TaskStatus.TODO, dueDate?: string) => {
    setEditingTaskId(null);
    setModalInitialStatus(status);
    setModalInitialDate(dueDate || activeDefaultDate);
    setIsTaskModalOpen(true);
  };

  const handleOpenEditTask = (task: Task) => {
    setEditingTaskId(task.id);
    setIsTaskModalOpen(true);
  };

  const handleTaskModalSubmit = (values: TaskFormValues, existingId?: string) => {
    if (existingId) {
      void updateTask(existingId, values).catch(() => {});
    } else {
      void addTask(values).catch(() => {});
    }
  };

  // Handlers de agenda e reuniões com confirmação explícita para mutações do Google Workspace
  const handleOpenNewAppointment = (dateISO?: string) => {
    setEditingAppointment(null);
    setMeetingInitialDate(dateISO || todayISO);
    setIsMeetingModalOpen(true);
  };

  const handleOpenEditAppointment = (appointment: Appointment) => {
    setEditingAppointment(appointment);
    setIsMeetingModalOpen(true);
  };

  const handleRequestSaveAppointment = async (
    values: AppointmentFormValues,
    existing?: Appointment | null
  ) => {
    const willMutateGoogleCalendar =
      isGoogleConnected &&
      (existing?.source === AppointmentSource.GOOGLE_CALENDAR ||
        (!existing && values.syncToGoogleCalendar));

    if (willMutateGoogleCalendar) {
      setPendingConfirm({
        kind: 'save_google_event',
        values,
        existing: existing ?? null,
      });
      return;
    }

    try {
      await saveAppointment(values, existing ?? null);
      setIsMeetingModalOpen(false);
    } catch {
      // Erro já exibido pela barra de alerta
    }
  };

  const handleRequestDeleteAppointment = (appointment: Appointment) => {
    setPendingConfirm({
      kind: 'delete_appointment',
      appointment,
    });
  };

  const handleRequestSendMeetEmail = (payload: SendMeetEmailValues) => {
    setPendingConfirm({
      kind: 'send_meet_email',
      payload,
    });
  };

  const handleExecuteConfirmedAction = async () => {
    if (!pendingConfirm) return;
    try {
      if (pendingConfirm.kind === 'save_google_event') {
        await saveAppointment(pendingConfirm.values, pendingConfirm.existing);
        setIsMeetingModalOpen(false);
      } else if (pendingConfirm.kind === 'delete_appointment') {
        await removeAppointment(pendingConfirm.appointment);
        setIsMeetingModalOpen(false);
      } else if (pendingConfirm.kind === 'send_meet_email') {
        await sendMeetEmail(pendingConfirm.payload);
        setSendMeetTarget(null);
      } else if (pendingConfirm.kind === 'reject_user') {
        await rejectUser(pendingConfirm.target);
      } else if (pendingConfirm.kind === 'promote_admin') {
        await promoteToAdmin(pendingConfirm.target);
      } else if (pendingConfirm.kind === 'demote_admin') {
        await demoteToMember(pendingConfirm.target);
      }
      setPendingConfirm(null);
    } catch {
      // Mantém o erro visível na tela e fecha a confirmação para o usuário revisar
      setPendingConfirm(null);
    }
  };

  // Navegação semanal e mini calendário
  const handleChangeWeek = (deltaWeeks: number) => {
    const nextRef = addDaysISO(weekReferenceISO, deltaWeeks * 7);
    setWeekReferenceISO(nextRef);
    if (viewMode === ViewMode.AGENDA && isGoogleConnected) {
      void syncGoogleCalendar(nextRef);
    }
  };

  const handleJumpToToday = () => {
    setWeekReferenceISO(todayISO);
    if (viewMode === ViewMode.KANBAN_STATUS && selectedDayFilter !== 'all') {
      setSelectedDayFilter(todayISO);
    }
    if (viewMode === ViewMode.AGENDA && isGoogleConnected) {
      void syncGoogleCalendar(todayISO);
    }
  };

  const handlePickCalendarDate = (isoDate: string) => {
    setWeekReferenceISO(isoDate);
    if (viewMode === ViewMode.AGENDA) {
      if (isGoogleConnected) void syncGoogleCalendar(isoDate);
      return;
    }
    setSelectedDayFilter(isoDate);
    setViewMode(ViewMode.KANBAN_STATUS);
  };

  const handleSelectView = (mode: ViewMode) => {
    setViewMode(mode);
    if (mode === ViewMode.TODAY) {
      setWeekReferenceISO(todayISO);
    }
    if (mode === ViewMode.AGENDA && isGoogleConnected) {
      void syncGoogleCalendar(weekReferenceISO);
    }
  };

  // Toast unificado (tarefa com Desfazer, agenda ou ação administrativa)
  const activeToast: ToastFeedback | null =
    toast ??
    (adminFeedback ? { id: 'admin-feedback', message: adminFeedback } : null) ??
    (agendaFeedback ? { id: 'agenda-feedback', message: agendaFeedback } : null);

  const handleDismissActiveToast = () => {
    if (toast) dismissToast();
    if (adminFeedback) clearAdminFeedback();
    if (agendaFeedback) clearAgendaFeedback();
  };

  // Configura o conteúdo do diálogo obrigatório de confirmação conforme a ação pendente
  const confirmModalConfig = useMemo(() => {
    if (!pendingConfirm) return null;

    if (pendingConfirm.kind === 'save_google_event') {
      const { values, existing } = pendingConfirm;
      const isEdit = Boolean(existing?.googleEventId);
      return {
        title: isEdit
          ? 'Confirmar atualização no Google Calendar'
          : 'Confirmar agendamento no Google Calendar',
        description: isEdit
          ? 'Você confirma atualizar este compromisso na sua conta do Google Calendar? Os participantes listados poderão receber uma notificação de atualização.'
          : 'Você confirma criar este compromisso na sua conta do Google Calendar? Uma sala do Google Meet e os convites aos participantes serão processados conforme configurado.',
        confirmLabel: isEdit ? 'Confirmar atualização' : 'Confirmar agendamento',
        tone: 'primary' as const,
        details: [
          { label: 'Compromisso', value: values.title },
          {
            label: 'Data e horário',
            value: `${formatDateBR(values.date)} · ${values.startTime} – ${values.endTime}`,
          },
          {
            label: 'Google Meet',
            value: values.meetLink
              ? values.meetLink
              : values.generateGoogleMeet
              ? 'Será gerado automaticamente'
              : 'Sem link de vídeo',
          },
          {
            label: 'Participantes',
            value:
              values.attendees.length > 0
                ? values.attendees.join(', ')
                : 'Apenas você',
          },
        ],
      };
    }

    if (pendingConfirm.kind === 'delete_appointment') {
      const { appointment } = pendingConfirm;
      const isGoogle = appointment.source === AppointmentSource.GOOGLE_CALENDAR;
      return {
        title: isGoogle
          ? 'Excluir compromisso do Google Calendar?'
          : 'Excluir compromisso da agenda?',
        description: isGoogle
          ? 'Esta ação removerá permanentemente o evento do seu Google Calendar e não pode ser desfeita.'
          : 'Esta ação removerá o compromisso da sua agenda privada.',
        confirmLabel: 'Confirmar exclusão',
        tone: 'danger' as const,
        details: [
          { label: 'Compromisso', value: appointment.title },
          {
            label: 'Data e horário',
            value: `${formatDateBR(appointment.date)} · ${appointment.startTime} – ${appointment.endTime}`,
          },
          {
            label: 'Origem',
            value: isGoogle ? 'Google Calendar' : 'Agenda Privada',
          },
        ],
      };
    }

    if (pendingConfirm.kind === 'send_meet_email') {
      const { payload } = pendingConfirm;
      return {
        title: 'Confirmar envio do link por e-mail',
        description:
          'Revise os destinatários e o link da sala antes de enviar o convite usando sua conta do Gmail.',
        confirmLabel: 'Enviar e-mail',
        tone: 'primary' as const,
        details: [
          { label: 'Para', value: payload.recipients.join(', ') },
          { label: 'Assunto', value: payload.subject },
          { label: 'Link Meet', value: payload.meetLink },
        ],
      };
    }

    if (pendingConfirm.kind === 'promote_admin') {
      const { target } = pendingConfirm;
      return {
        title: 'Conceder permissão de administrador?',
        description:
          'Este usuário poderá aprovar ou recusar novas solicitações de acesso e gerenciar permissões de administrador. As tarefas e agendas individuais continuam privadas.',
        confirmLabel: 'Tornar administrador',
        tone: 'primary' as const,
        details: [
          { label: 'Usuário', value: target.displayName },
          { label: 'E-mail', value: target.email },
          { label: 'Novo perfil', value: 'Administrador' },
        ],
      };
    }

    if (pendingConfirm.kind === 'demote_admin') {
      const { target } = pendingConfirm;
      return {
        title: 'Remover permissão de administrador?',
        description:
          'Este usuário continuará com acesso normal às suas próprias tarefas e agenda, mas não poderá mais gerenciar solicitações ou outros administradores.',
        confirmLabel: 'Remover admin',
        tone: 'danger' as const,
        details: [
          { label: 'Usuário', value: target.displayName },
          { label: 'E-mail', value: target.email },
          { label: 'Novo perfil', value: 'Membro' },
        ],
      };
    }

    const { target } = pendingConfirm;
    const wasApproved = target.accessStatus === AccessStatus.APPROVED;
    return {
      title: wasApproved ? 'Revogar acesso do usuário?' : 'Recusar solicitação de acesso?',
      description: wasApproved
        ? 'O usuário perderá acesso imediato ao aplicativo e, caso seja administrador, terá esse privilégio removido.'
        : 'A solicitação será marcada como recusada e o usuário não poderá entrar no quadro até ser aprovado posteriormente.',
      confirmLabel: wasApproved ? 'Revogar acesso' : 'Recusar solicitação',
      tone: 'danger' as const,
      details: [
        { label: 'Usuário', value: target.displayName },
        { label: 'E-mail', value: target.email },
      ],
    };
  }, [pendingConfirm]);

  const isAgendaMode = viewMode === ViewMode.AGENDA;
  const isAdminUsersMode = viewMode === ViewMode.ADMIN_USERS && isAdmin;

  const activeErrorMessage = isAdminUsersMode
    ? adminError
    : isAgendaMode
    ? agendaError
    : error;
  const handleClearActiveError = isAdminUsersMode
    ? clearAdminError
    : isAgendaMode
    ? clearAgendaError
    : clearError;

  // Gate de autenticação: aguarda inicialização do Firebase Auth
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Verificando sua sessão...</span>
        </div>
      </div>
    );
  }

  // Sem usuário autenticado: exibe a tela dedicada de login com Google
  if (!currentUser) {
    return (
      <LoginScreen
        theme={theme}
        isSigningIn={isSigningIn}
        authError={authError}
        onSignInGoogle={() => void handleGoogleSignIn()}
        onToggleTheme={toggleTheme}
      />
    );
  }

  // Aguarda criação/validação do documento de perfil `/users/{uid}` antes de verificar aprovação
  if (!profileReady || !userProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {authError ? (
          <div className="w-full max-w-md rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 space-y-4">
            <div className="flex items-start gap-2.5 text-red-600 dark:text-red-400">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h1 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  Não foi possível inicializar sua conta
                </h1>
                <p className="text-sm text-[var(--text-secondary)]">{authError}</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] rounded-lg whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sair</span>
              </button>
              <button
                type="button"
                onClick={() => void initializeProfile(currentUser)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] rounded-lg whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tentar novamente</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
            <span>Preparando seu espaço privado...</span>
          </div>
        )}
      </div>
    );
  }

  // Gate de aprovação: usuários pendentes ou recusados aguardam liberação do administrador
  if (!isApproved) {
    return (
      <AccessPendingScreen
        profile={userProfile}
        theme={theme}
        onSaveRequestNote={(note) => updateOwnRequestNote(currentUser.uid, note)}
        onToggleTheme={toggleTheme}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Navegação lateral e mini calendário */}
      <SidebarNav
        user={currentUser}
        isAdmin={isAdmin}
        pendingAccessCount={pendingAccessCount}
        tasks={tasks}
        appointments={appointments}
        viewMode={viewMode}
        selectedDayFilter={selectedDayFilter}
        theme={theme}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onSelectView={handleSelectView}
        onPickCalendarDate={handlePickCalendarDate}
        onToggleTheme={toggleTheme}
        onExportJSON={exportTasksJSON}
        onResetDemo={() => void resetDemoTasks().catch(() => {})}
        onOpenPermissions={() => setIsPermissionsModalOpen(true)}
        onSignOut={() => void handleSignOut()}
      />

      {/* Área principal do workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          viewTitle={viewTitle}
          searchQuery={searchQuery}
          searchPlaceholder={
            isAdminUsersMode
              ? 'Buscar usuários por nome ou e-mail...'
              : isAgendaMode
              ? 'Buscar reuniões, pautas ou participantes...'
              : 'Buscar atividades...'
          }
          primaryActionLabel={isAgendaMode ? 'Nova reunião' : 'Nova tarefa'}
          onSearchChange={setSearchQuery}
          onPrimaryAction={() =>
            isAgendaMode ? handleOpenNewAppointment() : handleOpenNewTask()
          }
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
        />

        <main className="flex-1 px-4 sm:px-6 py-5 sm:py-6 space-y-5 max-w-[1600px] w-full mx-auto">
          {/* Busca dedicada em dispositivos móveis */}
          <div className="sm:hidden relative">
            <Search
              className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="mobile-search-input" className="sr-only">
              {isAdminUsersMode
                ? 'Buscar usuários'
                : isAgendaMode
                ? 'Buscar reuniões'
                : 'Buscar atividades'}
            </label>
            <input
              id="mobile-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isAdminUsersMode
                  ? 'Buscar usuários por nome ou e-mail...'
                  : isAgendaMode
                  ? 'Buscar reuniões ou participantes...'
                  : 'Buscar atividades...'
              }
              className="w-full h-10 pl-9 pr-9 text-sm rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Alerta de erro contextual */}
          {activeErrorMessage && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-700 dark:text-red-400"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{activeErrorMessage}</span>
              </div>
              <button
                type="button"
                onClick={handleClearActiveError}
                aria-label="Fechar mensagem de erro"
                className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/40 shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Visão dedicada: Gestão Administrativa de Acessos e Permissões */}
          {isAdminUsersMode ? (
            <AdminUsersView
              users={searchFilteredUsers}
              currentAdminUid={currentUser.uid}
              isLoading={isLoadingUsers}
              busyUserId={busyUserId}
              onApproveUser={(target) => void approveUser(target)}
              onRequestRejectUser={(target) =>
                setPendingConfirm({ kind: 'reject_user', target })
              }
              onRequestPromoteAdmin={(target) =>
                setPendingConfirm({ kind: 'promote_admin', target })
              }
              onRequestDemoteAdmin={(target) =>
                setPendingConfirm({ kind: 'demote_admin', target })
              }
            />
          ) : isAgendaMode ? (
            <AgendaView
              appointments={searchFilteredAppointments}
              weekDays={weekDays}
              weekReferenceISO={weekReferenceISO}
              googleUser={googleUser}
              isGoogleConnected={isGoogleConnected}
              isAuthenticating={isAuthenticating}
              isSyncingCalendar={isSyncingCalendar}
              isBusyAction={isBusyAction}
              onConnectGoogle={() => void connectWorkspace(weekReferenceISO)}
              onDisconnectGoogle={disconnectWorkspaceToken}
              onSyncCalendar={() => void syncGoogleCalendar(weekReferenceISO)}
              onChangeWeek={handleChangeWeek}
              onJumpToToday={handleJumpToToday}
              onNewAppointment={handleOpenNewAppointment}
              onEditAppointment={handleOpenEditAppointment}
              onRequestDeleteAppointment={handleRequestDeleteAppointment}
              onOpenSendMeetModal={(appointment) =>
                setSendMeetTarget({ appointment, standaloneLink: '' })
              }
              onGenerateQuickMeet={generateInstantMeetLink}
              onOpenSendStandaloneMeet={(meetLink) =>
                setSendMeetTarget({ appointment: null, standaloneLink: meetLink })
              }
            />
          ) : (
            <>
              {/* Faixa de dias da semana e controles de visão Kanban */}
              {(viewMode === ViewMode.KANBAN_STATUS || viewMode === ViewMode.KANBAN_DAYS) && (
                <DayStrip
                  allTasks={searchFilteredTasks}
                  weekDays={weekDays}
                  weekReferenceISO={weekReferenceISO}
                  selectedDayFilter={selectedDayFilter}
                  viewMode={viewMode}
                  statusFilter={statusFilter}
                  onSelectDayFilter={setSelectedDayFilter}
                  onChangeWeek={handleChangeWeek}
                  onJumpToToday={handleJumpToToday}
                  onChangeViewMode={setViewMode}
                  onChangeStatusFilter={setStatusFilter}
                />
              )}

              {/* Linha de contexto da visão ativa */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  {activeContextLabel}
                </p>
                <div className="flex items-center gap-3 text-xs text-[var(--text-muted)] font-mono-tabular">
                  <span>
                    {String(visibleTasks.length).padStart(2, '0')}{' '}
                    {visibleTasks.length === 1 ? 'atividade' : 'atividades'}
                  </span>
                  {viewMode === ViewMode.KANBAN_STATUS && selectedDayFilter !== 'all' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setSelectedDayFilter('all')}
                        className="font-sans font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap"
                      >
                        Ver todos os dias
                      </button>
                    </>
                  )}
                  {searchQuery && (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="font-sans font-medium text-[var(--accent-primary)] hover:underline whitespace-nowrap"
                      >
                        Limpar busca
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Conteúdo principal de tarefas */}
              {isLoading ? (
                <BoardSkeleton />
              ) : viewMode === ViewMode.KANBAN_DAYS ? (
                <DailyKanbanBoard
                  tasks={visibleTasks}
                  weekDays={weekDays}
                  onMoveDate={(id, newDate) => void moveTaskDate(id, newDate).catch(() => {})}
                  onQuickAdd={(title, status, dueDate) =>
                    void quickAddTask(title, status, dueDate).catch(() => {})
                  }
                  onOpenNewTask={(status, dueDate) => handleOpenNewTask(status, dueDate)}
                  onEditTask={handleOpenEditTask}
                  onDeleteTask={(id) => void deleteTask(id).catch(() => {})}
                  onCycleStatus={(id) => void cycleTaskStatus(id).catch(() => {})}
                  onAddComment={(taskId, content) =>
                    void addComment(taskId, content).catch(() => {})
                  }
                  onUpdateComment={(taskId, commentId, content) =>
                    void updateComment(taskId, commentId, content).catch(() => {})
                  }
                  onDeleteComment={(taskId, commentId) =>
                    void deleteComment(taskId, commentId).catch(() => {})
                  }
                />
              ) : viewMode === ViewMode.COMPLETED ? (
                <CompletedList
                  tasks={visibleTasks}
                  onReopen={(id) => void moveTaskStatus(id, TaskStatus.TODO).catch(() => {})}
                  onEdit={handleOpenEditTask}
                  onDelete={(id) => void deleteTask(id).catch(() => {})}
                  onNewTask={() => handleOpenNewTask(TaskStatus.TODO, todayISO)}
                />
              ) : (
                <KanbanBoard
                  tasks={visibleTasks}
                  defaultDueDate={activeDefaultDate}
                  onMoveStatus={(id, status) => void moveTaskStatus(id, status).catch(() => {})}
                  onQuickAdd={(title, status, dueDate) =>
                    void quickAddTask(title, status, dueDate).catch(() => {})
                  }
                  onOpenNewTask={(status, dueDate) => handleOpenNewTask(status, dueDate)}
                  onEditTask={handleOpenEditTask}
                  onDeleteTask={(id) => void deleteTask(id).catch(() => {})}
                  onCycleStatus={(id) => void cycleTaskStatus(id).catch(() => {})}
                  onAddComment={(taskId, content) =>
                    void addComment(taskId, content).catch(() => {})
                  }
                  onUpdateComment={(taskId, commentId, content) =>
                    void updateComment(taskId, commentId, content).catch(() => {})
                  }
                  onDeleteComment={(taskId, commentId) =>
                    void deleteComment(taskId, commentId).catch(() => {})
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modal de criação e edição de tarefas */}
      <TaskModal
        isOpen={isTaskModalOpen}
        editingTask={editingTask}
        initialStatus={modalInitialStatus}
        initialDueDate={modalInitialDate}
        onClose={() => setIsTaskModalOpen(false)}
        onSubmit={handleTaskModalSubmit}
        onDelete={(id) => void deleteTask(id).catch(() => {})}
        onAddComment={(taskId, content) =>
          void addComment(taskId, content).catch(() => {})
        }
        onUpdateComment={(taskId, commentId, content) =>
          void updateComment(taskId, commentId, content).catch(() => {})
        }
        onDeleteComment={(taskId, commentId) =>
          void deleteComment(taskId, commentId).catch(() => {})
        }
      />

      {/* Modal de agendamento e edição de reuniões/calls */}
      <MeetingModal
        isOpen={isMeetingModalOpen}
        editingAppointment={editingAppointment}
        initialDate={meetingInitialDate}
        isGoogleConnected={isGoogleConnected}
        isBusy={isBusyAction}
        onClose={() => setIsMeetingModalOpen(false)}
        onRequestSave={handleRequestSaveAppointment}
        onRequestDelete={handleRequestDeleteAppointment}
        onGenerateMeetLink={generateInstantMeetLink}
        onConnectGoogle={() => void connectWorkspace(weekReferenceISO)}
      />

      {/* Modal para enviar link do Google Meet por e-mail via Gmail */}
      <SendMeetLinkModal
        isOpen={Boolean(sendMeetTarget)}
        appointment={sendMeetTarget?.appointment ?? null}
        standaloneMeetLink={sendMeetTarget?.standaloneLink ?? ''}
        isGoogleConnected={isGoogleConnected}
        onClose={() => setSendMeetTarget(null)}
        onRequestSend={handleRequestSendMeetEmail}
        onConnectGoogle={() => void connectWorkspace(weekReferenceISO)}
      />

      {/* Modal de conta e permissões do usuário autenticado */}
      <UserPermissionsModal
        isOpen={isPermissionsModalOpen}
        user={currentUser}
        profile={userProfile}
        pendingRequestsCount={pendingAccessCount}
        hasWorkspaceToken={isGoogleConnected}
        isReconnectingWorkspace={isAuthenticating}
        onClose={() => setIsPermissionsModalOpen(false)}
        onOpenAdminPanel={
          isAdmin ? () => setViewMode(ViewMode.ADMIN_USERS) : undefined
        }
        onReconnectWorkspace={() => void connectWorkspace(weekReferenceISO)}
        onSignOut={() => void handleSignOut()}
      />

      {/* Diálogo obrigatório de confirmação para mutações no Google Workspace e ações administrativas */}
      <ConfirmActionModal
        isOpen={Boolean(confirmModalConfig)}
        title={confirmModalConfig?.title ?? ''}
        description={confirmModalConfig?.description ?? ''}
        details={confirmModalConfig?.details}
        confirmLabel={confirmModalConfig?.confirmLabel ?? 'Confirmar'}
        tone={confirmModalConfig?.tone ?? 'primary'}
        isLoading={isBusyAction || Boolean(busyUserId)}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => void handleExecuteConfirmedAction()}
      />

      {/* Aviso discreto com opção de desfazer */}
      <ToastBanner
        toast={activeToast}
        onUndo={() => void undoDelete().catch(() => {})}
        onDismiss={handleDismissActiveToast}
      />
    </div>
  );
}
