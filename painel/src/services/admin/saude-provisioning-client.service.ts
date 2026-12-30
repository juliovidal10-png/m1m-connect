import "server-only";

import {
  isSaudeOperationalUrl,
  type SaudeProvisioningRequest,
  type SaudeProvisioningResult,
} from "./saude-provisioning.contract";

export const saudeProvisioningClient = {
  async provision(
    input: SaudeProvisioningRequest,
  ): Promise<SaudeProvisioningResult> {
    const failure = (
      errorCode: string,
      retryable = false,
    ): SaudeProvisioningResult => ({
      status: "ERROR",
      requestId: input.requestId,
      errorCode,
      retryable,
    });

    if (
      process.env.M1M_SAUDE_PROVISIONING_ENABLED !== "true"
    ) {
      return failure("PROVISIONING_DISABLED");
    }

    const endpoint =
      process.env.M1M_SAUDE_PROVISIONING_URL?.trim();

    const secret =
      process.env.M1M_SAUDE_PROVISIONING_SECRET?.trim();

    if (!endpoint || !secret || secret.length < 32) {
      return failure("PROVISIONING_NOT_CONFIGURED");
    }

    if (
      !input.requestId ||
      input.version !== "1" ||
      input.productCode !== "SAUDE"
    ) {
      return failure("INVALID_REQUEST");
    }

    if (!isSaudeOperationalUrl(endpoint)) {
      return failure("INVALID_ENDPOINT");
    }

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${secret}`,
          "Idempotency-Key": input.requestId,
        },
        body: JSON.stringify(input),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });

      if (!response.ok) {
        return failure(
          "OPERATIONAL_HTTP_ERROR",
          response.status >= 500 ||
            response.status === 429,
        );
      }

      const data = await response.json();

      if (
        !data ||
        typeof data !== "object" ||
        data.requestId !== input.requestId
      ) {
        return failure("INVALID_RESPONSE");
      }

      if (
        data.status === "PENDING" ||
        data.status === "PROVISIONING"
      ) {
        return {
          status: data.status,
          requestId: input.requestId,
        };
      }

      if (
        data.status === "READY" &&
        typeof data.instanceId === "string" &&
        data.instanceId.trim().length > 0 &&
        typeof data.operationalUrl === "string" &&
        isSaudeOperationalUrl(data.operationalUrl)
      ) {
        return {
          status: "READY",
          requestId: input.requestId,
          instanceId: data.instanceId,
          operationalUrl: data.operationalUrl,
        };
      }

      if (data.status === "ERROR") {
        return failure(
          "OPERATIONAL_PROVISIONING_ERROR",
          data.retryable === true,
        );
      }

      return failure("INVALID_RESPONSE");
    } catch {
      return failure(
        "OPERATIONAL_CONNECTION_ERROR",
        true,
      );
    }
  },
};