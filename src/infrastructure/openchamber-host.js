import { connectHost, HostRequestError } from "@openchamber/sdk";
import { applyHostReady } from "@openchamber/sdk/ui";

export function createOpenChamberHost() {
  return connectHost();
}

export { HostRequestError, applyHostReady };
