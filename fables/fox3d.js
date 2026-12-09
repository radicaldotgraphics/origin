/* The fox as a 3D model (art/fox.glb, a CC0 Meshy model, simplified to ~27k
   triangles with 1K WebP textures). Like the mask, it renders offscreen with
   three.js and is drawn into the 2D scene at its plane. It has no rig, so it
   moves as a whole: breathing, a lean toward the pointer, a turn toward the
   mask, a bob when it walks. If it fails to load, the painted fox is drawn. */

// Fox units: height 1, feet at y = 0. The render covers this box.
export const FOX_BOX = { x0: -0.72, x1: 0.72, y0: -1.08, y1: 0.06 };

let ready = false;
let THREE, renderer, scene, camera, pivot, key, hemi, rim, w = 0, h = 0;
let yaw = 0.8, lean = 0;
let U = null;          // shader uniforms for the head and tail
let headYaw = 0;
let lit = false;      // first scene light snaps; later ones ease
let blinkAt = 3 + Math.random() * 2;   // seconds; then every 5–7s
let blinkForce = -1;                    // debug: aislop.blink(0..1), -1 = off
export function foxBlink(v) { blinkForce = v; }

// Head and tail without a rig: the vertex shader bends the mesh with soft
// weights. Positions are normalised by the fox's height (n.y 0 = feet,
// 1 = ear tips; x/z centred on the bounding box). The head is everything above
// the neck; the tail is the low ring that curls round the body, and it sways
// around the body's axis so it wraps and unwraps.
const BEND = /* glsl */ `
uniform vec4 uNorm;   // centre x, min y, centre z, height
uniform vec3 uHead;   // yaw, pitch, roll
uniform float uTail;  // sway angle
varying vec3 vFxN;    // rest-pose position, normalised (for the eyelids)
mat3 fxRotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 fxRotX(float a) { float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
mat3 fxRotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0., -s, c, 0., 0., 0., 1.); }
vec3 fxNorm(vec3 p) { return vec3(p.x - uNorm.x, p.y - uNorm.y, p.z - uNorm.z) / uNorm.w; }
float fxHeadW(vec3 n) { return smoothstep(0.5, 0.64, n.y); }
float fxTailW(vec3 n) {
    float e = length(vec2((n.x + 0.06) / 0.28, (n.z + 0.1) / 0.24));
    return (1. - smoothstep(0.22, 0.34, n.y)) * smoothstep(0.9, 1.25, e) * smoothstep(0.9, 1.6, e + 0.4);
}
`;

function bend(mat) {
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\n' + BEND)
            .replace('#include <beginnormal_vertex>', `
                vec3 fxN = fxNorm(position);
                vFxN = fxN;
                float fxH = fxHeadW(fxN), fxT = fxTailW(fxN);
                mat3 fxRH = fxRotY(uHead.x * fxH) * fxRotX(uHead.y * fxH) * fxRotZ(uHead.z * fxH);
                mat3 fxRT = fxRotY(uTail * fxT);
                vec3 objectNormal = fxRT * fxRH * vec3(normal);`)
            .replace('#include <begin_vertex>', `
                vec3 fxPH = vec3(uNorm.x - 0.15 * uNorm.w, uNorm.y + 0.55 * uNorm.w, uNorm.z - 0.02 * uNorm.w);
                vec3 fxPT = vec3(uNorm.x - 0.06 * uNorm.w, 0., uNorm.z - 0.1 * uNorm.w);
                vec3 transformed = fxPH + fxRH * (position - fxPH);
                transformed = fxPT + fxRT * (transformed - fxPT);`);
        // blink: a fur-coloured lid sweeps down over each painted eye
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uBlink;
                uniform vec2 uGaze;     // where the eyes look, -1..1 across the eye
                uniform float uTime, uSheen;
                uniform vec3 uSheenKey, uSheenRim;
                varying vec3 vFxN;
                float fxHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
                // the lid covers the eyeball only: a tight ellipse, crisp edge
                float fxInside(vec3 n, vec3 c) {
                    vec2 d = vec2((n.x - c.x) / 0.021, (n.y - c.y) / 0.013);
                    return (1. - smoothstep(0.9, 1.0, length(d))) * (1. - smoothstep(0.04, 0.06, abs(n.z - c.z)));
                }
                float fxLid(vec3 n, vec3 c) {
                    float edge = 1. - 2. * uBlink;              // lid edge, from top (1) to bottom (-1)
                    float dy = (n.y - c.y) / 0.013;
                    return fxInside(n, c) * smoothstep(edge - 0.06, edge + 0.06, dy);
                }
                // the eyeball, separate from the painted face: inside the almond the
                // painted eye is replaced by an amber iris and pupil that slide with
                // uGaze; the upper-lid shadow and the catchlight stay put, so it reads
                // as a wet eye turning in its socket
                vec3 fxEyeBall(vec3 base, vec3 n, vec3 c) {
                    float m = fxInside(n, c);
                    if (m <= 0.) return base;
                    vec2 d = vec2((n.x - c.x) / 0.021, (n.y - c.y) / 0.013);
                    vec2 q = (d - uGaze * vec2(0.46, 0.34)) * vec2(1., 0.62);   // round, in eye half-widths
                    float r = length(q);
                    vec3 eye = mix(vec3(0.9, 0.5, 0.1), vec3(0.42, 0.17, 0.03), smoothstep(0.08, 0.6, r));
                    eye = mix(eye, vec3(0.05, 0.02, 0.006), smoothstep(0.52, 0.68, r));   // dark rim of the iris
                    eye = mix(eye, vec3(0.012, 0.006, 0.004), 1. - smoothstep(0.19, 0.24, r)); // pupil
                    eye *= mix(0.45, 1., smoothstep(0.95, 0.1, d.y));                    // the lid's shadow
                    float fxCl = 1. - smoothstep(0.07, 0.13, length((d - vec2(0.28, 0.34)) * vec2(1., 0.62)));
                    eye = mix(eye, vec3(1., 0.94, 0.82), fxCl * 0.9);                   // catchlight
                    return mix(base, eye, m);
                }
                // a thin dark lash line along the lid's moving edge
                float fxLash(vec3 n, vec3 c) {
                    float edge = 1. - 2. * uBlink;
                    float dy = (n.y - c.y) / 0.013;
                    return fxInside(n, c) * (1. - smoothstep(0.0, 0.16, abs(dy - edge)));
                }`)
            .replace('#include <map_fragment>', `#include <map_fragment>
                vec3 fxEyeL = vec3(-0.229, 0.784, 0.18), fxEyeR = vec3(-0.116, 0.784, 0.154);
                diffuseColor.rgb = fxEyeBall(diffuseColor.rgb, vFxN, fxEyeL);
                diffuseColor.rgb = fxEyeBall(diffuseColor.rgb, vFxN, fxEyeR);
                float fxOn = step(0.001, uBlink);
                float fxL = max(fxLid(vFxN, fxEyeL), fxLid(vFxN, fxEyeR));
                float fxK = max(fxLash(vFxN, fxEyeL), fxLash(vFxN, fxEyeR));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.1, 0.04), fxL * fxOn);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.03, 0.02), fxK * fxOn);`)
            // glitter: a sparse scatter of specks in the fur, each catching the
            // light on its own beat and only when it faces the camera
            .replace('#include <opaque_fragment>', `
                vec3 fxCell = floor(vFxN * 70.);
                float fxR = fxHash(fxCell);
                float fxTw = pow(max(0., sin(uTime * (1.5 + fxR * 2.5) + fxR * 60.)), 12.);
                float fxFace = smoothstep(0.35, 0.9, abs(dot(normalize(normal), vec3(0., 0., 1.))));
                float fxDot = 1. - smoothstep(0.08, 0.38, length(fract(vFxN * 70.) - 0.5));
                outgoingLight += uSheenKey * step(0.99, fxR) * fxTw * fxFace * fxDot * 2.0;
                // reflective layer: the fur's edges pick up the room's light,
                // the warm key on the lit side and the backdrop's cool fill on
                // the other, plus a faint wash of both across the whole coat
                vec3 fxNv = normalize(normal);
                float fxFr = pow(1. - clamp(abs(dot(fxNv, normalize(-vViewPosition))), 0., 1.), 2.6);
                vec3 fxSheen = mix(uSheenRim, uSheenKey, smoothstep(-0.5, 0.5, fxNv.x * 0.8 + fxNv.y * 0.4));
                outgoingLight += fxSheen * (fxFr * 0.45 + 0.025) * uSheen;
                #include <opaque_fragment>`);
    };
    mat.needsUpdate = true;
}

// A slight roughness: the painted fur strokes in the colour texture become a
// fine bump map, so the coat has a little grain under the light, and the
// metalness comes down a touch so it reads less glossy.
function furGrain(mat) {
    const img = mat.map?.image;
    if (!img) return;
    const w = img.width, h = img.height, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.filter = 'grayscale(1) contrast(1.4)';
    g.drawImage(img, 0, 0, w, h);
    const t = new THREE.CanvasTexture(c);
    t.flipY = mat.map.flipY; t.channel = mat.map.channel;
    t.wrapS = mat.map.wrapS; t.wrapT = mat.map.wrapT;
    mat.bumpMap = t; mat.bumpScale = 0.35;
    mat.metalness = 0.85;
    mat.needsUpdate = true;
}

export function foxReady() { return ready; }

export async function loadFox(url) {
    try {
        THREE = await import('three');
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        // the model is meshopt-compressed (gltf-transform meshopt), so the loader needs the decoder
        const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
        const model = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene;
        model.traverse((m) => {
            if (!m.isMesh) return;
            m.geometry.computeBoundingBox();
            const bb = m.geometry.boundingBox;
            const H = bb.max.y - bb.min.y;
            U = { uNorm: { value: new THREE.Vector4((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2, H) },
                  uHead: { value: new THREE.Vector3() }, uGaze: { value: new THREE.Vector2() }, uTail: { value: 0 }, uBlink: { value: 0 }, uTime: { value: 0 },
                  uSheen: { value: 1 }, uSheenKey: { value: new THREE.Color('#ffd49a') }, uSheenRim: { value: new THREE.Color('#7fc7c4') } };
            m.frustumCulled = false;
            furGrain(m.material);
            bend(m.material);
        });

        // feet on the floor, height 1
        const box = new THREE.Box3().setFromObject(model);
        const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
        model.position.set(-c.x, -box.min.y, -c.z);
        const fit = new THREE.Group();
        fit.scale.setScalar(1 / s.y);
        fit.add(model);
        pivot = new THREE.Group();
        pivot.add(fit);

        scene = new THREE.Scene();
        scene.add(pivot);
        hemi = new THREE.HemisphereLight('#bcd6d4', '#2a1d12', 1.1);
        scene.add(hemi);
        key = new THREE.DirectionalLight('#ffd49a', 2.6);
        key.position.set(2, 2.5, 3);
        rim = new THREE.DirectionalLight('#7fc7c4', 1.6);
        rim.position.set(-2.5, 1, -2);
        scene.add(key, rim);

        const b = FOX_BOX;
        camera = new THREE.OrthographicCamera(b.x0, b.x1, -b.y0, -b.y1, 0.1, 20);
        camera.position.set(0, 0, 5);

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.setClearColor(0x000000, 0);
        ready = true;
    } catch (err) {
        console.warn('3D fox unavailable, using the painted one', err);
    }
}

/** o: { face: target yaw, walk, px, py, pixels (height on screen), dim, main } */
export function renderFox(t, o) {
    const b = FOX_BOX;
    const ph = Math.min(1024, Math.max(96, Math.round(o.pixels / 32) * 32));
    const pw = Math.round(ph * (b.x1 - b.x0) / (b.y1 - b.y0));
    if (ph !== h) { renderer.setSize(pw, ph, false); w = pw; h = ph; }

    if (o.main) {
        yaw += (o.face + o.px * 0.25 - yaw) * 0.05;
        lean += (o.py * 0.06 - lean) * 0.05;
    }
    const step = o.walk ? Math.abs(Math.sin(t * 5)) * 0.025 : 0;
    pivot.rotation.set(lean, yaw, o.walk ? Math.sin(t * 5) * 0.03 : 0);
    pivot.position.y = step;
    pivot.scale.set(1, 1 + Math.sin(t * 1.6) * 0.008, 1);   // breathing

    // the head looks about (and toward the pointer), tilts when curious;
    // the tail sways, quicker on the walk
    if (o.main) headYaw += (o.px * 0.35 + Math.sin(t * 0.41) * 0.18 - headYaw) * 0.05;
    U.uHead.value.set(headYaw, Math.sin(t * 0.53) * 0.05 + o.py * 0.08, Math.sin(t * 0.29) * 0.09 + (o.listen || 0) * 0.12);
    // the eyes go to the pointer well ahead of the head
    const gz = U.uGaze.value;
    // (the raw pointer, not the eased one the head and parallax use)
    const ex = o.mx ?? o.px, ey = o.my ?? o.py;
    gz.x += (Math.max(-1, Math.min(1, ex * 1.4)) - gz.x) * 0.35;
    gz.y += (Math.max(-1, Math.min(1, -ey * 1.4)) - gz.y) * 0.35;
    // blink every 5–7 seconds, at random; a blink takes about 0.11s
    if (t > blinkAt + 0.11) blinkAt = t + 5 + Math.random() * 2;
    const bt = (t - blinkAt) / 0.11;
    U.uBlink.value = blinkForce >= 0 ? blinkForce : bt > 0 && bt < 1 ? Math.sin(bt * Math.PI) : 0;
    U.uTail.value = o.walk ? Math.sin(t * 4) * 0.22 : Math.sin(t * 1.1) * 0.16 + Math.sin(t * 0.37) * 0.07;
    U.uTime.value = t;
    // scene light, sampled from the backdrop by aislop.js: the lights and the
    // fur's sheen drift toward it (same colours as the mask)
    if (o.light) {
        const k = lit ? (o.main ? 0.05 : 0) : 1;
        const c = (v) => new THREE.Color().setRGB(v[0], v[1], v[2], THREE.SRGBColorSpace);
        hemi.color.lerp(c(o.light.sky), k); hemi.groundColor.lerp(c(o.light.ground), k);
        key.color.lerp(c(o.light.key), k); rim.color.lerp(c(o.light.rim), k);
        U.uSheenKey.value.lerp(c(o.light.key), k); U.uSheenRim.value.lerp(c(o.light.rim), k);
        lit = true;
    }
    key.intensity = 2.6 * (1 - o.dim * 0.5);

    renderer.render(scene, camera);
    return renderer.domElement;
}

/** Debug: where on the fox (normalised, as the shader sees it) a point of the
    front-on render lands. u, v are 0..1 across the render canvas. */
export function foxPick(u, v) {
    const b = FOX_BOX;
    pivot.rotation.set(0, 0, 0); pivot.position.y = 0; pivot.scale.set(1, 1, 1);
    pivot.updateMatrixWorld(true);
    const x = b.x0 + u * (b.x1 - b.x0), y = -(b.y0 + v * (b.y1 - b.y0));
    const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
    let hitP = null;
    scene.traverse((m) => { if (m.isMesh && !hitP) { const h = ray.intersectObject(m, false)[0]; if (h) hitP = m.worldToLocal(h.point.clone()); } });
    if (!hitP) return null;
    const n = U.uNorm.value;
    return [(hitP.x - n.x) / n.w, (hitP.y - n.y) / n.w, (hitP.z - n.z) / n.w].map((v) => +v.toFixed(3));
}
