/**
 * Built-in group templates and the rules shared by every screen.
 *
 * A template only decides which item fields come first and the starting
 * defaults. It never limits what an item can store.
 */

export const DEFAULT_TEMPLATE = 'general';

export const TEMPLATES = Object.freeze({
  consumables: {
    label: 'Consumables / Perishables',
    units: ['pcs', 'packs', 'cans', 'bottles', 'kg', 'g', 'L'],
    expirationReminderDays: 7,
    lowStockThreshold: 2,
    fields: ['expirationDate', 'location'],
  },
  medication: {
    label: 'Medication / Personal Care',
    units: ['pills', 'tablets', 'capsules', 'mL', 'tubes', 'units'],
    expirationReminderDays: 30,
    lowStockThreshold: 5,
    fields: ['expirationDate', 'dosage'],
  },
  general: {
    label: 'General / Non-Perishable',
    units: ['units', 'pcs', 'sets', 'pairs', 'boxes'],
    expirationReminderDays: 30,
    lowStockThreshold: 1,
    fields: ['location'],
  },
});

/** Reminder values for ungrouped items without their own override. */
export const FALLBACK_RULES = Object.freeze({
  lowStockThreshold: 1,
  expirationReminderDays: 30,
});

/** Metadata fields offered on every item. */
export const METADATA_FIELDS = Object.freeze({
  dosage: { label: 'Dosage', placeholder: 'e.g. 200mg' },
  location: { label: 'Location', placeholder: 'e.g. Pantry shelf' },
});

/** Label for a metadata key, including ones this version doesn't know about. */
export function metadataLabel(key) {
  if (Object.hasOwn(METADATA_FIELDS, key)) return METADATA_FIELDS[key].label;
  const words = key.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

/** `[key, text]` pairs for metadata values that can be shown and edited. */
export function metadataEntries(item) {
  return Object.entries(item?.metadata ?? {})
    .filter(([, value]) => typeof value === 'string' || typeof value === 'number')
    .map(([key, value]) => [key, String(value).trim()])
    .filter(([, value]) => value !== '');
}

/** Template for a group; ungrouped items (`null`) use the general one. */
export function getTemplate(group) {
  const key = group?.template;
  return Object.hasOwn(TEMPLATES, key ?? '') ? TEMPLATES[key] : TEMPLATES[DEFAULT_TEMPLATE];
}

export const indexGroups = (groups) => new Map(groups.map((group) => [group.id, group]));

/**
 * The item's group, or `null` if it is ungrouped or its group no longer
 * exists. Every "is this ungrouped?" decision must go through here.
 */
export function findItemGroup(item, groupsById) {
  return groupsById.get(item.groupId) ?? null;
}

/** Effective reminder values: item override, then group default, then fallback. */
export function resolveRules(item, group) {
  return {
    lowStockThreshold:
      item?.lowStockThreshold ?? group?.defaultLowStockThreshold ?? FALLBACK_RULES.lowStockThreshold,
    expirationReminderDays:
      item?.expirationReminderDays ??
      group?.defaultExpirationReminderDays ??
      FALLBACK_RULES.expirationReminderDays,
  };
}
