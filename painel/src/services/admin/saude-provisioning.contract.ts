/**
 * Contrato de provisionamento operacional M1M Saude.
 * Independente do Centralizap.
 * Nenhuma operacao de banco ou rede neste modulo.
 */

export type SaudeProvisioningRequest = {
  version: "1";
  requestId: string;
  productCode: "SAUDE";
  company: {
    id: string;
    slug: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    city?: string | null;
    state?: string | null;
  };
  administrator: {
    name: string;
    email: string;
    phone?: string | null;
  };
};

export type SaudeProvisioningResult =
  | {
      status: "PENDING" | "PROVISIONING";
      requestId: string;
    }
  | {
      status: "READY";
      requestId: string;
      instanceId: string;
      operationalUrl: string;
    }
  | {
      status: "ERROR";
      requestId: string;
      errorCode: string;
      retryable: boolean;
    };

export const SAUDE_PROVISIONING_CONTRACT_VERSION = "1";

export function isSaudeOperationalUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      url.username === "" &&
      url.password === "" &&
      url.port === "" &&
      (
        url.hostname === "saude.m1mconnect.com.br" ||
        url.hostname.endsWith(".saude.m1mconnect.com.br")
      )
    );
  } catch {
    return false;
  }
}