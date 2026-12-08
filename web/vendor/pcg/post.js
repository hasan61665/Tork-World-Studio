import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Cinematic grade: subtle chromatic aberration, vignette, film grain
// and a soft teal/amber split-tone. Runs before OutputPass (linear space).
const GradeShader = {
    uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uNight: { value: 0 },
        uVignette: { value: 0.32 },
        uGrain: { value: 0.028 },
        uAberration: { value: 0.0009 },
        uSaturation: { value: 1.15 },
        uContrast: { value: 1.075 },
        uWarm: { value: 0.0 },
        uEnabled: { value: 1.0 },
    },
    vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uNight;
        uniform float uVignette;
        uniform float uGrain;
        uniform float uAberration;
        uniform float uSaturation;
        uniform float uContrast;
        uniform float uWarm;
        uniform float uEnabled;
        varying vec2 vUv;

        float hash(vec2 p) {
            return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
            vec2 uv = vUv;
            vec2 centered = uv - 0.5;
            float r2 = dot(centered, centered);

            // Radial chromatic aberration, strongest at the edges
            float ab = uAberration * (0.35 + r2 * 2.2);
            vec3 col;
            col.r = texture2D(tDiffuse, uv + centered * ab).r;
            col.g = texture2D(tDiffuse, uv).g;
            col.b = texture2D(tDiffuse, uv - centered * ab).b;

            if (uEnabled < 0.5) {
                gl_FragColor = vec4(col, 1.0);
                return;
            }

            // Contrast + saturation
            float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            col = mix(vec3(luma), col, uSaturation);
            col = (col - 0.5) * uContrast + 0.5;

            // Gentle split-tone: warm highlights, cool shadows
            vec3 shadowTint = vec3(0.92, 0.98, 1.08);
            vec3 highTint = vec3(1.04, 1.0, 0.95 + uWarm * 0.03);
            col *= mix(shadowTint, highTint, smoothstep(0.1, 0.75, luma));

            // Night: lift the blacks slightly, cool blue
            col += vec3(0.004, 0.006, 0.012) * uNight;

            // Vignette
            float vig = smoothstep(0.92, 0.24, r2 * 1.6);
            col *= mix(1.0, vig, uVignette);

            // Film grain
            float grain = hash(uv * 900.0 + fract(uTime) * 91.0) - 0.5;
            col += grain * uGrain * (0.55 + 0.45 * (1.0 - luma));

            gl_FragColor = vec4(max(col, 0.0), 1.0);
        }
    `,
};

export class PostFX {
    constructor(renderer, scene, camera, quality = 'high') {
        this.renderer = renderer;
        this.scene = scene;
        this.camera = camera;
        this.quality = quality;

        const size = renderer.getSize(new THREE.Vector2());
        const rt = new THREE.WebGLRenderTarget(size.x, size.y, {
            type: THREE.HalfFloatType,
            samples: renderer.capabilities.isWebGL2 ? 2 : 0,
        });
        this.composer = new EffectComposer(renderer, rt);
        this.composer.renderTarget2.samples = renderer.capabilities.isWebGL2 ? 2 : 0;

        this.renderPass = new RenderPass(scene, camera);
        this.composer.addPass(this.renderPass);

        this.bloom = new UnrealBloomPass(
            new THREE.Vector2(size.x, size.y),
            0.55, // strength
            0.62, // radius
            0.82  // threshold
        );
        this.composer.addPass(this.bloom);

        this.grade = new ShaderPass(GradeShader);
        this.composer.addPass(this.grade);

        this.output = new OutputPass();
        this.composer.addPass(this.output);

        this.setQuality(quality);
    }

    setQuality(quality) {
        this.quality = quality;
        this.bloom.enabled = quality !== 'low';
        this.grade.enabled = quality !== 'low';
        if (quality === 'medium') {
            this.composer.renderTarget1.samples = 0;
            this.composer.renderTarget2.samples = 0;
        } else {
            const samples = this.renderer.capabilities.isWebGL2 ? 2 : 0;
            this.composer.renderTarget1.samples = samples;
            this.composer.renderTarget2.samples = samples;
        }
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.composer.setSize(window.innerWidth, window.innerHeight);
    }

    setNight(factor, isWet = false) {
        this.bloom.strength = THREE.MathUtils.lerp(0.2, 0.72, factor);
        this.bloom.threshold = THREE.MathUtils.lerp(1.05, 0.5, factor);
        this.bloom.radius = 0.55;
        this.bloom.enabled = this.quality !== 'low';
        if (isWet) {
            this.bloom.strength *= 1.15;
            this.bloom.threshold *= 0.92;
        }
        this.grade.uniforms.uNight.value = factor;
        this.grade.uniforms.uGrain.value = this.quality === 'high' ? 0.026 : 0.016;
        this.grade.uniforms.uVignette.value = 0.26 + factor * 0.14;
        this.grade.uniforms.uAberration.value = 0.00055 + factor * 0.0003;
    }

    setEnabled(on) {
        this.composer.passes.forEach(p => { p.enabled = on; });
        if (on) {
            this.bloom.enabled = this.quality !== 'low';
            this.grade.enabled = this.quality !== 'low';
        }
    }

    setSize(w, h) {
        this.composer.setPixelRatio(this.renderer.getPixelRatio());
        this.composer.setSize(w, h);
    }

    render(dt, time) {
        this.grade.uniforms.uTime.value = time;
        this.composer.render(dt);
    }
}
