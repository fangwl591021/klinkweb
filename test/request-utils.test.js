import test from "node:test";
import assert from "node:assert/strict";
import { OperationTimeoutError, fetchJsonWithTimeout, withTimeout } from "../public/request-utils.js";

test("withTimeout rejects a stalled LIFF operation", async () => {
  await assert.rejects(
    withTimeout(new Promise(() => {}), 10, "LIFF timeout", "liff_init"),
    (error) => error instanceof OperationTimeoutError
      && error.code === "operation_timeout"
      && error.operation === "liff_init",
  );
});

test("fetchJsonWithTimeout aborts a stalled API request", async () => {
  let aborted = false;
  const stalledFetch = (_input, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener("abort", () => {
      aborted = true;
      reject(new DOMException("Aborted", "AbortError"));
    }, { once: true });
  });

  await assert.rejects(
    fetchJsonWithTimeout(stalledFetch, "/v1/auth/line/verify", {}, {
      timeoutMs: 10,
      timeoutMessage: "會員確認逾時",
      operation: "member_verify",
    }),
    (error) => error instanceof OperationTimeoutError
      && error.message === "會員確認逾時"
      && error.operation === "member_verify",
  );
  assert.equal(aborted, true);
});

test("fetchJsonWithTimeout returns parsed JSON for a successful response", async () => {
  const okFetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
  const { response, data } = await fetchJsonWithTimeout(okFetch, "/v1/me");
  assert.equal(response.ok, true);
  assert.deepEqual(data, { success: true });
});
