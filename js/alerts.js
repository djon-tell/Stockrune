/**
 * Alert rules shared by the Status screen, the Status badge and Restock.
 * Pure functions: no storage or DOM access.
 */
import { findItemGroup, indexGroups, resolveRules } from './templates.js';
import { compareNames } from './utils.js';

const MS_PER_DAY = 86_400_000;

/** Most urgent first. */
const URGENCY = Object.freeze({ expired: 0, expiring: 1, low: 2 });

/** Calendar days as plain numbers, so time zones and daylight saving can't shift them. */
const dayNumber = (year, month, day) => Date.UTC(year, month - 1, day) / MS_PER_DAY;

/** Days from `now`'s local date to a `YYYY-MM-DD` date, or `null` if it isn't a date. */
function daysUntil(isoDate, now) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate ?? '');
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return dayNumber(year, month, day) - dayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** The item's alerts, most urgent first: `expired` or `expiring`, then `low`. */
export function getAlerts(item, group, now = new Date()) {
  const { lowStockThreshold, expirationReminderDays } = resolveRules(item, group);
  const alerts = [];
  const days = daysUntil(item.expirationDate, now);
  // An item counts as expired on its expiration date.
  if (days !== null && days <= 0) alerts.push('expired');
  else if (days !== null && days <= expirationReminderDays) alerts.push('expiring');
  if (Number(item.quantity ?? 0) <= lowStockThreshold) alerts.push('low');
  return alerts;
}

function compareUrgency(a, b) {
  const byUrgency = URGENCY[a.alerts[0]] - URGENCY[b.alerts[0]] || b.alerts.length - a.alerts.length;
  if (byUrgency) return byUrgency;
  const [dateA, dateB] = [a.item.expirationDate, b.item.expirationDate];
  if (a.alerts[0] !== 'low' && dateA !== dateB) return dateA < dateB ? -1 : 1;
  return compareNames(a.item, b.item);
}

/** One `{ item, group, alerts }` per item that needs attention, most urgent first. */
export function findAlerts(items, groups, now = new Date()) {
  const groupsById = indexGroups(groups);
  return items
    .map((item) => {
      const group = findItemGroup(item, groupsById);
      return { item, group, alerts: getAlerts(item, group, now) };
    })
    .filter(({ alerts }) => alerts.length > 0)
    .sort(compareUrgency);
}

/** Smallest whole amount that lifts the item above its low-stock threshold, at least 1. */
export function suggestRestockQuantity(item, group) {
  const { lowStockThreshold } = resolveRules(item, group);
  const shortfall = Number((lowStockThreshold - Number(item.quantity ?? 0)).toPrecision(15));
  return Math.max(1, Math.floor(shortfall) + 1);
}
