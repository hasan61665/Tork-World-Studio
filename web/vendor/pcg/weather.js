import * as THREE from 'three';

// ============================================================
// Weather: GPU rain / snow around the camera, lightning flashes.
// Fog is owned by SkySystem so it can match the sky.
// ============================================================

const rainVertexShader = /* glsl */`
    attribute float aSpeed;
    attribute float aOffset;

    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uBounds;

    varying float vAlpha;

    void main() {
        vec3 pos = position;
        float t = mod(pos.y - uTime * aSpeed * 17.0 + aOffset * uBounds, uBounds);
        pos.y = t - uBounds * 0.5;
        pos.x += sin(uTime * 0.7 + aOffset * 6.28) * 1.2;
        pos.z += cos(uTime * 0.5 + aOffset * 4.1) * 0.6;

        vAlpha = smoothstep(0.0, 3.0, pos.y + uBounds * 0.5) *
                 smoothstep(uBounds, uBounds - 4.0, pos.y + uBounds * 0.5);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(uPixelRatio * (1.1 + aSpeed * 1.1) * (42.0 / max(1.0, -mvPosition.z)), 1.0, 8.0);
    }
`;

const rainFragmentShader = /* glsl */`
    varying float vAlpha;
    void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        if (abs(uv.x) > 0.09 || abs(uv.y) > 0.5) discard;
        float edge = smoothstep(0.5, 0.1, abs(uv.y));
        gl_FragColor = vec4(0.58, 0.68, 0.82, vAlpha * 0.42 * edge);
    }
`;

const snowVertexShader = /* glsl */`
    attribute float aSpeed;
    attribute float aOffset;
    attribute float aSize;

    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uBounds;

    varying float vAlpha;

    void main() {
        vec3 pos = position;
        float t = mod(pos.y - uTime * aSpeed * 4.5 + aOffset * uBounds, uBounds);
        pos.y = t - uBounds * 0.5;
        pos.x += sin(uTime * 0.7 + aOffset * 6.28) * 1.6;
        pos.z += cos(uTime * 0.55 + aOffset * 3.14) * 1.1;

        vAlpha = smoothstep(0.0, 4.0, pos.y + uBounds * 0.5) *
                 smoothstep(uBounds, uBounds - 5.0, pos.y + uBounds * 0.5);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(aSize * uPixelRatio * (26.0 / max(1.0, -mvPosition.z)), 1.0, 6.0);
    }
`;

const snowFragmentShader = /* glsl */`
    varying float vAlpha;
    void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float a = pow(1.0 - d * 2.0, 1.5);
        gl_FragColor = vec4(0.97, 0.98, 1.0, a * vAlpha * 0.75);
    }
`;

export class WeatherSystem {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        this.currentWeather = 'clear';
        this.particles = null;
        this.flashLight = new THREE.DirectionalLight(0xcfe0ff, 0);
        this.flashLight.position.set(20, 60, 10);
        this.scene.add(this.flashLight);
        this.flash = 0;
        this._nextFlash = 6 + Math.random() * 10;
        this._flashTimer = -1;
    }

    setWeather(type, scale = 1) {
        this.clear();
        this.currentWeather = type;
        if (type === 'rain') {
            this.createRain(Math.round(14000 * scale));
            this._nextFlash = 4 + Math.random() * 8;
        } else if (type === 'snow') {
            this.createSnow(Math.round(12000 * scale));
        }
    }

    _particleMaterial(vertexShader, fragmentShader, uniforms) {
        return new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,
            uniforms,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
        });
    }

    createRain(count = 9000) {
        const bounds = 70;
        const positions = new Float32Array(count * 3);
        const speeds = new Float32Array(count);
        const offsets = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * bounds;
            positions[i * 3 + 1] = Math.random() * bounds;
            positions[i * 3 + 2] = (Math.random() - 0.5) * bounds;
            speeds[i] = 0.8 + Math.random() * 0.5;
            offsets[i] = Math.random();
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
        geometry.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 1));

        this.particles = new THREE.Points(geometry, this._particleMaterial(
            rainVertexShader, rainFragmentShader,
            {
                uTime: { value: 0 },
                uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
                uBounds: { value: bounds },
            }
        ));
        this.particles.frustumCulled = false;
        this.scene.add(this.particles);
    }

    createSnow(count = 5200) {
        const bounds = 70;
        const positions = new Float32Array(count * 3);
        const speeds = new Float32Array(count);
        const offsets = new Float32Array(count);
        const sizes = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * bounds;
            positions[i * 3 + 1] = Math.random() * bounds;
            positions[i * 3 + 2] = (Math.random() - 0.5) * bounds;
            speeds[i] = 0.3 + Math.random() * 0.5;
            offsets[i] = Math.random();
            sizes[i] = 1.1 + Math.random() * 2.4;
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
        geometry.setAttribute('aOffset', new THREE.BufferAttribute(offsets, 1));
        geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

        this.particles = new THREE.Points(geometry, this._particleMaterial(
            snowVertexShader, snowFragmentShader,
            {
                uTime: { value: 0 },
                uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
                uBounds: { value: bounds },
            }
        ));
        this.particles.material.blending = THREE.NormalBlending;
        this.particles.frustumCulled = false;
        this.scene.add(this.particles);
    }

    update(time, delta) {
        if (this.particles) {
            this.particles.material.uniforms.uTime.value = time;
            // Keep the weather volume around the camera so it never runs out
            this.particles.position.x = this.camera.position.x;
            this.particles.position.z = this.camera.position.z;
            this.particles.position.y = Math.max(0, this.camera.position.y - 12);
        }

        if (this.currentWeather === 'rain') {
            // Lightning: a short double flash every 8–18 seconds
            if (time > this._nextFlash) {
                this._flashTimer = 0;
                this._nextFlash = time + 8 + Math.random() * 10;
            }
            if (this._flashTimer >= 0) {
                this._flashTimer += delta;
                const t = this._flashTimer;
                let intensity = 0;
                if (t < 0.06) intensity = 1.0;
                else if (t < 0.12) intensity = 0.25;
                else if (t < 0.2) intensity = 0.9;
                else if (t < 0.35) intensity = 0.15;
                else this._flashTimer = -1;
                this.flashLight.intensity = intensity * 2.4;
            } else {
                this.flashLight.intensity = 0;
            }
        } else {
            this.flashLight.intensity = 0;
        }
    }

    clear() {
        if (this.particles) {
            this.scene.remove(this.particles);
            this.particles.geometry.dispose();
            this.particles.material.dispose();
            this.particles = null;
        }
        this.flashLight.intensity = 0;
        this._flashTimer = -1;
    }
}
