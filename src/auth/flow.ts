import type { ConnectClient, Exchange } from "../types.js";
import { catalogRunner } from "../catalog.js";
import { AuthorizationApi, ApiError, createSecrets } from "./api.js";
export interface FlowOptions { signal?: AbortSignal; open(url: string): Promise<void>; sleep(ms: number, signal?: AbortSignal): Promise<void>; log(message: string): void }

export async function authorize(api: AuthorizationApi, client: ConnectClient, options: FlowOptions): Promise<{authorizationId:string;exchange:Exchange}> {
  const retry = catalogRunner() + " connect" + (client === "auto" ? "" : " --client " + client);
  const secrets = createSecrets();
  const { signal } = options;
  function checkCancelled() {
    if (signal?.aborted) throw new Error("Authorization cancelled");
  }

  // Only the token exchange can leave the user with a newly issued credential.
  function networkFailure(error: unknown): never {
    if (error instanceof TypeError && error.message === "fetch failed") {
      throw new Error("Could not reach SandBase before sign-in completed. Check your connection and retry:\n  " + retry);
    }
    throw error;
  }

  checkCancelled();
  const grant = await api.create(client, secrets).catch(networkFailure);
  let cancellation: Promise<void> | undefined;
  const cancel = () => {
    cancellation ??= api.cancel(grant.authorization_id, secrets.deviceSecret).catch(() => undefined);
    return cancellation;
  };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    checkCancelled();
    options.log(`Open this URL to authorize: ${grant.verification_uri_complete}`);
    await options.open(grant.verification_uri_complete);
    let interval = Math.max(1, grant.interval) * 1000;
    for (;;) {
      checkCancelled();
      await options.sleep(interval, signal);
      checkCancelled();
      try {
        const state = await api.status(grant.authorization_id, secrets.deviceSecret).catch(networkFailure);
        checkCancelled();
        interval = Math.max(interval, state.interval * 1000);
        if (state.status === "pending") continue;
        if (state.status === "approved") break;
        if (state.status === "expired") throw new Error("Authorization expired. Start again with a fresh link:\n  " + retry);
        if (state.status === "denied") throw new Error("Authorization denied. If you intended to sign in, retry:\n  " + retry);
        throw new Error(`Authorization ${state.status}`);
      } catch (e) {
        if (e instanceof ApiError && e.code === "slow_down") { interval += 5000; continue; }
        throw e;
      }
    }
    const exchange = await api.exchange(grant.authorization_id, secrets.deviceSecret, secrets.verifier);
    return { authorizationId: grant.authorization_id, exchange };
  } catch (e) {
    await cancel();
    throw e;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
