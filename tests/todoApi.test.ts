import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAbortError,
  listTodosRequest,
  TodoApiError,
} from "../src/features/todos/todoApi.ts";

describe("todoApi AbortController handling", () => {
  it("rethrows AbortError instead of wrapping it as a network TodoApiError", async () => {
    const originalFetch = globalThis.fetch;
    const controller = new AbortController();

    globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    }) as typeof fetch;

    try {
      const pending = listTodosRequest({ query: "milk", category: "1" }, controller.signal);
      controller.abort();

      await assert.rejects(pending, (error: unknown) => {
        assert.equal(isAbortError(error), true);
        assert.equal(error instanceof TodoApiError, false);
        return true;
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("wraps genuine network failures as TodoApiError with status 0", async () => {
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (() => {
      return Promise.reject(new TypeError("fetch failed"));
    }) as typeof fetch;

    try {
      await assert.rejects(
        listTodosRequest({ query: "milk" }),
        (error: unknown) => {
          assert.equal(error instanceof TodoApiError, true);
          assert.equal((error as TodoApiError).status, 0);
          return true;
        },
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
