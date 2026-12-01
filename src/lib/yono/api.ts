import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import type { Action } from "./types";

const TYPES = new Set<Action["type"]>([
  "bootstrap",
  "createManagedUser",
  "savePerson",
  "erasePerson",
  "setRole",
  "search",
  "listPeople",
  "getPerson",
  "saveBank",
  "revealBank",
  "deleteBank",
  "listBanks",
  "listApps",
  "saveApp",
  "setUsage",
  "setBankUsage",
  "setBankLogos",
  "sendNotification",
  "listNotifications",
  "markRead",
  "peekUnread",
  "listAudit",
  "exportBackup",
  "importBackup",
]);

export const yono = createServerFn({ method: "POST" })
  .validator((input: Action) => {
    if (!input || typeof input !== "object" || !TYPES.has(input.type)) {
      throw new Error("Unknown request");
    }
    return input;
  })
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const { dispatch } = await import("./handlers.server");
    return dispatch(context.userId, data);
  });

export async function run<T>(action: Action): Promise<T> {
  return (await yono({ data: action })) as T;
}
