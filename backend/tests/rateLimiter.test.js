import test from "node:test";
import assert from "node:assert/strict";

import {
  createRateLimiter,
  RATE_LIMIT_CONFIG,
} from "../config/rateLimiter.js";

import { createLLMInvoker } from "../services/llmService.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("Production configuration is correct", () => {
  assert.equal(RATE_LIMIT_CONFIG.maxConcurrent, 2);

  assert.equal(RATE_LIMIT_CONFIG.minTime, 5100);
});

test("Rate limiter controls concurrency and request spacing", async () => {
  const limiter = createRateLimiter({
    maxConcurrent: 2,
    minTime: 60,
  });

  const invokeLLM = createLLMInvoker(limiter);

  let active = 0;
  let peak = 0;

  const starts = [];

  const mockChain = {
    async invoke(input) {
      starts.push(performance.now());

      active++;

      peak = Math.max(peak, active);

      try {
        await sleep(120);

        return input;
      } finally {
        active--;
      }
    },
  };

  try {
    const results = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        invokeLLM(mockChain, index, `Mock Agent ${index}`)
      )
    );

    assert.deepEqual(results, [0, 1, 2, 3, 4, 5]);

    assert.ok(peak <= 2, `Concurrency exceeded: ${peak}`);

    for (let i = 1; i < starts.length; i++) {
      const gap = starts[i] - starts[i - 1];

      assert.ok(gap >= 40, `Request gap too short: ${gap}`);
    }
  } finally {
    await limiter.stop({
      dropWaitingJobs: true,
    });
  }
});

test("Failed API requests propagate errors", async () => {
  const limiter = createRateLimiter({
    maxConcurrent: 1,
    minTime: 0,
  });

  const invokeLLM = createLLMInvoker(limiter);

  const mockChain = {
    async invoke() {
      const error = new Error("Mock API failure");

      error.status = 429;

      throw error;
    },
  };

  try {
    await assert.rejects(
      () => invokeLLM(mockChain, {}, "Mock Failure"),
      (error) => error.status === 429
    );
  } finally {
    await limiter.stop({
      dropWaitingJobs: true,
    });
  }
});

test("Queue continues after a failed request", async () => {
  const limiter = createRateLimiter({
    maxConcurrent: 1,
    minTime: 10,
  });

  const invokeLLM = createLLMInvoker(limiter);

  const mockChain = {
    async invoke(input) {
      if (input === "fail") {
        throw new Error("Expected failure");
      }

      return input;
    },
  };

  try {
    const results = await Promise.allSettled([
      invokeLLM(mockChain, "fail", "Failed Job"),
      invokeLLM(mockChain, "success", "Successful Job"),
    ]);

    assert.equal(results[0].status, "rejected");

    assert.equal(results[1].status, "fulfilled");

    assert.equal(results[1].value, "success");
  } finally {
    await limiter.stop({
      dropWaitingJobs: true,
    });
  }
});
