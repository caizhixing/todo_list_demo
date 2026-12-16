"use client";

import { useRef, useState, type FormEvent } from "react";
import { PlusIcon } from "./icons";
import { getTodoErrorMessage } from "./todoApi";
import { TODO_TITLE_MAX_LENGTH, validateTodoTitle } from "./validation";

/*
 * TodoComposer（待办输入区）负责「把一条新待办加进来」。
 *
 * "use client"：这个文件用到了 useState 和浏览器事件（表单提交），
 * 所以 Next.js 需要在浏览器里运行它。被它导入的组件和工具也会一起进入客户端包。
 *
 * 它只负责输入和显示表单自己的提示；真正调用后端的工作通过 props 里的
 * onCreate 交给父组件 TodoApp 去做。这样的组件边界让每部分职责都很清楚。
 */

type TodoComposerProps = {
  /** 由父组件提供：把校验过的标题提交给后端。失败时抛出错误（Promise reject）。 */
  onCreate: (title: string) => Promise<void>;
};

export function TodoComposer({ onCreate }: TodoComposerProps) {
  const [title, setTitle] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // 表单默认提交会让整个页面刷新并丢失输入。先阻止这个默认行为是我们自己用后台请求处理的前提。
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    // 按钮虽然会校验，但用户也可以直接按 Enter 提交，所以提交时再校验一次，保证任何入口都经过检查。
    const validation = validateTodoTitle(title);

    if (!validation.ok) {
      setErrorMessage(validation.error);
      inputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      // 注意传的是 validation.title：去掉首尾空格后的「干净」标题。
      await onCreate(validation.title);
      setTitle("");
    } catch (error) {
      // 网络失败、服务器报错都会走到这里（createTodoRequest 会抛出 TodoApiError）。
      // 输入框里的文字会保留，用户不用重新打字，改一改或直接重试即可。
      setErrorMessage(getTodoErrorMessage(error));
    } finally {
      setIsSubmitting(false);
      // 添加成功后把光标放回输入框，方便连续录入下一条。
      inputRef.current?.focus();
    }
  }

  const isDisabled = isSubmitting || title.trim().length === 0;

  return (
    <div className="composer">
      {/*
        noValidate 关闭浏览器自带的英文提示气泡，改用我们自己的中文校验提示和样式。
        表单里的 <input> 负责输入，提交按钮用 type="submit"，这样按 Enter 和点击按钮都会走同一个 handleSubmit。
      */}
      <form className="composer-form" onSubmit={handleSubmit} noValidate aria-busy={isSubmitting}>
        <label htmlFor="new-todo-title" className="sr-only">
          新待办的内容
        </label>
        <span className="composer-plus" aria-hidden="true">
          <PlusIcon />
        </span>
        {/*
          readOnly 而不是 disabled：提交期间输入框仍能保持焦点；
          disabled 的元素会失去焦点，用户连续输入时会被打断。
        */}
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
        <button type="submit" className="button button-primary composer-submit" disabled={isDisabled}>
          {isSubmitting ? "添加中…" : "添加待办"}
        </button>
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
