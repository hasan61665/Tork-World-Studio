import * as THREE from 'three';
import { getCloudTexture, getMoonTexture } from './textures.js';

// ============================================================
// Sky, sun, moon, clouds and stars.
// A hand-tuned atmospheric gradient replaces the analytic
// Preetham dome: it keeps rich colour at the shallow camera
// angles this diorama uses, and stays cheap.
// ============================================================

const DEG = Math.PI / 180;

function smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
}

const SKY_VERT = /* glsl */`
    varying vec3 vDir;
    void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const SKY_FRAG = /* glsl */`
    uniform vec3 uZenith;
    uniform vec3 uHorizon;
    uniform vec3 uSunColor;
    uniform vec3 uSunDir;
    uniform float uSunDisk;
    uniform float uHaze;
    uniform vec3 uCloudColor;
    uniform float uCloudCover;
    uniform float uTime;

    varying vec3 vDir;

    float skyHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = skyHash(i);
        float b = skyHash(i + vec2(1.0, 0.0));
        float c = skyHash(i + vec2(0.0, 1.0));
        float d = skyHash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float skyFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
            v += a * skyNoise(p);
            p = p * 2.02 + vec2(3.1, 1.7);
            a *= 0.5;
        }
        return v;
    }

    void main() {
        vec3 dir = normalize(vDir);
        float y = dir.y;

        float t = exp(-max(y, 0.0) * 4.6);
        vec3 col = mix(uZenith, uHorizon, t);

        // Thicker haze right at the horizon line
        float band = exp(-abs(y) * 9.0);
        col = mix(col, uHorizon, band * uHaze);

        // Volumetric-ish cloud layer projected on the dome
        vec2 cuv = dir.xz / max(dir.y, 0.09) * 0.55;
        cuv += vec2(uTime * 0.0025, uTime * 0.0012);
        float cloudBase = skyFbm(cuv * 1.15);
        float cloudDetail = skyFbm(cuv * 3.1 + 7.0);
        float cloudMask = smoothstep(0.47, 0.72, cloudBase * 0.75 + cloudDetail * 0.25);
        cloudMask *= smoothstep(0.015, 0.26, y);
        cloudMask *= uCloudCover;
        col = mix(col, uCloudColor, cloudMask);

        float sd = max(dot(dir, uSunDir), 0.0);
        col += uCloudColor * pow(sd, 12.0) * cloudMask * 0.35;
        float glow = pow(sd, 220.0) * 0.35 + pow(sd, 24.0) * 0.28 + pow(sd, 5.0) * 0.12;
        col += uSunColor * glow;

        // Sun disc — HDR so bloom can pick it up
        float disc = smoothstep(0.99955, 0.99982, sd);
        col += uSunColor * disc * uSunDisk;

        // Below the horizon: settle into a darker fog tone
        float below = smoothstep(0.0, -0.3, y);
        col = mix(col, uHorizon * 0.52, below);

        gl_FragColor = vec4(col, 1.0);
    }
`;

function mixColor(a, b, t) {
    return new THREE.Color().copy(a).lerp(b, t);
}

export class SkySystem {
    constructor(scene, renderer) {
        this.scene = scene;
        this.renderer = renderer;

        this.uniforms = {
            uZenith: { value: new THREE.Color(0x3d78b4) },
            uHorizon: { value: new THREE.Color(0xc9dbe6) },
            uSunColor: { value: new THREE.Color(0xfff0cc) },
            uSunDir: { value: new THREE.Vector3(0, 1, 0) },
            uSunDisk: { value: 6.0 },
            uHaze: { value: 0.55 },
            uCloudColor: { value: new THREE.Color(0xf2e6da) },
            uCloudCover: { value: 0.55 },
            uTime: { value: 0 },
        };

        const domeGeo = new THREE.SphereGeometry(4200, 32, 20);
        const domeMat = new THREE.ShaderMaterial({
            vertexShader: SKY_VERT,
            fragmentShader: SKY_FRAG,
            uniforms: this.uniforms,
            side: THREE.BackSide,
            depthWrite: false,
            fog: false,
            toneMapped: true,
        });
        this.sky = new THREE.Mesh(domeGeo, domeMat);
        this.sky.frustumCulled = false;
        this.sky.renderOrder = -10;
        scene.add(this.sky);

        this.sunDir = new THREE.Vector3(0, 1, 0);
        this.moonDir = new THREE.Vector3(0, -1, 0);

        // Moon sprite
        this.moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({
            map: getMoonTexture(),
            color: 0xe6eeff,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            depthTest: false,
            fog: false,
            toneMapped: true,
        }));
        this.moonSprite.scale.setScalar(230);
        this.moonSprite.renderOrder = -9;
        scene.add(this.moonSprite);

        // Clouds
        this.cloudGroup = new THREE.Group();
        this.clouds = [];
        for (let i = 0; i < 12; i++) {
            const mat = new THREE.SpriteMaterial({
                map: getCloudTexture(1 + (i % 5)),
                color: 0xffffff,
                transparent: true,
                depthWrite: false,
                depthTest: true,
                fog: false,
                opacity: 0.1 + Math.random() * 0.14,
            });
            const s = new THREE.Sprite(mat);
            const angle = Math.random() * Math.PI * 2;
            const radius = 900 + Math.random() * 1300;
            const height = 260 + Math.random() * 650;
            s.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
            const scale = 620 + Math.random() * 800;
            s.scale.set(scale, scale * 0.42, 1);
            s.userData = {
                baseOpacity: mat.opacity,
                drift: 0.5 + Math.random() * 1.1,
                phase: Math.random() * Math.PI * 2,
            };
            this.cloudGroup.add(s);
            this.clouds.push(s);
        }
        scene.add(this.cloudGroup);

        // Stars
        this.starField = this._createStars();
        scene.add(this.starField);

        this.fogColor = new THREE.Color(0xb9c8d2);
        this.scene.fog = new THREE.FogExp2(this.fogColor, 0.0045);

        this._tmp = new THREE.Color();
        this.state = this.computeState(12, 'clear');
    }

    _createStars() {
        const count = 4200;
        const positions = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const colors = new Float32Array(count * 3);
        const tmp = new THREE.Color();
        for (let i = 0; i < count; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(1 - Math.random() * 0.98);
            const r = 3000;
            positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 40;
            positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
            sizes[i] = 1.1 + Math.pow(Math.random(), 3) * 4.8;
            const warm = Math.random();
            tmp.setHSL(warm < 0.7 ? 0.58 : (warm < 0.88 ? 0.11 : 0.0),
                0.18 + Math.random() * 0.3,
                0.72 + Math.random() * 0.22);
            colors[i * 3] = tmp.r;
            colors[i * 3 + 1] = tmp.g;
            colors[i * 3 + 2] = tmp.b;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

        const mat = new THREE.ShaderMaterial({
            uniforms: {
                uOpacity: { value: 0 },
                uTime: { value: 0 },
                uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
            },
            vertexShader: /* glsl */`
                attribute float aSize;
                attribute vec3 aColor;
                uniform float uTime;
                uniform float uPixelRatio;
                varying vec3 vColor;
                varying float vTwinkle;
                void main() {
                    vec4 mv = modelViewMatrix * vec4(position, 1.0);
                    gl_Position = projectionMatrix * mv;
                    float tw = 0.72 + 0.28 * sin(uTime * (0.7 + aSize * 0.4) + position.x * 0.08 + position.z * 0.05);
                    vTwinkle = tw;
                    vColor = aColor;
                    gl_PointSize = aSize * uPixelRatio * tw * (300.0 / -mv.z);
                }
            `,
            fragmentShader: /* glsl */`
                uniform float uOpacity;
                varying vec3 vColor;
                varying float vTwinkle;
                void main() {
                    float d = length(gl_PointCoord - vec2(0.5));
                    if (d > 0.5) discard;
                    float a = pow(1.0 - d * 2.0, 1.6);
                    gl_FragColor = vec4(vColor, a * uOpacity * vTwinkle);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: true,
        });
        const points = new THREE.Points(geo, mat);
        points.frustumCulled = false;
        return points;
    }

    _palette(dayFactor, nightFactor, golden, weather) {
        const dayZenith = new THREE.Color(0x2e67a2);
        const dayHorizon = new THREE.Color(0xd2e1ea);
        const duskZenith = new THREE.Color(0x2b4d78);
        const duskHorizon = new THREE.Color(0xf3a363);
        const nightZenith = new THREE.Color(0x071021);
        const nightHorizon = new THREE.Color(0x16283d);

        let zenith = mixColor(nightZenith, dayZenith, dayFactor);
        let horizon = mixColor(nightHorizon, dayHorizon, dayFactor);
        const warm = golden * (1 - nightFactor * 0.55);
        zenith.lerp(duskZenith, warm * 0.65);
        horizon.lerp(duskHorizon, warm * 0.9);

        if (weather === 'rain') {
            zenith.lerp(new THREE.Color(0x3f4c57), 0.55);
            horizon.lerp(new THREE.Color(0x8b99a4), 0.6);
        } else if (weather === 'snow') {
            zenith.lerp(new THREE.Color(0x6c8196), 0.45);
            horizon.lerp(new THREE.Color(0xd8e3ec), 0.55);
        }

        const sun = new THREE.Color().setHSL(
            THREE.MathUtils.lerp(0.08, 0.105, dayFactor),
            0.55 - dayFactor * 0.3,
            0.58 + dayFactor * 0.3
        );
        const moon = new THREE.Color(0xbcd2f4);
        return { zenith, horizon, sun, moon };
    }

    computeState(time, weather) {
        const sunAngle = ((time - 6) / 24) * Math.PI * 2;
        const sinA = Math.sin(sunAngle);
        const cosA = Math.cos(sunAngle);
        const dir = new THREE.Vector3(
            cosA,
            sinA,
            0.58 * Math.sin(sunAngle * 0.5)
        ).normalize();
        this.sunDir.copy(dir);
        this.moonDir.copy(dir).multiplyScalar(-1);
        this.moonDir.y = Math.abs(this.moonDir.y) * 0.85 + 0.12;
        this.moonDir.normalize();

        const elev = dir.y;
        const dayFactor = smoothstep(-0.06, 0.28, elev);
        const nightFactor = 1 - smoothstep(-0.16, 0.06, elev);
        const twilight = smoothstep(-0.24, 0.02, elev) * (1 - smoothstep(0.02, 0.28, elev));
        const golden = Math.exp(-Math.pow((elev - 0.13) / 0.15, 2));
        const rainy = weather === 'rain';
        const snowy = weather === 'snow';

        const palette = this._palette(dayFactor, nightFactor, golden, weather);

        const fogColor = palette.horizon.clone();
        fogColor.lerp(new THREE.Color(0x8b9296), 0.28 * (1 - nightFactor));
        fogColor.lerp(new THREE.Color(0x26313c), nightFactor * 0.65);
        if (rainy) fogColor.lerp(new THREE.Color(0x59636c), 0.28);
        if (snowy) fogColor.lerp(new THREE.Color(0xcdd8e2), 0.4);

        return {
            time,
            weather,
            sunDir: dir,
            moonDir: this.moonDir,
            elevation: elev,
            dayFactor,
            nightFactor,
            twilight,
            golden,
            palette,
            sunIntensity: (0.35 + dayFactor * 4.6) * (rainy ? 0.32 : snowy ? 0.5 : 1),
            sunColor: palette.sun,
            ambientIntensity: 0.20 + dayFactor * 0.52 + nightFactor * 0.08,
            ambientColor: new THREE.Color().setHSL(
                0.60,
                THREE.MathUtils.lerp(0.35, 0.22, dayFactor),
                THREE.MathUtils.lerp(0.16, 0.5, dayFactor)
            ),
            hemiSky: palette.zenith.clone().lerp(palette.horizon, 0.3),
            hemiGround: new THREE.Color().setHSL(0.09, 0.3, 0.09 + dayFactor * 0.1),
            hemiIntensity: 0.16 + dayFactor * 0.55 + nightFactor * 0.05,
            fogColor,
            fogDensity: rainy ? 0.0052 : snowy ? 0.0048 : 0.00145 + twilight * 0.0012 + nightFactor * 0.0011,
            starsOpacity: nightFactor * (1 - rainy * 0.85) * (1 - snowy * 0.9),
            exposure: 0.52 + (1 - dayFactor) * 0.2 + golden * 0.05,
        };
    }

    update(time, weather, elapsed) {
        this.state = this.computeState(time, weather);
        const s = this.state;
        const p = s.palette;

        this.uniforms.uZenith.value.copy(p.zenith);
        this.uniforms.uHorizon.value.copy(p.horizon);
        this.uniforms.uSunColor.value.copy(p.sun);
        this.uniforms.uSunDir.value.copy(s.sunDir);
        this.uniforms.uHaze.value = 0.45 + s.twilight * 0.35 + (weather !== 'clear' ? 0.25 : 0);
        this.uniforms.uSunDisk.value = 5.5 * (1 - s.nightFactor);
        this.uniforms.uTime.value = elapsed;
        const cloudCover = weather === 'rain' ? 0.95 : weather === 'snow' ? 0.9 : 0.58 - s.nightFactor * 0.2;
        this.uniforms.uCloudCover.value = cloudCover;
        const cloudColor = p.horizon.clone().lerp(new THREE.Color(0xffffff), 0.68 + s.dayFactor * 0.15);
        if (weather === 'rain') cloudColor.lerp(new THREE.Color(0x3d464e), 0.72);
        if (weather === 'snow') cloudColor.lerp(new THREE.Color(0xb9c5d0), 0.6);
        cloudColor.lerp(new THREE.Color(0x1a2230), s.nightFactor * 0.55);
        this.uniforms.uCloudColor.value.copy(cloudColor);

        this.moonSprite.position.copy(this.moonDir).multiplyScalar(2600);
        this.moonSprite.material.opacity = s.nightFactor * (weather === 'rain' ? 0.08 : 0.8) * (weather === 'snow' ? 0.5 : 1);

        // Clouds
        const cloudTint = p.horizon.clone().lerp(new THREE.Color(0xffffff), 0.35 + s.dayFactor * 0.35);
        if (weather === 'rain') cloudTint.lerp(new THREE.Color(0x485159), 0.6);
        if (weather === 'snow') cloudTint.lerp(new THREE.Color(0xc7d2dc), 0.5);
        const opacityMult = weather === 'rain' ? 1.7 : weather === 'snow' ? 1.45 : 1.0;
        for (const c of this.clouds) {
            c.material.color.copy(cloudTint);
            c.material.opacity = c.userData.baseOpacity * opacityMult * (0.25 + s.dayFactor * 0.9);
            c.position.x += Math.sin(elapsed * 0.02 + c.userData.phase) * c.userData.drift * 0.015;
            c.position.z += Math.cos(elapsed * 0.017 + c.userData.phase) * c.userData.drift * 0.015;
        }

        this.starField.material.uniforms.uTime.value = elapsed;
        this.starField.material.uniforms.uOpacity.value = s.starsOpacity;

        // Match the scene fog to the horizon
        if (this.scene.fog) {
            this.scene.fog.color.copy(s.fogColor);
            this.scene.fog.density = s.fogDensity;
        }
        return s;
    }
}
