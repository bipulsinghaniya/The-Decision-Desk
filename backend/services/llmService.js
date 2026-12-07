import { randomUUID } from "node:crypto";

import rateLimiter from "../config/rateLimiter.js";

export function createLLMInvoker(limiter = rateLimiter) {
  return async function invokeLLM(chain, input, name = "LLM Request") {
    if (!chain || typeof chain.invoke !== "function") {
      throw new TypeError("A valid invokable LLM chain is required");
    }

    const requestId = `${name}-${randomUUID()}`;

    const queuedAt = Date.now();

    console.log(`[LLM Queue] Added: ${name}`);

    return limiter.schedule({ id: requestId }, async () => {
      const startedAt = Date.now();

      console.log(`[LLM] Started: ${name}`);

      console.log(`[LLM] Queue wait: ${startedAt - queuedAt} ms`);

      try {
        const result = await chain.invoke(input);

        console.log(`[LLM] Completed: ${name}`);

        console.log(`[LLM] Execution time: ${Date.now() - startedAt} ms`);

        return result;
      } catch (error) {
        console.error(`[LLM] Failed: ${name}`, {
          name: error?.name,
          status:
            error?.status ??
            error?.statusCode ??
            error?.response?.status,
        });

        throw error;
      }
    });
  };
}

export const invokeLLM = createLLMInvoker();

export function getLLMQueueStatus() {
  return rateLimiter.counts();
}
