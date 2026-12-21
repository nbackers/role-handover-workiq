/**
 * Strict schema checks for agent output.
 *
 * A model asked for JSON sometimes returns prose ("Here's your handover summary!"), a fenced
 * code block, or JSON with extra fields. Downstream code must never guess. parseAgentOutput
 * accepts exactly one JSON value that matches the schema, and nothing else. runWithRetry
 * gives the agent one retry with the errors, then stops for a person.
 *
 * The validator supports the subset of JSON Schema the schemas in schemas/ use: type, enum,
 * required, properties, additionalProperties: false, items, minItems, maxItems, minLength,
 * maxLength, pattern, minimum, maximum. It is not a general JSON Schema implementation.
 */

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

function typeMatches(expected, value) {
  const actual = typeOf(value);
  const list = Array.isArray(expected) ? expected : [expected];
  return list.some((t) => t === actual || (t === 'number' && actual === 'integer'));
}

/**
 * @param {object} schema
 * @param {unknown} value
 * @param {string} [path]
 * @returns {string[]} error messages, empty when valid
 */
export function validate(schema, value, path = '$') {
  const errors = [];
  if (!schema || typeof schema !== 'object') return errors;

  if (schema.type && !typeMatches(schema.type, value)) {
    errors.push(`${path}: expected ${[].concat(schema.type).join(' or ')}, got ${typeOf(value)}`);
    return errors;
  }
  if (schema.enum && !schema.enum.some((e) => e === value)) {
    errors.push(`${path}: value not in enum`);
  }
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${path}: too short`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${path}: too long`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: does not match pattern`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: below minimum`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: above maximum`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: too few items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: too many items`);
    if (schema.items) value.forEach((v, i) => errors.push(...validate(schema.items, v, `${path}[${i}]`)));
  }
  if (typeOf(value) === 'object') {
    const props = schema.properties ?? {};
    for (const key of schema.required ?? []) {
      if (!(key in value)) errors.push(`${path}.${key}: required`);
    }
    for (const [key, v] of Object.entries(value)) {
      if (key in props) errors.push(...validate(props[key], v, `${path}.${key}`));
      else if (schema.additionalProperties === false) errors.push(`${path}.${key}: not allowed`);
    }
  }
  return errors;
}

/**
 * Parse one agent response. Objects are validated as they are; strings must be a single JSON
 * value with nothing around it. Code fences and prose fail.
 *
 * @returns {{ ok: true, value: object } | { ok: false, reason: 'not_json'|'schema', errors: string[] }}
 */
export function parseAgentOutput(raw, schema) {
  let value = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^[{[]/.test(trimmed)) return { ok: false, reason: 'not_json', errors: ['response is not JSON'] };
    try {
      value = JSON.parse(trimmed);
    } catch {
      return { ok: false, reason: 'not_json', errors: ['response is not valid JSON'] };
    }
  }
  const errors = validate(schema, value);
  return errors.length ? { ok: false, reason: 'schema', errors } : { ok: true, value };
}

/**
 * Try the agent's attempts in order, at most two (the first answer and one retry with the
 * errors). If neither is valid, stop: nothing is built, a person is told.
 *
 * @param {unknown[]} attempts  Agent responses, in order.
 * @returns {{ ok: true, value: object, attempts: number } |
 *   { ok: false, stop: true, attempts: number, reasons: string[] }}
 */
export function runWithRetry(attempts, schema, { maxAttempts = 2 } = {}) {
  const reasons = [];
  const list = (attempts ?? []).slice(0, maxAttempts);
  for (let i = 0; i < list.length; i++) {
    const r = parseAgentOutput(list[i], schema);
    if (r.ok) return { ok: true, value: r.value, attempts: i + 1 };
    reasons.push(`attempt ${i + 1}: ${r.reason}`);
  }
  return { ok: false, stop: true, attempts: list.length, reasons: reasons.length ? reasons : ['no response'] };
}
