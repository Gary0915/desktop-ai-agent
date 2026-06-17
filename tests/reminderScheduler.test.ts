import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp } from "node:fs/promises";
import { ReminderScheduler } from "../src/main/commands/reminderScheduler";

describe("reminder scheduler", () => {
  test("creates, lists, cancels, and restores pending reminders", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-reminders-"));
    await mkdir(root, { recursive: true });
    const storePath = join(root, "reminders.json");
    const now = new Date("2026-06-09T12:00:00.000Z");

    const scheduler = new ReminderScheduler({
      storePath,
      now: () => now,
      scheduleTimeout: () => ({ dispose() {} })
    });
    const reminder = await scheduler.createReminder({ minutes: 30, label: "喝水" });

    expect(reminder).toMatchObject({
      label: "喝水",
      dueAt: "2026-06-09T12:30:00.000Z",
      status: "pending"
    });
    expect(await scheduler.listReminders()).toHaveLength(1);
    expect(await scheduler.cancelReminder(reminder.id)).toMatchObject({ status: "canceled" });

    const restored = new ReminderScheduler({
      storePath,
      now: () => now,
      scheduleTimeout: () => ({ dispose() {} })
    });
    expect(await restored.listReminders()).toHaveLength(1);
  });
});
