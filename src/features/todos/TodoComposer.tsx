"use client";

import { useRef, useState, type FormEvent } from "react";
import { CalendarIcon, CloseIcon, PlusIcon } from "./icons";
import { getTodoErrorMessage } from "./todoApi";
import type { Category, TodoCreateInput, TodoPriority } from "./types";
import {
  DEFAULT_TODO_PRIORITY,
  TODO_TITLE_MAX_LENGTH,
  validateDueDate,
  validateTodoTitle,
} from "./validation";

/*
 * TodoComposer（待办输入区）负责「把一条新待办加进来」，
 * 支持填写标题，并可选设置分类、优先级（低/中/高）和截止日期（YYYY-MM-DD）。
 */

type TodoComposerProps = {
  categories: readonly Category[];
  onCreate: (input: TodoCreateInput) => Promise<void>;
};

const PRIORITY_OPTIONS: readonly { value: TodoPriority; label: string }[] = [
  { value: "low", label: "低" },
  { value: "medium", label: "中" },
  { value: "high", label: "高" },
];

export function TodoComposer({ categories, onCreate }: TodoComposerProps) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TodoPriority>(DEFAULT_TODO_PRIORITY);
  const [dueDate, setDueDate] = useState("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const titleValidation = validateTodoTitle(title);

    if (!titleValidation.ok) {
      setErrorMessage(titleValidation.error);
      inputRef.current?.focus();
      return;
    }

    const dueDateValidation = validateDueDate(dueDate);

    if (!dueDateValidation.ok) {
      setErrorMessage(dueDateValidation.error);
      return;
    }

    const parsedCategoryId = categoryId.length > 0 ? Number(categoryId) : null;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await onCreate({
        title: titleValidation.title,
        priority,
        dueDate: dueDateValidation.dueDate,
        categoryId: parsedCategoryId,
      });
      setTitle("");
      setPriority(DEFAULT_TODO_PRIORITY);
      setDueDate("");
      setCategoryId("");
    } catch (error) {
      setErrorMessage(getTodoErrorMessage(error));
    } finally {
      setIsSubmitting(false);
      inputRef.current?.focus();
    }
  }

  const isDisabled = isSubmitting || title.trim().length === 0;

  return (
    <div className="composer">
      <form onSubmit={handleSubmit} noValidate aria-busy={isSubmitting}>
        <div className="composer-form">
          <label htmlFor="new-todo-title" className="sr-only">
            新待办的内容
          </label>
          <span className="composer-plus" aria-hidden="true">
            <PlusIcon />
          </span>
          <input
            ref={inputRef}
            id="new-todo-title"
            name="title"
            type="text"
            className="composer-input"
            placeholder="下一件想完成的事是……"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (errorMessage !== null) {
                setErrorMessage(null);
              }
            }}
            maxLength={TODO_TITLE_MAX_LENGTH}
            autoComplete="off"
            readOnly={isSubmitting}
            aria-invalid={errorMessage === null ? undefined : true}
            aria-describedby={errorMessage === null ? "new-todo-hint" : "new-todo-error"}
          />
          <button
            type="submit"
            className="button button-primary composer-submit"
            disabled={isDisabled}
          >
            {isSubmitting ? "添加中…" : "添加待办"}
          </button>
        </div>

        <div className="composer-options">
          <div className="composer-option-group">
            <label htmlFor="new-todo-category" className="option-label">
              分类
            </label>
            <select
              id="new-todo-category"
              name="categoryId"
              className="category-select"
              value={categoryId}
              disabled={isSubmitting}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">未分类</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="composer-option-group" role="group" aria-label="选择新待办的优先级">
            <span className="option-label">优先级</span>
            <div className="priority-picker">
              {PRIORITY_OPTIONS.map((option) => {
                const isActive = priority === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`priority-option is-${option.value}${isActive ? " is-active" : ""}`}
                    aria-pressed={isActive}
                    disabled={isSubmitting}
                    onClick={() => setPriority(option.value)}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="composer-option-group">
            <label htmlFor="new-todo-due-date" className="option-label">
              截止日期
            </label>
            <span className="date-input-wrap">
              <CalendarIcon width={14} height={14} className="date-input-icon" />
              <input
                id="new-todo-due-date"
                name="dueDate"
                type="date"
                className="date-input"
                value={dueDate}
                disabled={isSubmitting}
                onChange={(event) => {
                  setDueDate(event.target.value);
                  if (errorMessage !== null) {
                    setErrorMessage(null);
                  }
                }}
              />
              {dueDate.length > 0 ? (
                <button
                  type="button"
                  className="date-clear"
                  disabled={isSubmitting}
                  onClick={() => setDueDate("")}
                  aria-label="清除截止日期"
                  title="清除截止日期"
                >
                  <CloseIcon width={13} height={13} />
                </button>
              ) : null}
            </span>
          </div>
        </div>
      </form>

      <div className="composer-meta">
        {errorMessage === null ? (
          <p id="new-todo-hint" className="composer-hint">
            按 Enter 添加 · 最多 {TODO_TITLE_MAX_LENGTH} 个字
          </p>
        ) : (
          <p id="new-todo-error" className="composer-error" role="alert">
            {errorMessage}
          </p>
        )}
        <span className="composer-count" aria-hidden="true">
          {title.length}/{TODO_TITLE_MAX_LENGTH}
        </span>
      </div>
    </div>
  );
}
