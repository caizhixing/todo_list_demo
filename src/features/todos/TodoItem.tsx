"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { CheckIcon, PencilIcon, TrashIcon } from "./icons";
import { getTodoErrorMessage } from "./todoApi";
import type { Todo } from "./types";
import { TODO_TITLE_MAX_LENGTH, validateTodoTitle } from "./validation";

/*
 * TodoItem（单条待办）有三种显示状态，同一时间只显示其中一种：
 *   1. 正常行：复选框 + 标题 + 「编辑 / 删除」按钮；
 *   2. 编辑状态：把标题变成输入框，按 Enter 保存、按 Esc 取消；
 *   3. 确认删除：先问「确定吗？」，而不是点一下垃圾桶就立刻删掉。
 *
 * 复选框和按钮的等待状态由父组件传入的 isPending 控制，避免同一条待办被重复提交。
 * onToggle / onRename / onDelete 都是在成功后更新父组件的列表，失败时抛错，由这里负责显示错误。
 */

type TodoItemProps = {
  todo: Todo;
  isPending: boolean;
  onToggle: (id: number, completed: boolean) => Promise<void>;
  onRename: (id: number, title: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
};

export function TodoItem({ todo, isPending, onToggle, onRename, onDelete }: TodoItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(todo.title);
  const [editError, setEditError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const editInputRef = useRef<HTMLInputElement>(null);

  const editErrorId = `edit-error-${todo.id}`;
  const editHintId = `edit-hint-${todo.id}`;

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
    setEditError(null);
    setActionError(null);
    setIsConfirmingDelete(false);
    setIsEditing(true);
  }

  function cancelEditing() {
    setDraftTitle(todo.title);
    setEditError(null);
    setIsEditing(false);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isPending) {
      return;
    }

    const validation = validateTodoTitle(draftTitle);

    if (!validation.ok) {
      setEditError(validation.error);
      editInputRef.current?.focus();
      return;
    }

    // 没有真正改动时直接退出编辑，不浪费一次网络请求。
    if (validation.title === todo.title) {
      cancelEditing();
      return;
    }

    setEditError(null);

    try {
      await onRename(todo.id, validation.title);
      setIsEditing(false);
    } catch (error) {
      // 保存失败时保持编辑状态，用户改过的文字还在，可以直接重试。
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
      // 删除成功时父组件会把这一条从列表中移除，本组件随即卸载。
      await onDelete(todo.id);
    } catch (error) {
      // 删除失败就回到普通行，并在行下面说明失败原因。
      setActionError(getTodoErrorMessage(error));
      setIsConfirmingDelete(false);
    }
  }

  const itemClassName = `todo-item${todo.completed ? " is-completed" : ""}${isPending ? " is-pending" : ""}`;

  // 提交过程中不显示勾或空的框，而是在框里显示转圈，告诉用户「正在保存」。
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
            {/*
              autoFocus：这个输入框是用户点击「编辑」后才出现在页面上的，
              自动获得焦点可以让用户直接打字，不用再点一次。
            */}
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
              <button type="submit" className="button button-primary button-small" disabled={isPending}>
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
        /*
          role="group" + aria-label 让读屏软件把这组内容念成「确认删除『…』」的一个小组。
          「保留」按钮带有 autoFocus：原来的垃圾桶按钮已经被替换掉了，把焦点放到更安全的
          「保留」上，键盘用户就不需要重新寻找位置，也不会误按到 Enter 直接删除。
        */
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
          {/*
            外观是自定义的圆角方框，底层仍然是浏览器原生的 <input type="checkbox">。
            这样空格键勾选、读屏软件朗读「复选框 / 已选中」等能力都是浏览器自带的；
            真正的复选框被透明地盖在最上面负责接收点击和键盘事件，下面的方框只负责好看。
          */}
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
              {isPending ? <span className="spinner" /> : todo.completed ? <CheckIcon width={16} height={16} /> : null}
            </span>
          </label>

          <span className="todo-title">{todo.title}</span>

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
