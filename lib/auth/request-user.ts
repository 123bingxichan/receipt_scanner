import { AsyncLocalStorage } from "node:async_hooks";

/** The signed-in user of the API request being handled, so each request looks the session up once. */
const current = new AsyncLocalStorage<string>();

export const requestUserId = () => current.getStore();

export function withRequestUser<T>(userId: string, run: () => Promise<T>): Promise<T> {
  return current.run(userId, run);
}
