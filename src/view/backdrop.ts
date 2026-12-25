import * as THREE from "three";

/** Comic-book rays behind a finisher and a K.O. They fade in and out once and never flash. */
export class Backdrop {
  private mesh: THREE.Mesh;
  private look = { paint: { value: new THREE.Color() }, strength: { value: 0 }, turn: { value: 0 } };
  private left = 0;
  private calm: boolean;

  /** `calm` keeps the rays still and faint. */
  constructor(scene: THREE.Scene, calm: boolean) {
    this.calm = calm;
    const material = new THREE.ShaderMaterial({
      uniforms: this.look, transparent: true, depthWrite: false,
      vertexShader: "varying vec2 at; varying float high; void main() { at = position.xy; high = (modelMatrix * vec4(position, 1.0)).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec2 at; varying float high; uniform vec3 paint; uniform float strength; uniform float turn;
        void main() {
          float wave = sin(atan(at.y, at.x) * 14.0 + turn);
          float edge = max(0.02, fwidth(wave));
          vec3 color = mix(paint * 0.3, paint, smoothstep(-edge, edge, wave));
          // Fades out toward the plate, so no edge shows where they meet.
          gl_FragColor = vec4(mix(vec3(1.0), color, smoothstep(0.2, 1.8, length(at))), strength * smoothstep(0.0, 1.1, high));
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), material);
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** The rays spread out from behind this spot. */
  show(x: number, y: number, color: string, seconds: number): void {
    this.mesh.position.set(x, y, 0);
    this.look.paint.value.set(color);
    this.left = seconds;
  }

  clear(): void {
    this.left = this.look.strength.value = 0;
  }

  update(dt: number, camera: THREE.Camera): void {
    this.left = Math.max(0, this.left - dt);
    const { strength, turn } = this.look;
    const goal = this.left > 0 ? (this.calm ? 0.4 : 0.88) : 0;
    strength.value += (goal - strength.value) * (1 - Math.exp(-(goal ? 16 : 7) * dt));
    this.mesh.visible = strength.value > 0.01;
    if (!this.mesh.visible) return;
    if (!this.calm) turn.value += dt * 2;
    // Behind the fighters from either side of the ring, and in front of the condiments.
    this.mesh.position.z = -5 * Math.sign(camera.position.z);
    this.mesh.quaternion.copy(camera.quaternion);
  }
}
