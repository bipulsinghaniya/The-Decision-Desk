import {
  MAX_AGENT_ATTEMPTS,
  getFailedAgents,
  getRetryableAgents,
} from "../services/retryService.js";

export { MAX_AGENT_ATTEMPTS, getFailedAgents, getRetryableAgents };

export function routeAfterVerification(state) {
  const failedAgents = getFailedAgents(state);

  const retryableAgents = getRetryableAgents(state);

  console.log("[Routing] Failed agents:", failedAgents);

  console.log("[Routing] Retryable agents:", retryableAgents);

  if (retryableAgents.length > 0) {
    console.log("[Routing] Sending failed agents to retry");

    return "retry";
  }

  if (failedAgents.length > 0) {
    console.log("[Routing] Maximum attempts reached.");
  } else {
    console.log("[Routing] All agents passed verification.");
  }

  return "committee";
}
