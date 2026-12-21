import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countTodos, filterTodos, isTodoOverdue } from "../src/features/todos/selectors.ts";
import type { Todo } from "../src/features/todos/types.ts";

const SAMPLE_TODOS: readonly Todo[] = [
  {
    id: 1,
    title: "准备 Next.js 分享",
    completed: false,
    priority: "high",
    dueDate: "2026-12-20",
    createdAt: "2026-12-19T10:00:00.000Z",
    updatedAt: "2026-12-19T10:00:00.000Z",
  },
  {
    id: 2,
    title: "买牛奶和咖啡",
    completed: true,
    priority: "low",
    dueDate: "2026-12-18",
    createdAt: "2026-12-18T10:00:00.000Z",
    updatedAt: "2026-12-18T10:00:00.000Z",
  },
  {
    id: 3,
    title: "复习 PostgreSQL 索引",
    completed: false,
    priority: "medium",
    dueDate: "2026-12-25",
    createdAt: "2026-12-17T10:00:00.000Z",
    updatedAt: "2026-12-17T10:00:00.000Z",
  },
];

describe("filterTodos", () => {
  it("filters by completion status and returns a fresh array copy", () => {
    const all = filterTodos(SAMPLE_TODOS, "all");
    assert.equal(all.length, 3);
    assert.notEqual(all, SAMPLE_TODOS);

    assert.deepEqual(
      filterTodos(SAMPLE_TODOS, "active").map((todo) => todo.id),
      [1, 3],
    );
    assert.deepEqual(
      filterTodos(SAMPLE_TODOS, "completed").map((todo) => todo.id),
      [2],
    );
  });

  it("filters by priority and case-insensitive title query together", () => {
    assert.deepEqual(
      filterTodos(SAMPLE_TODOS, "all", { priority: "high" }).map((todo) => todo.id),
      [1],
    );

    assert.deepEqual(
      filterTodos(SAMPLE_TODOS, "all", { query: "  postgresql " }).map((todo) => todo.id),
      [3],
    );

    assert.deepEqual(
      filterTodos(SAMPLE_TODOS, "active", { priority: "high", query: "next.js" }).map(
        (todo) => todo.id,
      ),
      [1],
    );

    assert.deepEqual(
      filterTodos(SAMPLE_TODOS, "completed", { priority: "high" }),
      [],
    );
  });
});

describe("countTodos", () => {
  it("counts all, active, and completed todos accurately", () => {
    assert.deepEqual(countTodos(SAMPLE_TODOS), {
      all: 3,
      active: 2,
      completed: 1,
    });
  });
});

describe("isTodoOverdue", () => {
  it("marks only incomplete todos with dueDate earlier than today as overdue", () => {
    const today = "2026-12-21";

    // 未完成且截止日期早于今天 → 逾期
    assert.equal(isTodoOverdue(SAMPLE_TODOS[0], today), true);
    // 已完成即使截止日期早于今天 → 不算逾期
    assert.equal(isTodoOverdue(SAMPLE_TODOS[1], today), false);
    // 未完成但截止日期在未来 → 不逾期
    assert.equal(isTodoOverdue(SAMPLE_TODOS[2], today), false);
    // 截止日期就是今天 → 今天内不算逾期
    assert.equal(isTodoOverdue({ completed: false, dueDate: today }, today), false);
    // 未设置截止日期 → 不逾期
    assert.equal(isTodoOverdue({ completed: false, dueDate: null }, today), false);
  });
});
