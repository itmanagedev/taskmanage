import { FormEvent, KeyboardEvent, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  SendHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { TaskComment } from '@/src/types/task';
import { formatCommentTimestamp } from '@/src/utils/date-utils';

export interface TaskCommentsSectionProps {
  /** Lista de comentários já registrados na atividade */
  comments: TaskComment[];
  /** Identificador único da tarefa para acessibilidade dos campos */
  taskId: string;
  /** Callback ao enviar um novo comentário */
  onAddComment: (content: string) => void;
  /** Callback ao editar o conteúdo de um comentário existente */
  onUpdateComment: (commentId: string, content: string) => void;
  /** Callback ao remover um comentário existente */
  onDeleteComment: (commentId: string) => void;
  /** Controla se a seção inicia expandida */
  defaultExpanded?: boolean;
  /** Variante visual: compacta no cartão Kanban ou confortável no modal */
  variant?: 'card' | 'modal';
  /** Esconde o botão recolhível quando controlado externamente */
  hideHeader?: boolean;
}

/** Retorna a inicial maiúscula do autor para o avatar circular */
function getAuthorInitial(author: string): string {
  const clean = author.trim();
  return clean ? clean.charAt(0).toUpperCase() : 'V';
}

/**
 * Seção profissional de comentários de ações da atividade.
 * Segue o layout limpo de linha do tempo com cabeçalho recolhível,
 * botões diretos de editar e excluir em cada comentário e campo expansível para comentar.
 */
export function TaskCommentsSection({
  comments,
  taskId,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  defaultExpanded = true,
  variant = 'card',
  hideHeader = false,
}: TaskCommentsSectionProps) {
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [draft, setDraft] = useState<string>('');
  const [isComposerActive, setIsComposerActive] = useState<boolean>(false);

  // Estado de edição inline de um comentário específico
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<string>('');

  const isCompact = variant === 'card';
  const showBody = hideHeader || isExpanded;

  const submitNewComment = () => {
    const clean = draft.trim();
    if (!clean) return;
    onAddComment(clean);
    setDraft('');
    setIsComposerActive(false);
  };

  const handleComposerSubmit = (event: FormEvent) => {
    event.preventDefault();
    submitNewComment();
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitNewComment();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setIsComposerActive(false);
      setDraft('');
    }
  };

  const startEditing = (comment: TaskComment) => {
    setEditingId(comment.id);
    setEditDraft(comment.content);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditDraft('');
  };

  const saveEditing = (commentId: string) => {
    const clean = editDraft.trim();
    if (!clean) return;
    onUpdateComment(commentId, clean);
    setEditingId(null);
    setEditDraft('');
  };

  const handleEditKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
    commentId: string
  ) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      saveEditing(commentId);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
    }
  };

  return (
    <div
      className={
        isCompact
          ? 'pt-2.5 mt-2.5 border-t border-[var(--border-hairline)]'
          : 'pt-5 border-t border-[var(--border-hairline)]'
      }
    >
      {/* Cabeçalho recolhível no formato "v Comentários 2" */}
      {!hideHeader && (
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className={`w-full flex items-center gap-2 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded ${
            showBody ? 'pb-2.5 border-b border-[var(--border-hairline)]' : ''
          }`}
        >
          {isExpanded ? (
            <ChevronDown
              className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0"
              aria-hidden="true"
            />
          ) : (
            <ChevronRight
              className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0"
              aria-hidden="true"
            />
          )}
          <span
            className={`font-display font-semibold text-[var(--text-primary)] ${
              isCompact ? 'text-xs' : 'text-sm'
            }`}
          >
            Comentários
          </span>
          <span className="font-mono-tabular text-xs text-[var(--text-muted)]">
            {comments.length}
          </span>
        </button>
      )}

      {showBody && (
        <div className={isCompact ? 'pt-3 space-y-3.5' : 'pt-4 space-y-4'}>
          {/* Lista de comentários em linha do tempo */}
          {comments.length > 0 ? (
            <ul
              className={
                isCompact
                  ? 'space-y-3 max-h-56 overflow-y-auto pr-0.5'
                  : 'space-y-4 max-h-64 overflow-y-auto pr-1'
              }
            >
              {comments.map((comment) => {
                const isEditing = editingId === comment.id;

                return (
                  <li
                    key={comment.id}
                    className="group/comment flex items-start gap-2.5 rounded-lg transition-colors"
                  >
                    {/* Avatar circular com inicial */}
                    <div
                      aria-hidden="true"
                      className={`${
                        isCompact ? 'w-6 h-6 text-[11px]' : 'w-7 h-7 text-xs'
                      } rounded-full bg-[var(--accent-primary)] text-white font-display font-semibold flex items-center justify-center shrink-0 mt-0.5`}
                    >
                      {getAuthorInitial(comment.author)}
                    </div>

                    <div className="min-w-0 flex-1">
                      {/* Linha de metadados: Autor + Data/Hora à esquerda, botões Editar e Excluir à direita */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
                          <span
                            className={`${
                              isCompact ? 'text-xs' : 'text-[13px]'
                            } font-semibold text-[var(--text-primary)] truncate`}
                          >
                            {comment.author}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] whitespace-nowrap shrink-0">
                            {formatCommentTimestamp(comment.createdAt)}
                          </span>
                          {comment.updatedAt && (
                            <span className="text-[11px] text-[var(--text-muted)] italic whitespace-nowrap shrink-0">
                              (editado)
                            </span>
                          )}
                        </div>

                        {/* Botões de ação profissionais (Editar e Excluir) */}
                        {!isEditing && (
                          <div className="flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover/comment:opacity-100 sm:group-focus-within/comment:opacity-100 transition-opacity shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditing(comment)}
                              aria-label="Editar comentário"
                              title="Editar comentário"
                              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteComment(comment.id)}
                              aria-label="Excluir comentário"
                              title="Excluir comentário"
                              className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Modo de edição inline vs leitura */}
                      {isEditing ? (
                        <div className="mt-1.5 rounded-lg border border-[var(--accent-primary)] bg-[var(--bg-canvas)] overflow-hidden">
                          <label
                            htmlFor={`edit-comment-${comment.id}`}
                            className="sr-only"
                          >
                            Editar texto do comentário
                          </label>
                          <textarea
                            id={`edit-comment-${comment.id}`}
                            rows={2}
                            autoFocus
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onKeyDown={(e) => handleEditKeyDown(e, comment.id)}
                            className={`w-full px-3 py-2 bg-transparent text-[var(--text-primary)] focus:outline-none resize-none leading-relaxed ${
                              isCompact ? 'text-xs' : 'text-sm'
                            }`}
                          />
                          <div className="flex items-center justify-end gap-1.5 px-2.5 py-1.5 bg-[var(--bg-surface)] border-t border-[var(--border-hairline)]">
                            <button
                              type="button"
                              onClick={cancelEditing}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              <X className="w-3 h-3" aria-hidden="true" />
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => saveEditing(comment.id)}
                              disabled={!editDraft.trim()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              <Check className="w-3 h-3" aria-hidden="true" />
                              Salvar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p
                          className={`${
                            isCompact ? 'text-xs' : 'text-[13.5px]'
                          } text-[var(--text-primary)]/90 leading-relaxed mt-1 whitespace-pre-wrap break-words`}
                        >
                          {comment.content}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Nenhum comentário registrado. Use o campo abaixo para acompanhar as ações desta atividade.
            </p>
          )}

          {/* Campo de comentário modelado na referência (recolhido limpo -> expandido profissional ao focar) */}
          <form onSubmit={handleComposerSubmit} className="flex items-start gap-2.5">
            <div
              aria-hidden="true"
              className={`${
                isCompact ? 'w-6 h-6 text-[11px] mt-1.5' : 'w-7 h-7 text-xs mt-1.5'
              } rounded-full bg-[var(--accent-primary)] text-white font-display font-semibold flex items-center justify-center shrink-0`}
            >
              V
            </div>

            {isComposerActive || draft.length > 0 ? (
              <div className="flex-1 min-w-0 rounded-xl border border-[var(--border-strong)] focus-within:border-[var(--accent-primary)] bg-[var(--bg-canvas)] focus-within:bg-[var(--bg-surface)] transition-colors overflow-hidden">
                <label htmlFor={`comment-input-${variant}-${taskId}`} className="sr-only">
                  Escrever comentário sobre a atividade
                </label>
                <textarea
                  id={`comment-input-${variant}-${taskId}`}
                  rows={2}
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Descreva a ação realizada ou próxima atualização..."
                  className={`w-full px-3.5 pt-2.5 pb-1.5 bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none leading-relaxed ${
                    isCompact ? 'text-xs' : 'text-sm'
                  }`}
                />
                <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50">
                  <span className="hidden sm:inline text-[11px] text-[var(--text-muted)]">
                    Enter para enviar
                  </span>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setIsComposerActive(false);
                        setDraft('');
                      }}
                      className="px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]/60 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={!draft.trim()}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-white bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] disabled:opacity-40 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <SendHorizontal className="w-3 h-3 shrink-0" aria-hidden="true" />
                      Comentar
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsComposerActive(true)}
                className={`flex-1 min-w-0 flex items-center justify-between gap-2 ${
                  isCompact ? 'h-9 px-3.5 text-xs' : 'h-10 px-4 text-sm'
                } rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--text-muted)] hover:text-[var(--text-secondary)] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
              >
                <span className="truncate">Comentar</span>
                <SendHorizontal
                  className="w-3.5 h-3.5 opacity-60 shrink-0"
                  aria-hidden="true"
                />
              </button>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
