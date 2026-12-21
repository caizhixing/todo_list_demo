import type {
  ActivityLog,
  Category,
  CategoryCreateInput,
  CategoryListResponse,
  CategoryResponse,
  ClearCompletedResponse,
  Todo,
  TodoCreateInput,
  TodoListResponse,
  TodoPatch,
  TodoQueryFilters,
  TodoResponse,
} from "./types";

/*
 * 这个文件运行在浏览器里，负责用 fetch() 和我们的后端 API 说话。
 *
 * 路线 B 新增要点：
 *   - 支持传入 AbortSignal（AbortController.signal）主动取消过时请求；
 *   - 在 request() 中显式区分 AbortError 与真实断网：被取消的请求原样抛出 AbortError，
 *     不会误报「连接不到本地服务器」。
 */

export class TodoApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "TodoApiError";
    this.status = status;
  }
}

/** 判断一个异常是不是由 AbortController 主动取消导致的。 */
export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException || error instanceof Error) &&
    error.name === "AbortError"
  );
}

/** 把任何 catch 到的错误转换成可以展示给用户的中文句子。 */
export function getTodoErrorMessage(error: unknown): string {
  if (error instanceof TodoApiError) {
    return error.message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "操作没有成功，请稍后再试。";
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();

    if (typeof body === "object" && body !== null && "error" in body) {
      const message = (body as { error?: unknown }).error;

      if (typeof message === "string" && message.length > 0) {
        return message;
      }
    }
  } catch {
    // 响应不是 JSON 时退回通用文案。
  }

  return `请求失败（HTTP ${response.status}）。请稍后重试。`;
}

/** 统一的请求入口：保留 AbortError，网络断开抛出友好提示，非 2xx 抛出 TodoApiError。 */
async function request(url: string, init: RequestInit): Promise<Response> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch (error) {
    // 被 AbortController 取消的请求不是「断网」，必须原样抛给调用方静默处理。
    if (isAbortError(error) || init.signal?.aborted) {
      throw error;
    }

    throw new TodoApiError(
      "连接不到本地服务器。请确认终端里的 npm run dev 仍在运行，然后重试。",
      0,
    );
  }

  if (!response.ok) {
    throw new TodoApiError(await readErrorMessage(response), response.status);
  }

  return response;
}

/** GET /api/todos：支持查询参数与 AbortSignal 取消过时搜索请求。 */
export async function listTodosRequest(
  filters: TodoQueryFilters = {},
  signal?: AbortSignal,
): Promise<Todo[]> {
  const params = new URLSearchParams();

  if (filters.filter && filters.filter !== "all") {
    params.set("filter", filters.filter);
  }

  if (filters.priority && filters.priority !== "all") {
    params.set("priority", filters.priority);
  }

  if (filters.category && filters.category !== "all") {
    params.set("category", filters.category);
  }

  const trimmedQuery = (filters.query ?? "").trim();

  if (trimmedQuery.length > 0) {
    params.set("q", trimmedQuery);
  }

  const queryString = params.toString();
  const url = queryString.length > 0 ? `/api/todos?${queryString}` : "/api/todos";
  const response = await request(url, { method: "GET", signal });
  const data = (await response.json()) as TodoListResponse;
  return data.todos;
}

/** POST /api/todos：新增一条待办。 */
export async function createTodoRequest(input: TodoCreateInput): Promise<Todo> {
  const response = await request("/api/todos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const data = (await response.json()) as TodoResponse;
  return data.todo;
}

/** PATCH /api/todos/:id：局部修改待办。 */
export async function updateTodoRequest(id: number, patch: TodoPatch): Promise<Todo> {
  const response = await request(`/api/todos/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });

  const data = (await response.json()) as TodoResponse;
  return data.todo;
}

/** DELETE /api/todos/:id：删除单条待办（204 No Content）。 */
export async function deleteTodoRequest(id: number): Promise<void> {
  await request(`/api/todos/${id}`, { method: "DELETE" });
}

/** POST /api/todos/clear-completed：在事务中清空全部已完成待办并写入审计日志。 */
export async function clearCompletedTodosRequest(): Promise<ClearCompletedResponse> {
  const response = await request("/api/todos/clear-completed", { method: "POST" });
  return (await response.json()) as ClearCompletedResponse;
}

/** GET /api/categories：获取全部分类列表。 */
export async function listCategoriesRequest(): Promise<Category[]> {
  const response = await request("/api/categories", { method: "GET" });
  const data = (await response.json()) as CategoryListResponse;
  return data.categories;
}

/** POST /api/categories：新建分类。 */
export async function createCategoryRequest(input: CategoryCreateInput): Promise<Category> {
  const response = await request("/api/categories", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const data = (await response.json()) as CategoryResponse;
  return data.category;
}

/** DELETE /api/categories/:id：删除分类，返回本次事务生成的审计日志。 */
export async function deleteCategoryRequest(id: number): Promise<{ log: ActivityLog | null }> {
  const response = await request(`/api/categories/${id}`, { method: "DELETE" });
  return (await response.json()) as { log: ActivityLog | null };
}
