import type {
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
 * 把 fetch 调用集中到这里的好处：
 *   - 组件里只写 await createTodoRequest(input)，不用记 URL、HTTP 方法和请求头的细节；
 *   - 所有请求都按同样方式检查是否成功、提取错误信息，页面上的报错文案也更统一；
 *   - 返回的数据带有 Todo 类型，编辑器能帮你检查字段名。
 */

/**
 * 自定义错误类型：区分「我们的 API 返回了错误」和「程序里其他意外的错误」。
 * status 保存 HTTP 状态码（例如 400、404、500），方便以后根据状态码做不同处理。
 */
export class TodoApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "TodoApiError";
    this.status = status;
  }
}

/**
 * 把任何 catch 到的错误转换成可以展示给用户的中文句子。
 * catch 到的值在 TypeScript 里是 unknown（不一定是 Error 实例），所以要先判断。
 */
export function getTodoErrorMessage(error: unknown): string {
  if (error instanceof TodoApiError) {
    return error.message;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "操作没有成功，请稍后再试。";
}

/** 从失败的响应里读取后端返回的 { error: "..." }。 */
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
    // 有些错误（例如 500 页面）返回的不是 JSON。解析失败时直接使用下面的通用提示。
  }

  return `请求失败（HTTP ${response.status}）。请稍后重试。`;
}

/** 统一的请求入口：网络断开时给出友好提示，HTTP 状态不是 2xx 时抛出 TodoApiError。 */
async function request(url: string, init: RequestInit): Promise<Response> {
  let response: Response;

  try {
    response = await fetch(url, init);
  } catch {
    // fetch 只有在网络层失败（比如开发服务器被关掉）时才会抛错；HTTP 400/500 不会。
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

/** GET /api/todos：支持传入可选查询参数，供服务端筛选或客户端刷新使用。 */
export async function listTodosRequest(filters: TodoQueryFilters = {}): Promise<Todo[]> {
  const params = new URLSearchParams();

  if (filters.filter && filters.filter !== "all") {
    params.set("filter", filters.filter);
  }

  if (filters.priority && filters.priority !== "all") {
    params.set("priority", filters.priority);
  }

  const trimmedQuery = (filters.query ?? "").trim();

  if (trimmedQuery.length > 0) {
    params.set("q", trimmedQuery);
  }

  const queryString = params.toString();
  const url = queryString.length > 0 ? `/api/todos?${queryString}` : "/api/todos";
  const response = await request(url, { method: "GET" });
  const data = (await response.json()) as TodoListResponse;
  return data.todos;
}

/** POST /api/todos：新增一条待办，返回数据库保存后的完整 Todo（包含 id、优先级、截止日期和时间）。 */
export async function createTodoRequest(input: TodoCreateInput): Promise<Todo> {
  const response = await request("/api/todos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const data = (await response.json()) as TodoResponse;
  return data.todo;
}

/** PATCH /api/todos/:id：只提交需要修改的字段，例如 { completed: true } 或 { title, priority, dueDate }。 */
export async function updateTodoRequest(id: number, patch: TodoPatch): Promise<Todo> {
  const response = await request(`/api/todos/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });

  const data = (await response.json()) as TodoResponse;
  return data.todo;
}

/** DELETE /api/todos/:id：成功时后端返回 204 No Content，正文为空，所以这里不需要解析 JSON。 */
export async function deleteTodoRequest(id: number): Promise<void> {
  await request(`/api/todos/${id}`, { method: "DELETE" });
}
