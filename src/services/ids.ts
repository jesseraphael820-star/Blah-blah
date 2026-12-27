let counter = 0;
/** Short, collision-resistant id that is safe to persist. */
export const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
