import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CATEGORY_NAME_MAX_LENGTH,
  parseSearchQuery,
  parseTodoCategoryFilter,
  parseTodoFilter,
  parseTodoId,
  parseTodoPriorityFilter,
  TODO_TITLE_MAX_LENGTH,
  validateCategoryColor,
  validateCategoryCreate,
  validateCategoryId,
  validateCategoryName,
  validateDueDate,
  validateTodoCreate,
  validateTodoPatch,
  validateTodoPriority,
  validateTodoTitle,
} from "../src/features/todos/validation.ts";

describe("validateTodoTitle", () => {
  it("trims whitespace and accepts valid titles", () => {
    const result = validateTodoTitle("  学习增量迁移  ");
    assert.deepEqual(result, { ok: true, title: "学习增量迁移" });
  });

  it("rejects non-string, blank, and overly long titles", () => {
    assert.equal(validateTodoTitle(123).ok, false);
    assert.equal(validateTodoTitle("   \t\n ").ok, false);
    assert.equal(validateTodoTitle("a".repeat(TODO_TITLE_MAX_LENGTH + 1)).ok, false);
    assert.equal(validateTodoTitle("a".repeat(TODO_TITLE_MAX_LENGTH)).ok, true);
  });
});

describe("validateTodoPriority", () => {
  it("accepts low, medium, and high", () => {
    assert.deepEqual(validateTodoPriority("low"), { ok: true, priority: "low" });
    assert.deepEqual(validateTodoPriority("medium"), { ok: true, priority: "medium" });
    assert.deepEqual(validateTodoPriority("high"), { ok: true, priority: "high" });
  });

  it("rejects unknown or wrong-type priorities", () => {
    assert.equal(validateTodoPriority("urgent").ok, false);
    assert.equal(validateTodoPriority(null).ok, false);
    assert.equal(validateTodoPriority(1).ok, false);
  });
});

describe("validateDueDate", () => {
  it("normalizes null and empty strings to null", () => {
    assert.deepEqual(validateDueDate(null), { ok: true, dueDate: null });
    assert.deepEqual(validateDueDate(""), { ok: true, dueDate: null });
    assert.deepEqual(validateDueDate("   "), { ok: true, dueDate: null });
  });

  it("accepts real calendar dates including leap years", () => {
    assert.deepEqual(validateDueDate("2026-12-25"), { ok: true, dueDate: "2026-12-25" });
    assert.deepEqual(validateDueDate("2024-02-29"), { ok: true, dueDate: "2024-02-29" });
  });

  it("rejects malformed or nonexistent calendar dates", () => {
    assert.equal(validateDueDate("2026/12/25").ok, false);
    assert.equal(validateDueDate("2026-02-29").ok, false);
    assert.equal(validateDueDate("2026-02-30").ok, false);
    assert.equal(validateDueDate("2026-13-01").ok, false);
    assert.equal(validateDueDate(20261225).ok, false);
  });
});

describe("category validation", () => {
  it("validates category name, color, create payload, and categoryId", () => {
    assert.deepEqual(validateCategoryName("  读书  "), { ok: true, name: "读书" });
    assert.equal(validateCategoryName("   ").ok, false);
    assert.equal(validateCategoryName("a".repeat(CATEGORY_NAME_MAX_LENGTH + 1)).ok, false);

    assert.deepEqual(validateCategoryColor("sage"), { ok: true, color: "sage" });
    assert.equal(validateCategoryColor("neon").ok, false);

    assert.deepEqual(validateCategoryCreate({ name: "  健身 " }), {
      ok: true,
      name: "健身",
      color: "terracotta",
    });
    assert.equal(validateCategoryCreate({ name: "健身", color: "invalid" }).ok, false);

    assert.deepEqual(validateCategoryId(null), { ok: true, categoryId: null });
    assert.deepEqual(validateCategoryId(3), { ok: true, categoryId: 3 });
    assert.equal(validateCategoryId(0).ok, false);
    assert.equal(validateCategoryId(-2).ok, false);
    assert.equal(validateCategoryId("3").ok, false);
  });
});

describe("validateTodoCreate", () => {
  it("fills default priority, null dueDate, and null categoryId when omitted", () => {
    const result = validateTodoCreate({ title: "  买牛奶  " });
    assert.deepEqual(result, {
      ok: true,
      title: "买牛奶",
      priority: "medium",
      dueDate: null,
      categoryId: null,
    });
  });

  it("validates explicit priority, dueDate, and categoryId", () => {
    const valid = validateTodoCreate({
      title: "发布版本",
      priority: "high",
      dueDate: "2026-12-31",
      categoryId: 2,
    });
    assert.deepEqual(valid, {
      ok: true,
      title: "发布版本",
      priority: "high",
      dueDate: "2026-12-31",
      categoryId: 2,
    });

    assert.equal(validateTodoCreate({ title: "测试", priority: "invalid" }).ok, false);
    assert.equal(validateTodoCreate({ title: "测试", dueDate: "2026-02-30" }).ok, false);
    assert.equal(validateTodoCreate({ title: "测试", categoryId: -1 }).ok, false);
    assert.equal(validateTodoCreate(null).ok, false);
  });
});

describe("validateTodoPatch", () => {
  it("accepts partial updates including clearing dueDate and categoryId with null", () => {
    assert.deepEqual(validateTodoPatch({ completed: false }), {
      ok: true,
      patch: { completed: false },
    });

    assert.deepEqual(
      validateTodoPatch({
        priority: "high",
        dueDate: null,
        categoryId: null,
        unknownField: "ignored",
      }),
      {
        ok: true,
        patch: { priority: "high", dueDate: null, categoryId: null },
      },
    );
  });

  it("rejects empty objects and invalid field types", () => {
    assert.equal(validateTodoPatch({}).ok, false);
    assert.equal(validateTodoPatch({ completed: null }).ok, false);
    assert.equal(validateTodoPatch({ priority: "p0" }).ok, false);
    assert.equal(validateTodoPatch({ dueDate: "not-a-date" }).ok, false);
    assert.equal(validateTodoPatch({ categoryId: 0 }).ok, false);
  });
});

describe("parseTodoId and URL query parsers", () => {
  it("parses positive safe integers only", () => {
    assert.equal(parseTodoId("42"), 42);
    assert.equal(parseTodoId("0"), null);
    assert.equal(parseTodoId("-1"), null);
    assert.equal(parseTodoId("01"), null);
    assert.equal(parseTodoId("1e3"), null);
    assert.equal(parseTodoId("abc"), null);
  });

  it("falls back safely for invalid URL params", () => {
    assert.equal(parseTodoFilter("active"), "active");
    assert.equal(parseTodoFilter(["completed", "active"]), "completed");
    assert.equal(parseTodoFilter("hacked"), "all");
    assert.equal(parseTodoFilter(undefined), "all");

    assert.equal(parseTodoPriorityFilter("high"), "high");
    assert.equal(parseTodoPriorityFilter("urgent"), "all");

    assert.equal(parseTodoCategoryFilter("none"), "none");
    assert.equal(parseTodoCategoryFilter("3"), "3");
    assert.equal(parseTodoCategoryFilter("0"), "all");
    assert.equal(parseTodoCategoryFilter("abc"), "all");

    assert.equal(parseSearchQuery("  牛奶  "), "牛奶");
    assert.equal(parseSearchQuery(null), "");
  });
});
