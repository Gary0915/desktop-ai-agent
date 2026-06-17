import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { ReminderRecord } from "./commandTypes";

interface TimerHandle {
  dispose(): void;
}

export interface ReminderSchedulerOptions {
  storePath: string;
  now?: () => Date;
  notify?: (reminder: ReminderRecord) => void;
  scheduleTimeout?: (callback: () => void, delayMs: number) => TimerHandle;
}

interface ReminderStore {
  reminders: ReminderRecord[];
}

export class ReminderScheduler {
  private readonly now: () => Date;
  private readonly notify: (reminder: ReminderRecord) => void;
  private readonly scheduleTimeout: (callback: () => void, delayMs: number) => TimerHandle;
  private readonly timers = new Map<string, TimerHandle>();

  constructor(private readonly options: ReminderSchedulerOptions) {
    this.now = options.now ?? (() => new Date());
    this.notify = options.notify ?? (() => undefined);
    this.scheduleTimeout = options.scheduleTimeout ?? defaultScheduleTimeout;
  }

  async createReminder(input: { minutes: number; label: string }): Promise<ReminderRecord> {
    const createdAt = this.now();
    const dueAt = new Date(createdAt.getTime() + input.minutes * 60_000);
    const reminder: ReminderRecord = {
      id: randomUUID(),
      label: input.label || "提醒",
      createdAt: createdAt.toISOString(),
      dueAt: dueAt.toISOString(),
      status: "pending"
    };
    const store = await this.readStore();
    store.reminders.push(reminder);
    await this.writeStore(store);
    this.schedule(reminder);
    return reminder;
  }

  async listReminders(): Promise<ReminderRecord[]> {
    const store = await this.readStore();
    for (const reminder of store.reminders) {
      this.schedule(reminder);
    }
    return store.reminders;
  }

  async cancelReminder(id: string): Promise<ReminderRecord | undefined> {
    const store = await this.readStore();
    const reminder = store.reminders.find((item) => item.id === id);
    if (!reminder) {
      return undefined;
    }
    reminder.status = "canceled";
    this.timers.get(id)?.dispose();
    this.timers.delete(id);
    await this.writeStore(store);
    return reminder;
  }

  private schedule(reminder: ReminderRecord): void {
    if (reminder.status !== "pending" || this.timers.has(reminder.id)) {
      return;
    }
    const delayMs = new Date(reminder.dueAt).getTime() - this.now().getTime();
    if (delayMs <= 0) {
      void this.fire(reminder.id);
      return;
    }
    this.timers.set(
      reminder.id,
      this.scheduleTimeout(() => {
        void this.fire(reminder.id);
      }, delayMs)
    );
  }

  private async fire(id: string): Promise<void> {
    const store = await this.readStore();
    const reminder = store.reminders.find((item) => item.id === id);
    if (!reminder || reminder.status !== "pending") {
      return;
    }
    reminder.status = "fired";
    this.timers.delete(id);
    await this.writeStore(store);
    this.notify(reminder);
  }

  private async readStore(): Promise<ReminderStore> {
    try {
      const raw = await readFile(this.options.storePath, "utf8");
      const parsed = JSON.parse(raw) as ReminderStore;
      return { reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [] };
    } catch {
      return { reminders: [] };
    }
  }

  private async writeStore(store: ReminderStore): Promise<void> {
    await mkdir(dirname(this.options.storePath), { recursive: true });
    await writeFile(this.options.storePath, JSON.stringify(store, null, 2), "utf8");
  }
}

function defaultScheduleTimeout(callback: () => void, delayMs: number): TimerHandle {
  const timeout = setTimeout(callback, Math.min(delayMs, 2_147_483_647));
  return {
    dispose() {
      clearTimeout(timeout);
    }
  };
}
