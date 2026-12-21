import type {
  CategoryColor,
  TodoCategoryFilter,
  TodoFilter,
  TodoPatch,
  TodoPriority,
  TodoPriorityFilter,
} from "./types";

/*
 * 这个文件负责「校验用户输入」和「安全解析 URL 查询参数」。
 *
 * 为什么校验要单独放一个文件？
 *   1. 页面里的表单和 API 路由都需要同样的规则；
 *   2. API 是真正的大门：即使有人绕过页面直接发请求，也要被挡住；
 *   3. 纯函数（同样输入永远得到同样输出）很容易用 node:test 写单元测试。
 */

/** 一条待办最多允许的字符数。数据库迁移文件里的 CHECK 约束也使用了同一个数字。 */
export const TODO_TITLE_MAX_LENGTH = 100;

/** 分类名称最多允许的字符数（与 categories_name_length 约束一致）。 */
export const CATEGORY_NAME_MAX_LENGTH = 24;

/** 合法优先级白名单。`as const` 保留字面量，供运行时检查复用。 */
export const TODO_PRIORITIES = ["low", "medium", "high"] as const;

/** 新增待办未传优先级时的默认值。 */
export const DEFAULT_TODO_PRIORITY: TodoPriority = "medium";

/** 合法分类颜色白名单。 */
export const CATEGORY_COLORS = ["terracotta", "sage", "slate", "amber", "sand"] as const;

/** 新增分类未传颜色时的默认值。 */
export const DEFAULT_CATEGORY_COLOR: CategoryColor = "terracotta";

/** 搜索关键词允许的最大长度，避免把异常超长查询带进 URL 或 SQL。 */
export const TODO_SEARCH_MAX_LENGTH = 100;

export type TitleValidationResult =
  | { ok: true; title: string }
  | { ok: false; error: string };

/** 校验并清理待办标题。 */
export function validateTodoTitle(input: unknown): TitleValidationResult {
  if (typeof input !== "string") {
    return { ok: false, error: "待办内容必须是一段文字。" };
  }

  const title = input.trim();

  if (title.length === 0) {
    return { ok: false, error: "请先写下要做什么。" };
  }

  if (title.length > TODO_TITLE_MAX_LENGTH) {
    return { ok: false, error: `待办内容最多 ${TODO_TITLE_MAX_LENGTH} 个字。` };
  }

  return { ok: true, title };
}

export type PriorityValidationResult =
  | { ok: true; priority: TodoPriority }
  | { ok: false; error: string };

/** 校验优先级：必须是 "low" | "medium" | "high" 之一。 */
export function validateTodoPriority(input: unknown): PriorityValidationResult {
  if (input === "low" || input === "medium" || input === "high") {
    return { ok: true, priority: input };
  }

  return { ok: false, error: "优先级只能是 low、medium 或 high。" };
}

export type DueDateValidationResult =
  | { ok: true; dueDate: string | null }
  | { ok: false; error: string };

/**
 * 校验截止日期：支持 null / 空串（清除日期）或真实合法的 YYYY-MM-DD 日历日期。
 */
export function validateDueDate(input: unknown): DueDateValidationResult {
  if (input === null) {
    return { ok: true, dueDate: null };
  }

  if (typeof input !== "string") {
    return { ok: false, error: "截止日期必须是 YYYY-MM-DD 格式的日期或 null。" };
  }

  const trimmed = input.trim();

  if (trimmed.length === 0) {
    return { ok: true, dueDate: null };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

  if (!match) {
    return { ok: false, error: "截止日期格式不正确，应为 YYYY-MM-DD（例如 2026-12-25）。" };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { ok: false, error: "截止日期不是有效的日历日期。" };
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return { ok: false, error: "截止日期不是有效的日历日期。" };
  }

  return { ok: true, dueDate: trimmed };
}

export type CategoryIdValidationResult =
  | { ok: true; categoryId: number | null }
  | { ok: false; error: string };

/**
 * 校验待办关联的分类编号（categoryId）：
 * 允许 null（未分类）或正安全整数（例如 1、2）。
 */
export function validateCategoryId(input: unknown): CategoryIdValidationResult {
  if (input === null) {
    return { ok: true, categoryId: null };
  }

  if (typeof input === "number" && Number.isSafeInteger(input) && input > 0) {
    return { ok: true, categoryId: input };
  }

  return { ok: false, error: "分类编号必须是正整数或 null。" };
}

export type CategoryNameValidationResult =
  | { ok: true; name: string }
  | { ok: false; error: string };

/** 校验并清理分类名称：去掉首尾空白后 1～24 个字符。 */
export function validateCategoryName(input: unknown): CategoryNameValidationResult {
  if (typeof input !== "string") {
    return { ok: false, error: "分类名称必须是一段文字。" };
  }

  const name = input.trim();

  if (name.length === 0) {
    return { ok: false, error: "请先输入分类名称。" };
  }

  if (name.length > CATEGORY_NAME_MAX_LENGTH) {
    return { ok: false, error: `分类名称最多 ${CATEGORY_NAME_MAX_LENGTH} 个字。` };
  }

  return { ok: true, name };
}

export type CategoryColorValidationResult =
  | { ok: true; color: CategoryColor }
  | { ok: false; error: string };

/** 校验分类颜色标签。 */
export function validateCategoryColor(input: unknown): CategoryColorValidationResult {
  if (
    input === "terracotta" ||
    input === "sage" ||
    input === "slate" ||
    input === "amber" ||
    input === "sand"
  ) {
    return { ok: true, color: input };
  }

  return { ok: false, error: "分类颜色不在允许的色板范围内。" };
}

export type CategoryCreateValidationResult =
  | { ok: true; name: string; color: CategoryColor }
  | { ok: false; error: string };

/** 校验 POST /api/categories 的请求体。 */
export function validateCategoryCreate(input: unknown): CategoryCreateValidationResult {
  if (!isRecord(input)) {
    return { ok: false, error: "请求体必须是一个 JSON 对象，例如 { \"name\": \"工作\" }。" };
  }

  const nameResult = validateCategoryName(input.name);

  if (!nameResult.ok) {
    return nameResult;
  }

  let color: CategoryColor = DEFAULT_CATEGORY_COLOR;

  if ("color" in input && input.color !== undefined) {
    const colorResult = validateCategoryColor(input.color);

    if (!colorResult.ok) {
      return colorResult;
    }

    color = colorResult.color;
  }

  return {
    ok: true,
    name: nameResult.name,
    color,
  };
}

/** 判断一个 JSON 值是不是「普通对象」。 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * 把 URL 里的编号字符串转成正整数。
 * 例："12" → 12；"abc"、"0"、"-3"、"12.5" → null。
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

export type CreateValidationResult =
  | {
      ok: true;
      title: string;
      priority: TodoPriority;
      dueDate: string | null;
      categoryId: number | null;
    }
  | { ok: false; error: string };

/**
 * 校验 POST /api/todos 的请求体。
 * title 必填；priority 缺省为 "medium"；dueDate 和 categoryId 缺省为 null。
 */
export function validateTodoCreate(input: unknown): CreateValidationResult {
  if (!isRecord(input)) {
    return { ok: false, error: "请求体必须是一个 JSON 对象，例如 { \"title\": \"买牛奶\" }。" };
  }

  const titleResult = validateTodoTitle(input.title);

  if (!titleResult.ok) {
    return titleResult;
  }

  let priority: TodoPriority = DEFAULT_TODO_PRIORITY;

  if ("priority" in input && input.priority !== undefined) {
    const priorityResult = validateTodoPriority(input.priority);

    if (!priorityResult.ok) {
      return priorityResult;
    }

    priority = priorityResult.priority;
  }

  let dueDate: string | null = null;

  if ("dueDate" in input && input.dueDate !== undefined) {
    const dueDateResult = validateDueDate(input.dueDate);

    if (!dueDateResult.ok) {
      return dueDateResult;
    }

    dueDate = dueDateResult.dueDate;
  }

  let categoryId: number | null = null;

  if ("categoryId" in input && input.categoryId !== undefined) {
    const categoryIdResult = validateCategoryId(input.categoryId);

    if (!categoryIdResult.ok) {
      return categoryIdResult;
    }

    categoryId = categoryIdResult.categoryId;
  }

  return {
    ok: true,
    title: titleResult.title,
    priority,
    dueDate,
    categoryId,
  };
}

export type PatchValidationResult =
  | { ok: true; patch: TodoPatch }
  | { ok: false; error: string };

/**
 * 校验 PATCH /api/todos/:id 的请求体。
 * 接受 title、completed、priority、dueDate、categoryId 五个白名单字段，且至少提供其中一项。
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

  if ("priority" in input) {
    const priorityResult = validateTodoPriority(input.priority);

    if (!priorityResult.ok) {
      return priorityResult;
    }

    patch.priority = priorityResult.priority;
    hasSupportedField = true;
  }

  if ("dueDate" in input) {
    const dueDateResult = validateDueDate(input.dueDate);

    if (!dueDateResult.ok) {
      return dueDateResult;
    }

    patch.dueDate = dueDateResult.dueDate;
    hasSupportedField = true;
  }

  if ("categoryId" in input) {
    const categoryIdResult = validateCategoryId(input.categoryId);

    if (!categoryIdResult.ok) {
      return categoryIdResult;
    }

    patch.categoryId = categoryIdResult.categoryId;
    hasSupportedField = true;
  }

  if (!hasSupportedField) {
    return {
      ok: false,
      error: "请至少提供 title、completed、priority、dueDate 或 categoryId 中的一项。",
    };
  }

  return { ok: true, patch };
}

/** 取 URL 参数里的单个值：Next.js 的 searchParams 在同名重复参数时会给数组，这里统一取第一个。 */
function getSingleParam(value: string | string[] | null | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value ?? undefined;
}

/** 安全解析 URL 中的状态筛选参数（?filter=...），非法值回退为 "all"。 */
export function parseTodoFilter(value: string | string[] | null | undefined): TodoFilter {
  const raw = getSingleParam(value);

  if (raw === "active" || raw === "completed") {
    return raw;
  }

  return "all";
}

/** 安全解析 URL 中的优先级筛选参数（?priority=...），非法值回退为 "all"。 */
export function parseTodoPriorityFilter(
  value: string | string[] | null | undefined,
): TodoPriorityFilter {
  const raw = getSingleParam(value);

  if (raw === "low" || raw === "medium" || raw === "high") {
    return raw;
  }

  return "all";
}

/**
 * 安全解析 URL 中的分类筛选参数（?category=...）：
 *   - "none" → 未分类；
 *   - 正整数字符串（如 "3"）→ 对应分类编号；
 *   - 其他值或缺失 → 回退为 "all"。
 */
export function parseTodoCategoryFilter(
  value: string | string[] | null | undefined,
): TodoCategoryFilter {
  const raw = getSingleParam(value);

  if (raw === "none") {
    return "none";
  }

  if (raw && parseTodoId(raw) !== null) {
    return `${Number(raw)}`;
  }

  return "all";
}

/** 安全解析 URL 中的搜索关键词（?q=...），去掉首尾空白并限制最大长度。 */
export function parseSearchQuery(value: string | string[] | null | undefined): string {
  const raw = getSingleParam(value);

  if (!raw) {
    return "";
  }

  return raw.trim().slice(0, TODO_SEARCH_MAX_LENGTH);
}
