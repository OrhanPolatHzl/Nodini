/* ============================================================
   graph.js — node graph data model and evaluation
   ============================================================ */
import { NODE_DEFS } from './nodes.js';

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clone(v)]));
  return value;
}

export class Graph {
  constructor() {
    this.nodes = [];
    this.nextId = 1;
  }

  get(id) { return this.nodes.find(node => node.id === id) || null; }

  addNode(type, x = 0, y = 0) {
    const def = NODE_DEFS[type];
    if (!def) throw new Error(`Unknown node type: ${type}`);
    const params = {};
    for (const parameter of def.params) params[parameter.name] = clone(parameter.def);
    const node = {
      id: this.nextId++, type, x: Number(x) || 0, y: Number(y) || 0,
      title: def.label, params,
      inputs: new Array(def.inputs.length).fill(null), state: null, error: null
    };
    this.nodes.push(node);
    return node;
  }

  removeNode(id) {
    this.nodes = this.nodes.filter(node => node.id !== id);
    for (const node of this.nodes) {
      node.inputs = node.inputs.map(connection => connection?.from === id ? null : connection);
    }
  }

  connect(fromId, toId, inputIndex) {
    const from = this.get(fromId);
    const to = this.get(toId);
    if (!from || !to || fromId === toId) return false;
    if (!Number.isInteger(inputIndex) || inputIndex < 0 || inputIndex >= to.inputs.length) return false;
    if (this._wouldCycle(fromId, toId)) return false;
    to.inputs[inputIndex] = { from: fromId };
    return true;
  }

  disconnect(toId, inputIndex) {
    const to = this.get(toId);
    if (!to || !Number.isInteger(inputIndex) || inputIndex < 0 || inputIndex >= to.inputs.length) return false;
    const hadConnection = !!to.inputs[inputIndex];
    to.inputs[inputIndex] = null;
    return hadConnection;
  }

  _wouldCycle(fromId, toId) {
    const visited = new Set();
    const stack = [fromId];
    while (stack.length) {
      const current = stack.pop();
      if (current === toId) return true;
      if (visited.has(current)) continue;
      visited.add(current);
      const node = this.get(current);
      if (node) for (const connection of node.inputs) if (connection) stack.push(connection.from);
    }
    return false;
  }

  cook(context = { time: 0, dt: 0 }) {
    const cache = new Map();
    const visiting = new Set();

    const evaluate = node => {
      if (cache.has(node.id)) return cache.get(node.id);
      if (visiting.has(node.id)) {
        node.error = 'Cycle detected in node graph.';
        return null;
      }
      const definition = NODE_DEFS[node.type];
      if (!definition) {
        node.error = `Unknown node type: ${node.type}`;
        return null;
      }
      visiting.add(node.id);
      const inputs = node.inputs.map(connection => {
        if (!connection) return null;
        const source = this.get(connection.from);
        return source ? evaluate(source) : null;
      });
      let result = null;
      try {
        result = definition.cook(inputs, node.params, context, node);
        node.error = null;
      } catch (error) {
        node.error = error?.message || String(error);
      }
      visiting.delete(node.id);
      cache.set(node.id, result);
      return result;
    };

    const outputs = this.nodes.filter(node => node.type === 'output');
    if (outputs.length) return evaluate(outputs[outputs.length - 1]);
    for (const node of this.nodes) evaluate(node);
    return null;
  }

  serialize() {
    return {
      version: 1,
      nodes: this.nodes.map(node => ({
        id: node.id, type: node.type, x: node.x, y: node.y,
        params: clone(node.params),
        inputs: node.inputs.map(connection => connection ? { from: connection.from } : null)
      })),
      nextId: this.nextId
    };
  }

  deserialize(data) {
    if (!data || !Array.isArray(data.nodes)) throw new Error('Invalid Nodini scene file.');
    const restored = data.nodes.map(saved => {
      const definition = NODE_DEFS[saved.type];
      if (!definition) throw new Error(`Scene contains an unknown node type: ${saved.type}`);
      const params = {};
      for (const parameter of definition.params) {
        params[parameter.name] = saved.params && parameter.name in saved.params
          ? clone(saved.params[parameter.name]) : clone(parameter.def);
      }
      const inputs = new Array(definition.inputs.length).fill(null);
      if (Array.isArray(saved.inputs)) {
        for (let i = 0; i < Math.min(inputs.length, saved.inputs.length); i++) {
          const sourceId = saved.inputs[i]?.from;
          if (sourceId != null) inputs[i] = { from: sourceId };
        }
      }
      return {
        id: Number(saved.id), type: saved.type,
        x: Number(saved.x) || 0, y: Number(saved.y) || 0,
        title: definition.label, params, inputs, state: null, error: null
      };
    });
    const ids = new Set(restored.map(node => node.id));
    if (ids.size !== restored.length || restored.some(node => !Number.isInteger(node.id) || node.id < 1)) {
      throw new Error('Scene contains invalid or duplicate node IDs.');
    }
    for (const node of restored) {
      node.inputs = node.inputs.map(connection => connection && ids.has(connection.from) ? connection : null);
    }
    this.nodes = restored;
    this.nextId = Math.max(Number(data.nextId) || 1, ...restored.map(node => node.id + 1), 1);
  }
}
