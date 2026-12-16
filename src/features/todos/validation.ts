import type { TodoPatch } from "./types";

/*
 * 这个文件负责「校验用户输入」。
 *
 * 为什么校验要单独放一个文件？
 *   1. 页面里的表单和 API 路由都需要同样的规则（不能为空、最多 100 个字）；
 *   2. API 是真正的大门：即使有人绕过页面直接发请求，也要被挡住；
 *   3. 纯函数（同样输入永远得到同样输出）很容易测试和复用。
 */

/** 一条待办最多允许的字符数。数据库迁移文件里的 CHECK 约束也使用了同一个数字。 */
export const TODO_TITLE_MAX_LENGTH = 100;

/** 校验成功时返回「清理过」的标题；失败时返回可以直接展示给用户的中文错误。 */
export type TitleValidationResult =
  | { ok: true; title: string }
  | { ok: false; error: string };

/**
 * 校验并清理待办标题。
 *
 * @param input 可能是任何东西：表单值、JSON 里的字段，甚至 undefined。
 *              参数类型写 unknown 是在提醒调用者「先检查，再使用」。
 */
export function validateTodoTitle(input: unknown): TitleValidationResult {
  if (typeof input !== "string") {
    return { ok: false, error: "待办内容必须是一段文字。" };
  }

  // trim() 会去掉开头和结尾的空格、换行、制表符。只输入空格不算有效内容。
  const title = input.trim();

  if (title.length === 0) {
    return { ok: false, error: "请先写下要做什么。" };
  }

  if (title.length > TODO_TITLE_MAX_LENGTH) {
    return { ok: false, error: `待办内容最多 ${TODO_TITLE_MAX_LENGTH} 个字。` };
  }

  return { ok: true, title };
}

/**
 * 判断一个 JSON 值是不是「普通对象」。
 * 请求体可能是 null、数组、字符串……直接读字段可能会报错，所以先缩小类型。
 * 返回值 `value is Record<string, unknown>` 是 TypeScript 的「类型守卫」：
 * 函数返回 true 的分支里，编辑器就知道可以按字符串下标读字段了。
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 把 URL 里的编号字符串转成正整数。
 * 例："12" → 12；"abc"、"0"、"-3"、"12.5" → null。
 *
 * 为什么不直接 Number(id)？因为 Number("") 是 0，Number("1e3") 是 1000，
 * 而且超大的数字可能失去精度。用正则先限制成「普通正整数」更稳妥。
 */
export function parseTodoId(rawId: string): number | null {
  if (!/^[1-9]\d*$/.test(rawId)) {
    return null;
  }

  const id = Number(rawId);

  if (!Number.isSafeInteger(id)) {
    return null;
  }

  return id;
}

/** PATCH 请求体的校验结果：通过时带有干净的 patch，不通过时带有错误文案。 */
export type PatchValidationResult =
  | { ok: true; patch: TodoPatch }
  | { ok: false; error: string };

/**
 * 校验 PATCH /api/todos/:id 的请求体。
 * 只接受 title（字符串）和 completed（布尔值）两个字段，并且至少要有其中一个。
 * 其余未知字段会被忽略，避免把用户输入直接拼进 SQL。
 */
export function validateTodoPatch(input: unknown): PatchValidationResult {
  if (!isRecord(input)) {
    return { ok: false, error: "请求体必须是一个 JSON 对象，例如 { \"completed\": true }。" };
  }

  const patch: TodoPatch = {};
  let hasSupportedField = false;

  if ("title" in input) {
    const titleResult = validateTodoTitle(input.title);

    if (!titleResult.ok) {
      return titleResult;
    }

    patch.title = titleResult.title;
    hasSupportedField = true;
  }

  if ("completed" in input) {
    if (typeof input.completed !== "boolean") {
      return { ok: false, error: "completed 字段必须是 true 或 false。" };
    }

    patch.completed = input.completed;
    hasSupportedField = true;
  }

  if (!hasSupportedField) {
    return { ok: false, error: "请至少提供 title 或 completed 中的一项。" };
  }

  return { ok: true, patch };
}
