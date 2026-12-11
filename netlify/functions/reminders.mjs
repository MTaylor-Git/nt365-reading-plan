// Scheduled every hour: sends daily reminders to subscribers whose chosen local hour has arrived.
import { runReminders } from '../lib/reminders.mjs';

export default async () => {
  const result = await runReminders(new Date());
  console.log('Reminders', JSON.stringify(result));
};

export const config = { schedule: '@hourly' };
