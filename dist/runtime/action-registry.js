// Site Action Registry with JSON Schema boundary validation (OAW MVP 0.3 §3.1).

const VALID_EFFECTS = new Set(["read", "write", "irreversible"]);

export function validateSchemaArgs(schema, args) {
  const errors = [];
  if (!schema || schema.type !== "object") return errors;
  const input = args && typeof args === "object" && !Array.isArray(args) ? args : null;
  if (!input) {
    return ["Arguments must be a JSON object."];
  }

  const props = schema.properties || {};
  const required = Array.isArray(schema.required) ? schema.required : [];
  for (const reqKey of required) {
    if (!Object.prototype.hasOwnProperty.call(input, reqKey) || input[reqKey] === undefined || input[reqKey] === null) {
      errors.push(`Missing required field '${reqKey}'.`);
    }
  }

  if (schema.additionalProperties === false) {
    for (const key of Object.keys(input)) {
      if (!Object.prototype.hasOwnProperty.call(props, key)) {
        errors.push(`Unexpected property '${key}' rejected by schema.`);
      }
    }
  }

  for (const [key, def] of Object.entries(props)) {
    if (!Object.prototype.hasOwnProperty.call(input, key) || input[key] === undefined) continue;
    const val = input[key];
    if (def.type === "string" && typeof val !== "string") {
      errors.push(`Field '${key}' must be a string.`);
    } else if (def.type === "boolean" && typeof val !== "boolean") {
      errors.push(`Field '${key}' must be a boolean.`);
    } else if (def.type === "integer" && (!Number.isInteger(val))) {
      errors.push(`Field '${key}' must be an integer.`);
    } else if (def.type === "number" && (typeof val !== "number" || Number.isNaN(val))) {
      errors.push(`Field '${key}' must be a number.`);
    } else if (def.type === "array" && !Array.isArray(val)) {
      errors.push(`Field '${key}' must be an array.`);
    }

    if (typeof val === "number") {
      if (def.minimum !== undefined && val < def.minimum) {
        errors.push(`Field '${key}' (${val}) is below minimum ${def.minimum}.`);
      }
      if (def.maximum !== undefined && val > def.maximum) {
        errors.push(`Field '${key}' (${val}) exceeds maximum ${def.maximum}.`);
      }
    }
    if (Array.isArray(def.enum) && !def.enum.includes(val)) {
      errors.push(`Field '${key}' must be one of [${def.enum.join(", ")}].`);
    }
  }
  return errors;
}

export class ActionRegistry {
  constructor() {
    this._actions = new Map();
  }

  register(def) {
    if (!def || typeof def.name !== "string" || !def.name.trim()) {
      throw new Error("Action definition requires a non-empty name.");
    }
    if (!VALID_EFFECTS.has(def.effect)) {
      throw new Error(`Action '${def.name}' has invalid effect '${def.effect}'.`);
    }
    if (typeof def.execute !== "function") {
      throw new Error(`Action '${def.name}' must provide an execute handler.`);
    }
    this._actions.set(def.name, {
      name: def.name,
      description: def.description || "",
      effect: def.effect,
      availability: def.availability || "local",
      callerOrigins: Array.isArray(def.callerOrigins) ? [...def.callerOrigins] : [],
      inputSchema: def.inputSchema || { type: "object", properties: {} },
      slyData: def.slyData || null,
      execute: def.execute,
    });
  }

  get(name) {
    return this._actions.get(name) || null;
  }

  list({ callerOrigin = null, bridgeOnly = false } = {}) {
    const out = [];
    for (const def of this._actions.values()) {
      if (bridgeOnly && def.availability !== "bridge") continue;
      if (callerOrigin !== null && !this.isOriginAllowed(def, callerOrigin)) continue;
      out.push({
        name: def.name,
        description: def.description,
        effect: def.effect,
        availability: def.availability,
        inputSchema: def.inputSchema,
      });
    }
    return out;
  }

  isOriginAllowed(def, callerOrigin) {
    if (!def.callerOrigins.length) return false;
    if (def.effect !== "read" && def.callerOrigins.includes("*")) {
      // Fail-closed per OAW spec: never share writes with wildcard "*"
      return false;
    }
    return def.callerOrigins.includes("*") || def.callerOrigins.includes(callerOrigin);
  }

  async invoke(name, args = {}, context = {}) {
    const def = this._actions.get(name);
    if (!def) {
      throw new Error(`Unknown action '${name}'.`);
    }
    const schemaErrors = validateSchemaArgs(def.inputSchema, args);
    if (schemaErrors.length) {
      throw new Error(`Action '${name}' schema validation failed: ${schemaErrors.join(" ")}`);
    }
    if (context.callerOrigin && !this.isOriginAllowed(def, context.callerOrigin)) {
      throw new Error(`Origin '${context.callerOrigin}' is not authorized to invoke '${name}'.`);
    }
    return await def.execute(args, context);
  }
}
