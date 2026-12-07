import Bottleneck from "bottleneck";

export const RATE_LIMIT_CONFIG = Object.freeze({
  maxConcurrent: 2,
  minTime: 5100,
});

export function createRateLimiter(options = {}) {
  return new Bottleneck({
    ...RATE_LIMIT_CONFIG,
    ...options,
  });
}

const rateLimiter = createRateLimiter();

rateLimiter.on("queued", (info) => {
  console.log(`[RateLimiter] Queued: ${info.options.id}`);
});

rateLimiter.on("executing", (info) => {
  console.log(`[RateLimiter] Executing: ${info.options.id}`);
});

rateLimiter.on("done", (info) => {
  console.log(`[RateLimiter] Finished: ${info.options.id}`);
});

rateLimiter.on("error", (error) => {
  console.error(
    "[RateLimiter] Internal error:",
    error?.name || "UnknownError"
  );
});

export default rateLimiter;
