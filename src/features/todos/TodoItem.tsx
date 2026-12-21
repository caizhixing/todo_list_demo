"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CalendarIcon, CheckIcon, CloseIcon, PencilIcon, TrashIcon } from "./icons";
import { isTodoOverdue } from "./selectors";
import { getTodoErrorMessage } from "./todoApi";
import type { Category, Todo, TodoPatch, TodoPriority } from "./types";
import { TODO_TITLE_MAX_LENGTH, validateDueDate, validateTodoTitle } from "./validation";

/*
 * TodoItem（单条待办）有三种显示状态，同一时间只显示其中一种：
 *   1. 正常行：复选框 + 标题 + 分类/优先级/截止日期标签 + 「编辑 / 删除」按钮；
 *   2. 编辑状态：同时可修改标题、分类、优先级、截止日期（Enter 保存、Esc 取消）；
 *   3. 确认删除：先问「确定吗？」，而不是点一下垃圾桶就立刻删掉。
 */

type TodoItemProps = {
  todo: Todo;
  categories: readonly Category[];
  todayIso: string;
  isPending: boolean;
  onToggle: (id: number, completed: boolean) => Promise<void>;
  onUpdate: (id: number, patch: TodoPatch) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
};

const PRIORITY_LABELS: Record<TodoPriority, string> = {
  high: "高优先",
  medium: "中优先",
  low: "低优先",
};

const PRIORITY_OPTIONS: readonly { value: TodoPriority; label: string }[] = [
  { value: "low", label: "低" },
  { value: "medium", label: "中" },
  { value: "high", label: "高" },
];

export function TodoItem({
  todo,
  categories,
  todayIso,
  isPending,
  onToggle,
  onUpdate,
  onDelete,
}: TodoItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(todo.title);
  const [draftPriority, setDraftPriority] = useState<TodoPriority>(todo.priority);
  const [draftDueDate, setDraftDueDate] = useState(todo.dueDate ?? "");
  const [draftCategoryId, setDraftCategoryId] = useState(
    todo.categoryId === null ? "" : String(todo.categoryId),
  );
  const [editError, setEditError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const editInputRef = useRef<HTMLInputElement>(null);

  const editErrorId = `edit-error-${todo.id}`;
  const editHintId = `edit-hint-${todo.id}`;
  const overdue = isTodoOverdue(todo, todayIso);

  async function handleToggle() {
    if (isPending) {
      return;
    }

    setActionError(null);

    try {
      await onToggle(todo.id, !todo.completed);
    } catch (error) {
      setActionError(getTodoErrorMessage(error));
    }
  }

  function startEditing() {
    setDraftTitle(todo.title);
    setDraftPriority(todo.priority);
    setDraftDueDate(todo.dueDate ?? "");
    setDraftCategoryId(todo.categoryId === null ? "" : String(todo.categoryId));
    setEditError(null);
    setActionError(null);
    setIsConfirmingDelete(false);
    setIsEditing(true);
  }

  function cancelEditing() {
    setDraftTitle(todo.title);
    setDraftPriority(todo.priority);
    setDraftDueDate(todo.dueDate ?? "");
    setDraftCategoryId(todo.categoryId === null ? "" : String(todo.categoryId));
    setEditError(null);
    setIsEditing(false);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isPending) {
      return;
    }

    const titleValidation = validateTodoTitle(draftTitle);

    if (!titleValidation.ok) {
      setEditError(titleValidation.error);
      editInputRef.current?.focus();
      return;
    }

    const dueDateValidation = validateDueDate(draftDueDate);

    if (!dueDateValidation.ok) {
      setEditError(dueDateValidation.error);
      return;
    }

    const parsedCategoryId = draftCategoryId.length > 0 ? Number(draftCategoryId) : null;

    // 只把真正改动的字段放进 PATCH，避免无效请求和多余覆盖。
    const patch: TodoPatch = {};

    if (titleValidation.title !== todo.title) {
      patch.title = titleValidation.title;
    }

    if (draftPriority !== todo.priority) {
      patch.priority = draftPriority;
    }

    if (dueDateValidation.dueDate !== todo.dueDate) {
      patch.dueDate = dueDateValidation.dueDate;
    }

    if (parsedCategoryId !== todo.categoryId) {
      patch.categoryId = parsedCategoryId;
    }

    if (Object.keys(patch).length === 0) {
      cancelEditing();
      return;
    }

    setEditError(null);

    try {
      await onUpdate(todo.id, patch);
      setIsEditing(false);
    } catch (error) {
      setEditError(getTodoErrorMessage(error));
    }
  }

  function handleEditKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && !isPending) {
      event.preventDefault();
      cancelEditing();
    }
  }

  async function handleConfirmDelete() {
    if (isPending) {
      return;
    }

    setActionError(null);

    try {
      await onDelete(todo.id);
    } catch (error) {
      setActionError(getTodoErrorMessage(error));
      setIsConfirmingDelete(false);
    }
  }

  const itemClassName = `todo-item${todo.completed ? " is-completed" : ""}${isPending ? " is-pending" : ""}`;

  const checkBoxClassName = `todo-check-box${
    isPending ? " is-loading" : todo.completed ? " is-checked" : ""
  }`;

  return (
    <li className={itemClassName} aria-busy={isPending || undefined}>
      {isEditing ? (
        <form className="todo-edit" onSubmit={handleSave} noValidate>
          <div className="todo-edit-row">
            <label htmlFor={`edit-input-${todo.id}`} className="sr-only">
              修改待办内容
            </label>
            <input
              ref={editInputRef}
              id={`edit-input-${todo.id}`}
              className="todo-edit-input"
              type="text"
              value={draftTitle}
              onChange={(event) => {
                setDraftTitle(event.target.value);
                if (editError !== null) {
                  setEditError(null);
                }
              }}
              onKeyDown={handleEditKeyDown}
              maxLength={TODO_TITLE_MAX_LENGTH}
              autoComplete="off"
              autoFocus
              readOnly={isPending}
              aria-invalid={editError === null ? undefined : true}
              aria-describedby={editError === null ? editHintId : editErrorId}
            />
            <div className="todo-edit-actions">
              <button
                type="submit"
                className="button button-primary button-small"
                disabled={isPending}
              >
                {isPending ? "保存中…" : "保存"}
              </button>
              <button
                type="button"
                className="button button-ghost button-small"
                onClick={cancelEditing}
                disabled={isPending}
              >
                取消
              </button>
            </div>
          </div>

          <div className="todo-edit-options">
            <div className="composer-option-group">
              <label htmlFor={`edit-category-${todo.id}`} className="option-label">
                分类
              </label>
              <select
                id={`edit-category-${todo.id}`}
                className="category-select"
                value={draftCategoryId}
                disabled={isPending}
                onChange={(event) => setDraftCategoryId(event.target.value)}
              >
                <option value="">未分类</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="composer-option-group" role="group" aria-label="修改优先级">
              <span className="option-label">优先级</span>
              <div className="priority-picker">
                {PRIORITY_OPTIONS.map((option) => {
                  const isActive = draftPriority === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`priority-option is-${option.value}${isActive ? " is-active" : ""}`}
                      aria-pressed={isActive}
                      disabled={isPending}
                      onClick={() => setDraftPriority(option.value)}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="composer-option-group">
              <label htmlFor={`edit-due-date-${todo.id}`} className="option-label">
                截止日期
              </label>
              <span className="date-input-wrap">
                <CalendarIcon width={14} height={14} className="date-input-icon" />
                <input
                  id={`edit-due-date-${todo.id}`}
                  type="date"
                  className="date-input"
                  value={draftDueDate}
                  disabled={isPending}
                  onChange={(event) => {
                    setDraftDueDate(event.target.value);
                    if (editError !== null) {
                      setEditError(null);
                    }
                  }}
                />
                {draftDueDate.length > 0 ? (
                  <button
                    type="button"
                    className="date-clear"
                    disabled={isPending}
                    onClick={() => setDraftDueDate("")}
                    aria-label="清除截止日期"
                    title="清除截止日期"
                  >
                    <CloseIcon width={13} height={13} />
                  </button>
                ) : null}
              </span>
            </div>
          </div>

          {editError === null ? (
            <p id={editHintId} className="todo-edit-hint">
              Enter 保存 · Esc 取消 · 最多 {TODO_TITLE_MAX_LENGTH} 个字
            </p>
          ) : (
            <p id={editErrorId} className="todo-error todo-edit-error" role="alert">
              {editError}
            </p>
          )}
        </form>
      ) : isConfirmingDelete ? (
        <div className="todo-confirm" role="group" aria-label={`确认删除「${todo.title}」`}>
          <p className="todo-confirm-text">
            确定删除这条待办？
            <span className="todo-confirm-title">「{todo.title}」</span>
            <span className="todo-confirm-note">删除后无法恢复。</span>
          </p>
          <div className="todo-confirm-actions">
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={() => setIsConfirmingDelete(false)}
              disabled={isPending}
              autoFocus
            >
              保留
            </button>
            <button
              type="button"
              className="button button-danger button-small"
              onClick={() => void handleConfirmDelete()}
              disabled={isPending}
            >
              {isPending ? "删除中…" : "确认删除"}
            </button>
          </div>
        </div>
      ) : (
        <div className="todo-row">
          <label className="todo-check">
            <input
              type="checkbox"
              checked={todo.completed}
              onChange={() => void handleToggle()}
              disabled={isPending}
              aria-label={
                todo.completed
                  ? `把「${todo.title}」标记为未完成`
                  : `把「${todo.title}」标记为已完成`
              }
            />
            <span className={checkBoxClassName} aria-hidden="true">
              {isPending ? (
                <span className="spinner" />
              ) : todo.completed ? (
                <CheckIcon width={16} height={16} />
              ) : null}
            </span>
          </label>

          <div className="todo-content">
            <span className="todo-title">{todo.title}</span>
            <div className="todo-meta-badges">
              {todo.category !== null ? (
                <span className="category-badge">
                  <span
                    className={`category-dot is-${todo.category.color}`}
                    aria-hidden="true"
                  />
                  {todo.category.name}
                </span>
              ) : null}
              <span className={`priority-badge is-${todo.priority}`}>
                {PRIORITY_LABELS[todo.priority]}
              </span>
              {todo.dueDate !== null ? (
                <span className={`due-badge${overdue ? " is-overdue" : ""}`}>
                  <CalendarIcon width={12} height={12} />
                  {overdue ? `已逾期 · ${todo.dueDate}` : `截止 ${todo.dueDate}`}
                </span>
              ) : null}
            </div>
          </div>

          <div className="todo-actions">
            <button
              type="button"
              className="icon-button"
              onClick={startEditing}
              disabled={isPending}
              aria-label={`编辑「${todo.title}」`}
              title="编辑"
            >
              <PencilIcon />
            </button>
            <button
              type="button"
              className="icon-button icon-button-danger"
              onClick={() => {
                setActionError(null);
                setIsConfirmingDelete(true);
              }}
              disabled={isPending}
              aria-label={`删除「${todo.title}」`}
              title="删除"
            >
              <TrashIcon />
            </button>
          </div>
        </div>
      )}

      {actionError === null ? null : (
        <p className="todo-error todo-error-row" role="alert">
          {actionError}
        </p>
      )}
    </li>
  );
}
