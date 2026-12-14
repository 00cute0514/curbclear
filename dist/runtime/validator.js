// OAW MVP Profile 0.3 Network & Manifest Validator (MIT License, Team NoA)
// Parity with Neuro SAN validation.gen.mjs / graph.gen.mjs plus strict fail-closed checks.

export function isExternalAgentRef(ref) {
  return (
    typeof ref === "string" &&
    (ref.startsWith("http://") || ref.startsWith("https://") || ref.startsWith("/"))
  );
}

export function isMcpRef(ref) {
  if (typeof ref === "object" && ref !== null && typeof ref.url === "string") {
    return true;
  }
  if (typeof ref !== "string") return false;
  if (!ref.startsWith("http://") && !ref.startsWith("https://")) return false;
  const lowered = ref.toLowerCase();
  return (
    lowered.includes("/mcp/") ||
    lowered.endsWith("/mcp") ||
    lowered.includes("//mcp.") ||
    lowered.includes(".mcp.")
  );
}

export function findFrontMan(config) {
  const tools = Array.isArray(config?.tools) ? config.tools : null;
  if (!tools || tools.length === 0) return null;
  for (const agent of tools) {
    if (agent?.instructions && !agent?.class && !agent?.toolbox) {
      return agent.name || null;
    }
  }
  return tools[0]?.name || null;
}

export function classifyTool(config, ref) {
  if (isMcpRef(ref)) return "mcp";
  const tools = Array.isArray(config?.tools) ? config.tools : [];
  const names = tools.map((a) => a?.name).filter(Boolean);
  if (isExternalAgentRef(ref) && !names.includes(ref)) return "remote";
  const spec = tools.find((a) => a?.name === ref) || null;
  if (!spec) return "missing";
  if (spec.class) return "coded";
  if (spec.toolbox) return "toolbox";
  return "agent";
}

export function validateNetwork(config) {
  const errors = [];
  const warnings = [];

  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return { valid: false, errors: ["Network definition must be a JSON object."], warnings };
  }
  if (!Array.isArray(config.tools) || config.tools.length === 0) {
    return { valid: false, errors: ["Network must contain a non-empty 'tools' array."], warnings };
  }

  const seen = new Set();
  for (const agent of config.tools) {
    if (!agent || typeof agent !== "object") {
      errors.push("Every entry in 'tools' must be an object.");
      continue;
    }
    if (typeof agent.name !== "string" || !agent.name.trim()) {
      errors.push("Every agent/tool entry must have a non-empty string 'name'.");
      continue;
    }
    if (seen.has(agent.name)) {
      errors.push(`Duplicate agent or tool name '${agent.name}'.`);
    }
    seen.add(agent.name);

    if (agent.class) {
      errors.push(`Agent '${agent.name}' uses server-side 'class' definition unsupported in static browser profile.`);
    }
    if (!agent.toolbox && !agent.class) {
      if (typeof agent.instructions !== "string" || !agent.instructions.trim()) {
        errors.push(`Agent '${agent.name}' must define non-empty 'instructions'.`);
      }
      if (!agent.function || typeof agent.function.description !== "string" || !agent.function.description.trim()) {
        errors.push(`Agent '${agent.name}' must define 'function.description'.`);
      }
    }
  }

  const frontMan = findFrontMan(config);
  if (!frontMan) {
    errors.push("No front-man agent found.");
  }

  // Validate tool references and detect internal cycles in static graph
  const adjacency = new Map();
  for (const agent of config.tools) {
    if (!Array.isArray(agent?.tools)) continue;
    const localTargets = [];
    for (const ref of agent.tools) {
      const kind = classifyTool(config, ref);
      if (kind === "missing") {
        errors.push(`Agent '${agent.name}' references missing tool '${String(ref)}'.`);
      } else if (kind === "agent") {
        localTargets.push(ref);
      }
    }
    adjacency.set(agent.name, localTargets);
  }

  // Detect static local-agent cycles via DFS
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map();
  const dfs = (node, stack) => {
    color.set(node, GRAY);
    for (const next of adjacency.get(node) || []) {
      const state = color.get(next) || WHITE;
      if (state === GRAY) {
        errors.push(`Cycle detected in internal agent graph: ${[...stack, next].join(" -> ")}.`);
        return;
      }
      if (state === WHITE) {
        dfs(next, [...stack, next]);
      }
    }
    color.set(node, BLACK);
  };
  for (const name of adjacency.keys()) {
    if ((color.get(name) || WHITE) === WHITE) {
      dfs(name, [name]);
    }
  }

  return {
    valid: errors.length === 0,
    frontMan,
    errors,
    warnings,
  };
}

export function validateManifest(manifest, expectedNetworkName = null) {
  const errors = [];
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    return { valid: false, errors: ["Manifest must be a JSON object."] };
  }
  if (!Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    errors.push("Manifest must declare a non-empty 'networks' array.");
  } else {
    const primary = expectedNetworkName
      ? manifest.networks.find((n) => n?.name === expectedNetworkName)
      : manifest.networks[0];
    if (!primary) {
      errors.push(`Manifest does not list exact network '${expectedNetworkName}'.`);
    } else {
      if (!primary.name) errors.push("Manifest network entry missing 'name'.");
      if (!primary.front_man) errors.push("Manifest network entry missing 'front_man'.");
      if (!primary.hocon) errors.push("Manifest network entry missing 'hocon'.");
    }
  }
  if (manifest.actions && manifest.actions.version !== 1) {
    errors.push(`Manifest actions.version must be 1 (found ${JSON.stringify(manifest.actions.version)}).`);
  }
  return { valid: errors.length === 0, errors };
}
