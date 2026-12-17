export class OperationTimeoutError extends Error {
  constructor(message, operation = "operation") {
    super(message);
    this.name = "OperationTimeoutError";
    this.code = "operation_timeout";
    this.operation = operation;
  }
}

export function withTimeout(task, timeoutMs, message, operation = "operation") {
  const promise = typeof task === "function" ? Promise.resolve().then(task) : Promise.resolve(task);
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new OperationTimeoutError(message, operation)),
      timeoutMs,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function fetchJsonWithTimeout(fetchImpl, input, init = {}, {
  timeoutMs = 15000,
  timeoutMessage = "連線逾時，請檢查網路後重新嘗試。",
  operation = "api_request",
} = {}) {
  const controller = new AbortController();
  const upstreamSignal = init.signal;
  const forwardAbort = () => controller.abort(upstreamSignal?.reason);
  if (upstreamSignal) {
    if (upstreamSignal.aborted) forwardAbort();
    else upstreamSignal.addEventListener("abort", forwardAbort, { once: true });
  }

  let timer;
  try {
    timer = setTimeout(() => controller.abort("timeout"), timeoutMs);
    const response = await fetchImpl(input, { ...init, signal: controller.signal });
    const text = await response.text();
    let data = {};
    if (text) {
      try { data = JSON.parse(text); }
      catch { throw new Error("服務回傳格式錯誤，請稍後再試。"); }
    }
    return { response, data };
  } catch (error) {
    if (controller.signal.aborted && !upstreamSignal?.aborted) {
      throw new OperationTimeoutError(timeoutMessage, operation);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    upstreamSignal?.removeEventListener?.("abort", forwardAbort);
  }
}
