/* ============================================================
   renderer.js — Three.js viewport
   Keeps GPU objects alive while geometry topology is unchanged.
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

function triangulate(faces) {
  const indices = [];
  for (const face of faces || []) {
    if (!Array.isArray(face) || face.length < 3) continue;
    for (let i = 1; i < face.length - 1; i++) {
      indices.push(face[0], face[i], face[i + 1]);
    }
  }
  return indices;
}

export class Viewport {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e1014);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.01, 1000);
    this.camera.position.set(4, 3, 6);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.domElement.className = 'viewport-canvas';
    // Keep OrbitControls' right-button pan, but suppress the browser image menu.
    this.renderer.domElement.addEventListener('contextmenu', event => event.preventDefault());
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 0, 0);

    this.scene.add(new THREE.HemisphereLight(0xaaccff, 0x223344, 1.0));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(5, 8, 4);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xff9966, 0.6);
    fill.position.set(-6, -3, -5);
    this.scene.add(fill);

    this.gridHelper = new THREE.GridHelper(20, 20, 0x2a3140, 0x1a1f28);
    this.gridHelper.material.opacity = 0.7;
    this.gridHelper.material.transparent = true;
    this.scene.add(this.gridHelper);

    const axes = new THREE.AxesHelper(1.5);
    axes.material.depthTest = false;
    axes.renderOrder = 1;
    this.scene.add(axes);

    this.object = null;
    this.bufferGeometry = null;
    this.mesh = null;
    this.wire = null;
    this.pointsObject = null;
    this.wireframe = false;
    this.showPoints = false;
    this._topologyKey = null;
    this._resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => this._onResize()) : null;
    if (this._resizeObserver) this._resizeObserver.observe(container);
    window.addEventListener('resize', this._onResizeBound = () => this._onResize());
    this._onResize();
  }

  _onResize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _disposeObject() {
    if (!this.object) return;
    this.scene.remove(this.object);
    if (this.bufferGeometry) this.bufferGeometry.dispose();
    this.object.traverse(child => {
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    });
    this.object = this.bufferGeometry = this.mesh = this.wire = this.pointsObject = null;
    this._topologyKey = null;
  }

  _createObjects(geom, indices, hasColors) {
    const group = new THREE.Group();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(geom.points.length * 3), 3));
    if (hasColors) geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geom.points.length * 3), 3));
    if (indices.length) geometry.setIndex(indices);

    if (indices.length) {
      this.mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
        vertexColors: hasColors, color: hasColors ? 0xffffff : 0x8899aa,
        metalness: 0.25, roughness: 0.45, side: THREE.DoubleSide,
        wireframe: this.wireframe
      }));
      group.add(this.mesh);
      this.wire = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        color: 0x223344, wireframe: true, transparent: true, opacity: 0.25
      }));
      this.wire.visible = !this.wireframe;
      group.add(this.wire);
    }

    this.pointsObject = new THREE.Points(geometry, new THREE.PointsMaterial({
      size: geom.pointSize || 0.015, sizeAttenuation: true,
      vertexColors: hasColors, color: hasColors ? 0xffffff : 0x66ccff
    }));
    this.pointsObject.visible = !indices.length || this.showPoints;
    group.add(this.pointsObject);

    this.object = group;
    this.bufferGeometry = geometry;
    this._topologyKey = `${geom.points.length}|${indices.join(',')}|${hasColors ? 1 : 0}`;
    this.scene.add(group);
  }

  setGeometry(geom) {
    if (!geom || !Array.isArray(geom.points) || geom.points.length === 0) {
      this._disposeObject();
      return;
    }

    const indices = triangulate(geom.faces);
    const hasColors = Array.isArray(geom.colors) && geom.colors.length === geom.points.length;
    const topologyKey = `${geom.points.length}|${indices.join(',')}|${hasColors ? 1 : 0}`;
    if (!this.object || topologyKey !== this._topologyKey) {
      this._disposeObject();
      this._createObjects(geom, indices, hasColors);
    }

    const positions = this.bufferGeometry.getAttribute('position');
    for (let i = 0; i < geom.points.length; i++) {
      const p = geom.points[i];
      positions.setXYZ(i, p[0], p[1], p[2]);
    }
    positions.needsUpdate = true;

    if (hasColors) {
      const colors = this.bufferGeometry.getAttribute('color');
      for (let i = 0; i < geom.colors.length; i++) {
        const c = geom.colors[i];
        colors.setXYZ(i, c[0], c[1], c[2]);
      }
      colors.needsUpdate = true;
    }

    if (indices.length) this.bufferGeometry.computeVertexNormals();
    this.bufferGeometry.computeBoundingSphere();
    if (this.pointsObject) {
      this.pointsObject.material.size = geom.pointSize || 0.015;
      this.pointsObject.visible = !indices.length || this.showPoints;
    }
    if (this.mesh) this.mesh.material.wireframe = this.wireframe;
    if (this.wire) this.wire.visible = !this.wireframe;
  }

  setWireframe(value) {
    this.wireframe = !!value;
    if (this.mesh) this.mesh.material.wireframe = this.wireframe;
    if (this.wire) this.wire.visible = !this.wireframe;
  }

  setShowPoints(value) {
    this.showPoints = !!value;
    if (this.pointsObject && this.bufferGeometry.index) this.pointsObject.visible = this.showPoints;
  }

  toggleGrid() { this.gridHelper.visible = !this.gridHelper.visible; }

  frame() {
    if (!this.object) return;
    const box = new THREE.Box3().setFromObject(this.object);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const distance = maxDim * 2.2;
    this.camera.position.set(center.x + distance * 0.7, center.y + distance * 0.6, center.z + distance * 0.7);
    this.controls.target.copy(center);
    this.controls.update();
  }

  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this._disposeObject();
    this.controls.dispose();
    this._resizeObserver?.disconnect();
    window.removeEventListener('resize', this._onResizeBound);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
