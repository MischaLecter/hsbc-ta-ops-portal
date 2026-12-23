export const FOUNDRY_ENDPOINT = "https://hsbc-emea-foundry.services.ai.azure.com/pii/anonymize";

export interface SimulatedPiiPacket {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  age?: string;
}

export interface FoundryRedaction {
  candidateId: string;
  endpoint: string;
  simulated: true;
  latencyMs: number;
  redactionCount: number;
  rawInput: SimulatedPiiPacket;
  redactedOutput: Record<string, string>;
}

const PACKETS: Record<string, SimulatedPiiPacket> = {
  "CAND-101": {
    fullName: "Alex Rivera (simulated)",
    email: "alex.rivera.demo@example.invalid",
    phone: "+34 600 000 101",
    address: "Calle Demo 101, Madrid",
  },
  "CAND-102": {
    fullName: "Jordan Blake (simulated)",
    email: "jordan.blake.demo@example.invalid",
    phone: "+44 7700 000102",
    address: "10 Demo Street, London",
  },
  "CAND-103": {
    fullName: "Sam Ortega (simulated)",
    email: "sam.ortega.demo@example.invalid",
    phone: "+34 600 000 103",
    address: "Avenida Demo 103, Madrid",
  },
  "CAND-104": {
    fullName: "Morgan Hale (simulated)",
    email: "morgan.hale.demo@example.invalid",
    phone: "+44 7700 000104",
    address: "22 Demo Quay, London",
    age: "56",
  },
  "CAND-105": {
    fullName: "Riley Chen (simulated)",
    email: "riley.chen.demo@example.invalid",
    phone: "+34 600 000 105",
    address: "Plaza Demo 105, Madrid",
  },
};

export function simulatedPacket(candidateId: string): SimulatedPiiPacket {
  return (
    PACKETS[candidateId] ?? {
      fullName: "Taylor Quinn (simulated)",
      email: "taylor.quinn.demo@example.invalid",
      phone: "+34 600 000 000",
      address: "Demo Address, EMEA",
    }
  );
}

export function simulateFoundryAnonymize(candidateId: string): FoundryRedaction {
  const rawInput = simulatedPacket(candidateId);
  const redactedOutput: Record<string, string> = {
    fullName: "[REDACTED_NAME]",
    email: "[REDACTED_EMAIL]",
    phone: "[REDACTED_PHONE]",
    address: "[REDACTED_ADDRESS]",
  };
  if (rawInput.age) redactedOutput.age = "[REDACTED_AGE]";
  const redactionCount = Object.keys(redactedOutput).length;
  const latencyMs = 118 + (candidateId.charCodeAt(candidateId.length - 1) % 27);
  return {
    candidateId,
    endpoint: FOUNDRY_ENDPOINT,
    simulated: true,
    latencyMs,
    redactionCount,
    rawInput,
    redactedOutput,
  };
}
