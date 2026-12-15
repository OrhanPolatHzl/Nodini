import assert from 'node:assert/strict';
import { Graph } from '../js/graph.js';

const graph = new Graph();
const source = graph.addNode('grid', 10, 20);
const deform = graph.addNode('wave', 220, 20);
const finish = graph.addNode('output', 430, 20);

assert.equal(graph.connect(source.id, deform.id, 0), true, 'source -> modifier connects');
assert.equal(graph.connect(deform.id, finish.id, 0), true, 'modifier -> output connects');
assert.deepEqual(deform.inputs[0], { from: source.id });
assert.deepEqual(finish.inputs[0], { from: deform.id });

assert.equal(graph.disconnect(deform.id, 0), true, 'connected input disconnects');
assert.equal(deform.inputs[0], null);
assert.equal(graph.disconnect(deform.id, 0), false, 'disconnecting empty input is harmless');

assert.equal(graph.connect(source.id, deform.id, 0), true);
assert.equal(graph.connect(finish.id, source.id, 0), false, 'cycle is rejected');
assert.equal(graph.connect(source.id, finish.id, 99), false, 'invalid socket is rejected');

const saved = graph.serialize();
const restored = new Graph();
restored.deserialize(saved);
assert.deepEqual(restored.serialize(), saved, 'connections survive save/load');

const cooked = restored.cook({ time: 0, dt: 0 });
assert.ok(cooked && cooked.points.length > 0, 'connected graph evaluates geometry');
console.log('Nodini node graph tests passed.');
