/**
 * Procedural Three.js 3D Diorama for EWS Banjir.
 * Matches:
 *  - Image 1: Cutaway river + concrete pad diorama, wide-spaced Sensor Pole (Tiang 1)
 *             and Control System Pole (Tiang 2), ESP-NOW radio arcs, dual-horn siren,
 *             strobe beacon, and power outlet/adapter.
 *  - Image 2: Waterproof black JSN-SR04T probe with chrome retaining clips + cable + blue PCB.
 *  - Image 3: Vertical white mini float switch with C-clip, 2 hex nuts, red O-ring & yellow cable.
 * Light warm studio theme only, zero external 3D models.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
    createGrassTexture,
    createEarthTexture,
    createConcreteTexture,
    createWaterNormalTexture,
    createRiverRulerTexture,
    createJsnPcbTexture,
    createEsp32CamTexture,
    createEsp32DevKitTexture,
    createBattery18650Texture,
    createPirPcbTexture,
    createPirFresnelTexture,
} from './textures.js';
import { THRESHOLDS, SECURITY_THRESHOLDS } from './physics.js';

// Shared diorama dimensions (1 unit ≈ 1.5 cm visually)
const DIORAMA_DEPTH = 29;
const HALF_DEPTH = DIORAMA_DEPTH / 2;
const PAD_TOP_Y = 10.5;
const GROUND_TOP_Y = 10.0;
const RIVER_BED_Y = 2.2;
const PROBE_X = -22.5;
const ARM_Y = 18.8;
const PROBE_Y = 17.4;
const POLE1_X = 0.5; // Sensor Node pole
const POLE2_X = 26.5; // Control System & Actuator pole (wide 26-unit separation!)
const BOX_Z = 2.7; // Mounted in front of poles (+Z) so poles NEVER pass through interior!
const BOX1_Y = 27.5;
const BOX2_Y = 27.2;
const SIREN_Y = 39.2;
const STROBE_Y = 46.8;
const ESP_NOW_Y = 27.3;
const FLOAT_X = -15.8;
const FLOAT_Z = 5.4;

// Riverbank profile X bounds for smooth cutaway cross-section
const BANK_LEFT_RIM_X = -34.2;
const BANK_LEFT_TOE_X = -31.0;
const BANK_RIGHT_TOE_X = -13.6;
const BANK_RIGHT_RIM_X = -10.2;

export function waterYFromDistanceCm(cm) {
    const clamped = Math.max(THRESHOLDS.minDistanceCm, Math.min(THRESHOLDS.maxDistanceCm, cm));
    // Linear map: 90 cm -> 3.2, 50 cm -> 7.0, 30 cm -> 8.9, 20 cm -> 9.85, 15 cm -> 10.3
    return 3.2 + ((90 - clamped) / 75) * 7.1;
}

function riverLeftXAt(y) {
    const t = Math.max(0, Math.min(1, (y - RIVER_BED_Y) / (GROUND_TOP_Y - RIVER_BED_Y)));
    return BANK_LEFT_TOE_X + (BANK_LEFT_RIM_X - BANK_LEFT_TOE_X) * t;
}

function riverRightXAt(y) {
    const t = Math.max(0, Math.min(1, (y - RIVER_BED_Y) / (GROUND_TOP_Y - RIVER_BED_Y)));
    return BANK_RIGHT_TOE_X + (BANK_RIGHT_RIM_X - BANK_RIGHT_TOE_X) * t;
}

export const CAMERA_PRESETS = {
    overview: {
        // Generous framing so left ruler (20/30/50 cm), Tiang 2 strobe dome + label, and concrete base clear the dock
        position: [3.5, 36.5, 130.0],
        target: [0.0, 21.0, 0],
    },
    jsn: {
        position: [-18.0, 20.5, 18.0],
        target: [PROBE_X + 1.5, PROBE_Y - 0.5, 0],
    },
    float: {
        position: [-14.0, 10.4, 20.5],
        target: [FLOAT_X, 7.5, FLOAT_Z],
    },
    box: {
        position: [1.4, 28.5, 17.5],
        target: [POLE1_X - 0.1, BOX1_Y + 0.1, BOX_Z],
    },
    actuator: {
        position: [28.0, 35.5, 90.0],
        target: [POLE2_X + 2.0, 30.5, 0.8],
    },
    security: {
        position: [-4.8, 25.0, 24.5],
        target: [POLE1_X - 0.3, 24.0, BOX_Z + 1.0],
    },
};

export const CALLOUT_ANCHORS = [
    { id: 'jsn', label: 'Sensor JSN-SR04T', sub: 'Probe Waterproof', pos: [PROBE_X, PROBE_Y + 0.4, 0] },
    { id: 'float', label: 'Float Switch', sub: 'Batas AWAS 30 cm', pos: [-15.8, 10.2, 5.4] },
    {
        id: 'box1',
        label: 'ESP32-CAM & 2× 18650',
        sub: 'Node Sensor + PCB JSN',
        pos: [POLE1_X, BOX1_Y + 1.5, BOX_Z + 2.2],
    },
    {
        id: 'cam',
        label: 'Jendela ESP32-CAM',
        sub: 'Foto Sungai (OV2640)',
        pos: [POLE1_X - 3.15, BOX1_Y + 2.2, BOX_Z + 0.65],
    },
    {
        id: 'pir',
        label: 'Sensor PIR HC-SR501',
        sub: 'Panel-Mount (PCB di Box)',
        pos: [POLE1_X - 1.35, BOX1_Y - 3.1, BOX_Z + 2.4],
    },
    {
        id: 'tamper',
        label: 'Tamper Switch (NC)',
        sub: 'Anti-Bongkar Box 1 & 2',
        pos: [POLE1_X - 2.35, BOX1_Y + 2.7, BOX_Z + 1.8],
    },
    {
        id: 'buzzer',
        label: 'Buzzer Lokal',
        sub: 'Flush Port Bawah Box',
        pos: [POLE1_X + 1.45, BOX1_Y - 4.2, BOX_Z + 0.5],
    },
    {
        id: 'espnow',
        label: 'Komunikasi ESP-NOW',
        sub: 'Nirkabel Lokal (< 10 ms)',
        pos: [13.5, ESP_NOW_Y + 3.2, BOX_Z],
    },
    {
        id: 'box2',
        label: 'Control System (ESP32)',
        sub: 'Gateway & Alarm Lokal',
        pos: [POLE2_X, BOX2_Y + 0.8, BOX_Z + 2.2],
    },
    { id: 'siren', label: 'Sirine Dual-Horn', sub: 'Peringatan Audio', pos: [POLE2_X, SIREN_Y + 0.6, 0] },
    {
        id: 'strobe',
        label: 'Lampu Strobo',
        sub: 'Ramah Disabilitas',
        pos: [POLE2_X, STROBE_Y + 4.8, 0],
    },
    {
        id: 'power',
        label: 'Stopkontak & Adaptor',
        sub: 'Catu Daya Posko',
        pos: [34.5, 13.0, -1.2],
    },
];

function makeGlowTexture(innerRgba, midRgba) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.45, midRgba);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function makeWireTube(points, radius, material, tubularSegments = 48) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 10, false);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    return mesh;
}

function buildHornGeometry() {
    const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.48, 0.0),
        new THREE.Vector2(0.55, 0.55),
        new THREE.Vector2(0.85, 1.35),
        new THREE.Vector2(1.45, 2.25),
        new THREE.Vector2(2.05, 2.85),
        new THREE.Vector2(2.12, 2.95),
        new THREE.Vector2(1.94, 2.98),
        new THREE.Vector2(1.28, 2.2),
        new THREE.Vector2(0.68, 1.25),
        new THREE.Vector2(0.32, 0.35),
    ];
    return new THREE.LatheGeometry(pts, 32);
}

/**
 * Computes camera position adapted for portrait/narrow aspect ratios so the full diorama
 * stays visible horizontally on mobile (e.g. 390x844).
 */
function adaptPresetPosition(preset) {
    const basePos = new THREE.Vector3(...preset.position);
    const target = new THREE.Vector3(...preset.target);
    const aspect = cameraAspect();
    if (aspect < 1.25) {
        const offset = basePos.clone().sub(target);
        const factor = Math.min(2.55, 1.35 / Math.max(0.42, aspect));
        offset.multiplyScalar(factor);
        if (aspect < 0.85) {
            target.y -= 5.2;
        }
        return { pos: target.clone().add(offset), target };
    }
    return { pos: basePos, target };
}

let activeAspect = 16 / 9;
function cameraAspect() {
    return activeAspect;
}

export function createDioramaScene(canvas) {
    const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();

    // Soft studio IBL reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.58;

    const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 500);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.minDistance = 8;
    controls.maxDistance = 280;
    controls.maxPolarAngle = Math.PI * 0.495; // stay above studio floor
    controls.screenSpacePanning = true;

    // 3-point warm bright studio lighting (matching Image 1)
    const hemi = new THREE.HemisphereLight('#fffdf9', '#d8cec0', 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fff6ea', 2.05);
    keyLight.position.set(-28, 76, 54);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 190;
    keyLight.shadow.camera.left = -54;
    keyLight.shadow.camera.right = 54;
    keyLight.shadow.camera.top = 64;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#e3eeff', 0.72);
    fillLight.position.set(44, 34, 24);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#fffaf2', 0.6);
    rimLight.position.set(10, 38, -42);
    scene.add(rimLight);

    // Subtle shadow-catching studio floor
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(320, 320),
        new THREE.ShadowMaterial({ opacity: 0.14 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    scene.add(floor);

    // Shared materials & textures
    const grassTex = createGrassTexture();
    const earthTex = createEarthTexture();
    const concreteTex = createConcreteTexture(46.0, DIORAMA_DEPTH - 2.0, 14.5);
    const waterNormalTex = createWaterNormalTexture();
    const jsnPcbTex = createJsnPcbTexture();
    const esp32CamTex = createEsp32CamTexture();
    const esp32DevKitTex = createEsp32DevKitTexture();
    const batteryTex = createBattery18650Texture();
    const pirPcbTex = createPirPcbTexture();
    const pirFresnelTex = createPirFresnelTexture();

    const poleMat = new THREE.MeshStandardMaterial({
        color: '#d4d8dc',
        metalness: 0.42,
        roughness: 0.34,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
        color: '#343b46',
        metalness: 0.6,
        roughness: 0.36,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
        color: '#d8dee6',
        metalness: 0.9,
        roughness: 0.18,
    });
    const enclosureMat = new THREE.MeshStandardMaterial({
        color: '#efede8',
        metalness: 0.04,
        roughness: 0.42,
    });
    const enclosureInnerMat = new THREE.MeshStandardMaterial({
        color: '#dedcd6',
        metalness: 0.02,
        roughness: 0.72,
    });
    const blackCableMat = new THREE.MeshStandardMaterial({
        color: '#1b1f26',
        roughness: 0.55,
        metalness: 0.08,
    });
    const yellowCableMat = new THREE.MeshStandardMaterial({
        color: '#eab308',
        roughness: 0.44,
        metalness: 0.04,
    });

    // =========================================================================
    // 1. DIORAMA BASE, RIVER CHANNEL & CONCRETE PAD (Image 1)
    // =========================================================================
    const earthShape = new THREE.Shape();
    earthShape.moveTo(-38, 0);
    earthShape.lineTo(38, 0);
    earthShape.lineTo(38, GROUND_TOP_Y);
    earthShape.lineTo(BANK_RIGHT_RIM_X, GROUND_TOP_Y);
    earthShape.lineTo(BANK_RIGHT_TOE_X, RIVER_BED_Y);
    earthShape.lineTo(BANK_LEFT_TOE_X, RIVER_BED_Y);
    earthShape.lineTo(BANK_LEFT_RIM_X, GROUND_TOP_Y);
    earthShape.lineTo(-38, GROUND_TOP_Y);
    earthShape.closePath();

    const earthGeo = new THREE.ExtrudeGeometry(earthShape, {
        depth: DIORAMA_DEPTH,
        bevelEnabled: false,
    });
    earthGeo.translate(0, 0, -HALF_DEPTH);

    // Normalize UVs cleanly across the cutaway earth block
    {
        const pos = earthGeo.attributes.position;
        const uv = earthGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
            uv.setXY(i, (pos.getX(i) + 38) / 76, pos.getY(i) / GROUND_TOP_Y);
        }
        uv.needsUpdate = true;
    }

    const earthMesh = new THREE.Mesh(
        earthGeo,
        new THREE.MeshStandardMaterial({
            map: earthTex,
            roughness: 0.96,
            metalness: 0.0,
        })
    );
    earthMesh.castShadow = true;
    earthMesh.receiveShadow = true;
    scene.add(earthMesh);

    // Flush extruded grass cap hugging BOTH top rims & BOTH sloped riverbanks with ZERO gap
    const grassMat = new THREE.MeshStandardMaterial({
        map: grassTex,
        roughness: 0.9,
        metalness: 0.0,
    });

    function buildGrassRibbon(points) {
        const shape = new THREE.Shape();
        const t = 0.48;
        shape.moveTo(points[0][0], points[0][1] - 0.14);
        for (let i = 1; i < points.length; i++) {
            shape.lineTo(points[i][0], points[i][1] - 0.14);
        }
        for (let i = points.length - 1; i >= 0; i--) {
            shape.lineTo(points[i][0], points[i][1] + t);
        }
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, {
            depth: DIORAMA_DEPTH + 0.04,
            bevelEnabled: false,
        });
        geo.translate(0, 0, -(HALF_DEPTH + 0.02));
        const pos = geo.attributes.position;
        const uv = geo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
            uv.setXY(i, (pos.getX(i) + 38) / 14, (pos.getZ(i) + HALF_DEPTH) / 14);
        }
        uv.needsUpdate = true;
        const mesh = new THREE.Mesh(geo, grassMat);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        return mesh;
    }

    // Left bank rim + flush left slope down into river toe
    scene.add(
        buildGrassRibbon([
            [-38.02, GROUND_TOP_Y],
            [BANK_LEFT_RIM_X, GROUND_TOP_Y],
            [BANK_LEFT_TOE_X, RIVER_BED_Y + 0.18],
        ])
    );
    // Right bank slope up from toe + flat right grassy shoulder under pad edge
    scene.add(
        buildGrassRibbon([
            [BANK_RIGHT_TOE_X, RIVER_BED_Y + 0.18],
            [BANK_RIGHT_RIM_X, GROUND_TOP_Y],
            [-7.6, GROUND_TOP_Y],
        ])
    );

    // Thin mossy grass border strip on the far front/back edge of concrete pad
    const concreteMarginFront = new THREE.Mesh(
        new THREE.BoxGeometry(46.2, 0.48, 1.35),
        grassMat
    );
    concreteMarginFront.position.set(14.9, GROUND_TOP_Y + 0.08, HALF_DEPTH - 0.62);
    concreteMarginFront.receiveShadow = true;
    scene.add(concreteMarginFront);

    const concreteMarginBack = concreteMarginFront.clone();
    concreteMarginBack.position.z = -(HALF_DEPTH - 0.62);
    scene.add(concreteMarginBack);

    // Wide concrete pad (X = -8.5 to +37.5, width = 46) giving generous pole separation
    const concretePad = new THREE.Mesh(
        new RoundedBoxGeometry(46.0, 0.62, DIORAMA_DEPTH - 2.0, 3, 0.14),
        new THREE.MeshStandardMaterial({
            map: concreteTex,
            roughness: 0.88,
            metalness: 0.02,
        })
    );
    concretePad.position.set(14.5, PAD_TOP_Y - 0.31, 0);
    concretePad.receiveShadow = true;
    concretePad.castShadow = true;
    scene.add(concretePad);

    // Dynamic translucent river water (top surface + front cutaway face + back face)
    const waterTopGeo = new THREE.PlaneGeometry(1, DIORAMA_DEPTH - 0.08, 28, 28);
    waterTopGeo.rotateX(-Math.PI / 2);
    const waterTopMat = new THREE.MeshPhysicalMaterial({
        color: '#2596be',
        roughness: 0.12,
        metalness: 0.02,
        transmission: 0.42,
        thickness: 4.0,
        transparent: true,
        opacity: 0.78,
        normalMap: waterNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
        ior: 1.33,
    });
    const waterTop = new THREE.Mesh(waterTopGeo, waterTopMat);
    waterTop.receiveShadow = true;
    scene.add(waterTop);

    const waterBaseXZ = [];
    for (let i = 0; i < waterTopGeo.attributes.position.count; i++) {
        waterBaseXZ.push([
            waterTopGeo.attributes.position.getX(i),
            waterTopGeo.attributes.position.getZ(i),
        ]);
    }

    const waterFrontMat = new THREE.MeshPhysicalMaterial({
        color: '#1b7ea6',
        roughness: 0.18,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        side: THREE.DoubleSide,
    });

    function createCutawayWaterGeo() {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6 * 3), 3));
        return g;
    }
    const waterFrontGeo = createCutawayWaterGeo();
    scene.add(new THREE.Mesh(waterFrontGeo, waterFrontMat));
    const waterBackGeo = createCutawayWaterGeo();
    scene.add(new THREE.Mesh(waterBackGeo, waterFrontMat));

    // Diegetic distance ruler on the front cutaway wall of the river channel
    const rulerTex = createRiverRulerTexture(RIVER_BED_Y, GROUND_TOP_Y + 0.4, waterYFromDistanceCm);
    const rulerPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(7.2, GROUND_TOP_Y + 0.4 - RIVER_BED_Y),
        new THREE.MeshBasicMaterial({
            map: rulerTex,
            transparent: true,
            depthWrite: false,
        })
    );
    rulerPlane.position.set(-29.8, (GROUND_TOP_Y + 0.4 + RIVER_BED_Y) / 2, HALF_DEPTH + 0.14);
    scene.add(rulerPlane);

    // Subtle meniscus highlight on front cutaway water line
    const meniscusLine = new THREE.Mesh(
        new THREE.BoxGeometry(1, 0.14, 0.12),
        new THREE.MeshBasicMaterial({ color: '#e0f7ff', transparent: true, opacity: 0.85 })
    );
    scene.add(meniscusLine);

    // Floating wood/debris object for Anomali Sampah scenario
    const debrisGroup = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6b4a2e', roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#527036', roughness: 0.86 });
    const logMain = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.58, 5.2, 12), woodMat);
    logMain.rotation.z = Math.PI / 2;
    logMain.rotation.y = 0.18;
    logMain.castShadow = true;
    debrisGroup.add(logMain);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.2, 8), woodMat);
    branch.position.set(0.6, 0.35, 0.9);
    branch.rotation.set(0.6, 0.3, 1.1);
    debrisGroup.add(branch);
    const plasticBit = new THREE.Mesh(
        new RoundedBoxGeometry(1.7, 0.35, 1.4, 2, 0.1),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.55 })
    );
    plasticBit.position.set(-1.1, 0.45, -0.5);
    debrisGroup.add(plasticBit);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), leafMat);
    leaf.scale.set(1.2, 0.25, 0.8);
    leaf.position.set(1.3, 0.5, -0.35);
    debrisGroup.add(leaf);
    debrisGroup.visible = false;
    scene.add(debrisGroup);

    // =========================================================================
    // Helper: Weatherproof enclosure box mounted IN FRONT of pole (Z = BOX_Z)
    // Supports optional fixedLowerH (Option A fixed lower panel-mount bezel).
    // =========================================================================
    function createEnclosureBox(
        width,
        height,
        depth,
        hingeSide = 'right',
        { fixedLowerH = 0, tamperYOffset = 0.15 } = {}
    ) {
        const group = new THREE.Group();
        const wall = 0.28;

        const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, wall), enclosureMat);
        back.position.z = -depth / 2 + wall / 2;
        back.castShadow = true;
        back.receiveShadow = true;
        group.add(back);

        // Rear mounting standoff bracket joining box back wall to vertical pole at Z = 0
        const bracket = new THREE.Mesh(
            new THREE.BoxGeometry(2.1, height * 0.68, 0.95),
            darkMetalMat
        );
        bracket.position.set(0, 0, -depth / 2 - 0.38);
        bracket.castShadow = true;
        group.add(bracket);

        const backplate = new THREE.Mesh(
            new THREE.BoxGeometry(width - 0.65, height - 0.65, 0.14),
            enclosureInnerMat
        );
        backplate.position.z = -depth / 2 + wall + 0.07;
        group.add(backplate);

        for (const s of [-1, 1]) {
            const side = new THREE.Mesh(new THREE.BoxGeometry(wall, height, depth), enclosureMat);
            side.position.x = s * (width / 2 - wall / 2);
            side.castShadow = true;
            side.receiveShadow = true;
            group.add(side);
        }
        for (const s of [-1, 1]) {
            const tb = new THREE.Mesh(new THREE.BoxGeometry(width, wall, depth), enclosureMat);
            tb.position.y = s * (height / 2 - wall / 2);
            tb.castShadow = true;
            tb.receiveShadow = true;
            group.add(tb);
        }

        // Fixed lower front bezel (Option A): PIR dome mounts here so it never rotates with the door!
        const doorH = height - fixedLowerH;
        const doorCenterY = fixedLowerH / 2;
        if (fixedLowerH > 0) {
            const bezelY = -height / 2 + fixedLowerH / 2;
            const lowerFront = new THREE.Mesh(
                new THREE.BoxGeometry(width, fixedLowerH, wall),
                enclosureMat
            );
            lowerFront.position.set(0, bezelY, depth / 2 - wall / 2);
            lowerFront.castShadow = true;
            lowerFront.receiveShadow = true;
            group.add(lowerFront);

            // Subtle horizontal weather seam / gasket line separating fixed bezel & upper door
            const seam = new THREE.Mesh(
                new THREE.BoxGeometry(width + 0.04, 0.12, 0.32),
                darkMetalMat
            );
            seam.position.set(0, -height / 2 + fixedLowerH, depth / 2 - 0.04);
            group.add(seam);

            // Interior divider shelf separating PIR/Buzzer lower bay from upper electronics bay
            const shelf = new THREE.Mesh(
                new THREE.BoxGeometry(width - wall * 2, 0.12, depth - wall),
                enclosureInnerMat
            );
            shelf.position.set(0, -height / 2 + fixedLowerH, 0);
            group.add(shelf);
        }

        const doorPivot = new THREE.Group();
        const sign = hingeSide === 'right' ? 1 : -1;
        doorPivot.position.set(sign * (width / 2), doorCenterY, depth / 2);
        const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(width, doorH, 0.26), enclosureMat);
        doorMesh.position.set(-sign * (width / 2), 0, 0.13);
        doorMesh.castShadow = true;
        doorMesh.receiveShadow = true;
        doorPivot.add(doorMesh);

        const latch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, 0.22), darkMetalMat);
        latch.position.set(-sign * (width - 0.45), 0, 0.3);
        doorPivot.add(latch);

        // Tamper Switch (Micro Limit Switch Normally-Closed / NC) on inner latch-side frame!
        const tamperGroup = new THREE.Group();
        const sideSign = -sign; // opposite hinge side
        tamperGroup.position.set(
            sideSign * (width / 2 - wall - 0.32),
            tamperYOffset,
            depth / 2 - 0.42
        );

        const swBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.42), blackCableMat);
        tamperGroup.add(swBody);

        const plunger = new THREE.Mesh(
            new THREE.BoxGeometry(0.18, 0.24, 0.2),
            new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.38 })
        );
        plunger.position.set(0, 0.08, 0.26);
        tamperGroup.add(plunger);

        for (let i = -1; i <= 1; i++) {
            const tab = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.14), chromeMat);
            tab.position.set(i * 0.14, -0.52, -0.02);
            tamperGroup.add(tab);
        }

        const leverPivot = new THREE.Group();
        leverPivot.position.set(0, -0.28, 0.24);
        const leverArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.045), chromeMat);
        leverArm.position.set(0, 0.36, 0.03);
        leverPivot.add(leverArm);
        tamperGroup.add(leverPivot);

        const tamperLedMat = new THREE.MeshStandardMaterial({
            color: '#f59e0b',
            emissive: '#d97706',
            emissiveIntensity: 1.2,
        });
        const tamperLed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), tamperLedMat);
        tamperLed.position.set(-sideSign * 0.16, 0.62, 0.18);
        tamperGroup.add(tamperLed);

        group.add(tamperGroup);

        group.add(doorPivot);
        return { group, doorPivot, hingeSign: sign, tamperLever: leverPivot, tamperLedMat };
    }

    // =========================================================================
    // 2. TIANG 1 — NODE SENSOR SUNGAI (Image 1 & Image 2)
    // =========================================================================
    const pole1Group = new THREE.Group();
    scene.add(pole1Group);

    const flange1 = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.42, 3.8), poleMat);
    flange1.position.set(POLE1_X, PAD_TOP_Y + 0.21, 0);
    flange1.castShadow = true;
    flange1.receiveShadow = true;
    pole1Group.add(flange1);
    for (const [bx, bz] of [
        [-1.35, -1.35],
        [1.35, -1.35],
        [-1.35, 1.35],
        [1.35, 1.35],
    ]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 6), darkMetalMat);
        bolt.position.set(POLE1_X + bx, PAD_TOP_Y + 0.5, bz);
        pole1Group.add(bolt);
    }

    const pole1 = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 24.2, 20), poleMat);
    pole1.position.set(POLE1_X, PAD_TOP_Y + 12.1, 0);
    pole1.castShadow = true;
    pole1.receiveShadow = true;
    pole1Group.add(pole1);

    const cap1 = new THREE.Mesh(new THREE.SphereGeometry(0.66, 16, 12), poleMat);
    cap1.scale.y = 0.5;
    cap1.position.set(POLE1_X, PAD_TOP_Y + 24.2, 0);
    pole1Group.add(cap1);

    // Horizontal cantilevered arm mounted BELOW Box 1 reaching left over river
    const armLen = POLE1_X - PROBE_X;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, armLen + 0.8, 16), poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set((POLE1_X + PROBE_X) / 2, ARM_Y, 0);
    arm.castShadow = true;
    pole1Group.add(arm);

    const armCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.9, 16), darkMetalMat);
    armCollar.position.set(POLE1_X, ARM_Y, 0);
    pole1Group.add(armCollar);

    // Lower diagonal compression strut bracing arm against Pole 1 (cleanly below Box 1)
    const bracePoleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 1.2, 16), darkMetalMat);
    bracePoleCollar.position.set(POLE1_X, PAD_TOP_Y + 2.2, 0);
    pole1Group.add(bracePoleCollar);

    const braceArmClamp = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.1, 16), darkMetalMat);
    braceArmClamp.rotation.z = Math.PI / 2;
    braceArmClamp.position.set(-8.0, ARM_Y, 0);
    pole1Group.add(braceArmClamp);

    pole1Group.add(
        makeWireTube(
            [
                [POLE1_X - 0.35, PAD_TOP_Y + 2.2, 0],
                [-8.0, ARM_Y - 0.25, 0],
            ],
            0.24,
            poleMat,
            8
        )
    );

    // --- JSN-SR04T Waterproof Probe (EXACT match to Reference Image 2) ---
    const probeGroup = new THREE.Group();
    probeGroup.position.set(PROBE_X, PROBE_Y, 0);
    pole1Group.add(probeGroup);

    const probeBracket = new THREE.Mesh(new RoundedBoxGeometry(2.8, 1.2, 2.4, 2, 0.2), poleMat);
    probeBracket.position.set(0, 1.48, 0);
    probeBracket.castShadow = true;
    probeGroup.add(probeBracket);

    const blackProbeMat = new THREE.MeshPhysicalMaterial({
        color: '#17191d',
        roughness: 0.22,
        metalness: 0.08,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
    });
    const probeBody = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.16, 2.05, 28), blackProbeMat);
    probeBody.position.y = -0.1;
    probeBody.castShadow = true;
    probeGroup.add(probeBody);

    const probeRim = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.32, 0.42, 28), blackProbeMat);
    probeRim.position.set(0, -1.08, 0);
    probeGroup.add(probeRim);

    const piezoRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.09, 10, 28),
        new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: 0.3 })
    );
    piezoRing.rotation.x = Math.PI / 2;
    piezoRing.position.set(0, -1.27, 0);
    probeGroup.add(piezoRing);

    const piezoCenter = new THREE.Mesh(
        new THREE.CircleGeometry(0.88, 24),
        new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.18, metalness: 0.2 })
    );
    piezoCenter.rotation.x = Math.PI / 2;
    piezoCenter.position.set(0, -1.25, 0);
    probeGroup.add(piezoCenter);

    for (const side of [-1, 1]) {
        const clipPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.44, 0.72), chromeMat);
        clipPlate.position.set(side * 1.18, 0.02, 0);
        clipPlate.rotation.z = side * -0.06;
        probeGroup.add(clipPlate);

        const clipWing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.68), chromeMat);
        clipWing.position.set(side * 1.24, -0.58, 0);
        clipWing.rotation.z = side * 0.42;
        probeGroup.add(clipWing);
    }

    // Ultrasonic beam cone & animated ping/echo rings
    const ultraConeMat = new THREE.MeshBasicMaterial({
        color: '#06b6d4',
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const ultraCone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.8, 1, 20, 1, true), ultraConeMat);
    scene.add(ultraCone);

    const pingRings = [];
    const echoRings = [];
    for (let i = 0; i < 3; i++) {
        const pRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.85, 28),
            new THREE.MeshBasicMaterial({
                color: '#0891b2',
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        pRing.rotation.x = -Math.PI / 2;
        scene.add(pRing);
        pingRings.push(pRing);

        const eRing = new THREE.Mesh(
            new THREE.RingGeometry(0.55, 0.85, 28),
            new THREE.MeshBasicMaterial({
                color: '#7c3aed',
                transparent: true,
                opacity: 0,
                side: THREE.DoubleSide,
                depthWrite: false,
            })
        );
        eRing.rotation.x = -Math.PI / 2;
        scene.add(eRing);
        echoRings.push(eRing);
    }

    // --- Sensor Enclosure Box (Option A: upper hinged bay + fixed lower PIR/buzzer bezel) ---
    const box1 = createEnclosureBox(6.0, 8.2, 3.8, 'right', {
        fixedLowerH: 2.0,
        tamperYOffset: 2.65,
    });
    box1.group.position.set(POLE1_X, BOX1_Y, BOX_Z);
    pole1Group.add(box1.group);

    // Rain canopy roof overhanging Sensor Box
    const canopy = new THREE.Mesh(new RoundedBoxGeometry(7.2, 0.34, 5.4, 2, 0.08), poleMat);
    canopy.position.set(POLE1_X, BOX1_Y + 4.42, BOX_Z + 0.15);
    canopy.rotation.x = 0.08;
    canopy.castShadow = true;
    pole1Group.add(canopy);

    // Interior Box 1 (upper-left): ESP32-CAM with OV2640 lens (100% unobstructed!)
    const camBoard = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 2.24, 0.18),
        new THREE.MeshStandardMaterial({ map: esp32CamTex, roughness: 0.48 })
    );
    camBoard.position.set(-0.92, 2.15, -1.26);
    box1.group.add(camBoard);

    const camLensBase = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.32), darkMetalMat);
    camLensBase.position.set(-0.92, 2.42, -1.04);
    box1.group.add(camLensBase);

    const camLensBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.24, 16), blackCableMat);
    camLensBarrel.rotation.x = Math.PI / 2;
    camLensBarrel.position.set(-0.92, 2.42, -0.8);
    box1.group.add(camLensBarrel);

    const sensorLedMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#16a34a',
        emissiveIntensity: 1.5,
    });
    const sensorLed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), sensorLedMat);
    sensorLed.position.set(-0.38, 1.56, -1.08);
    box1.group.add(sensorLed);

    // Option 2: Weatherproof glass viewport on OUTER LEFT WALL of Box 1 aimed straight at the river!
    const camViewport = new THREE.Group();
    camViewport.position.set(-3.0, 2.2, 0.65);
    box1.group.add(camViewport);

    const vpGasket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.66, 0.2, 24),
        blackCableMat
    );
    vpGasket.rotation.z = Math.PI / 2;
    vpGasket.position.x = -0.06;
    camViewport.add(vpGasket);

    const vpBarrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.38, 0.16, 20),
        darkMetalMat
    );
    vpBarrel.rotation.z = Math.PI / 2;
    vpBarrel.position.x = -0.1;
    camViewport.add(vpBarrel);

    const vpLensPupil = new THREE.Mesh(
        new THREE.CircleGeometry(0.24, 20),
        new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.1, metalness: 0.35 })
    );
    vpLensPupil.rotation.y = -Math.PI / 2;
    vpLensPupil.position.x = -0.185;
    camViewport.add(vpLensPupil);

    const vpGlass = new THREE.Mesh(
        new THREE.CircleGeometry(0.5, 24),
        new THREE.MeshPhysicalMaterial({
            color: '#e0f2fe',
            roughness: 0.06,
            metalness: 0.05,
            transparent: true,
            opacity: 0.24,
            clearcoat: 1.0,
        })
    );
    vpGlass.rotation.y = -Math.PI / 2;
    vpGlass.position.x = -0.2;
    camViewport.add(vpGlass);

    // Tiny SMD white flash LED inside left viewport bezel
    const vpFlashLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 10, 10),
        new THREE.MeshStandardMaterial({
            color: '#f8fafc',
            emissive: '#ffffff',
            emissiveIntensity: 0.25,
        })
    );
    vpFlashLed.position.set(-0.14, 0.36, -0.28);
    camViewport.add(vpFlashLed);

    // Short dark flex ribbon connecting ESP32-CAM PCB to the left side viewport housing
    box1.group.add(
        makeWireTube(
            [
                [-1.65, 2.32, -1.16],
                [-2.25, 2.28, -0.35],
                [-2.62, 2.22, 0.3],
                [-2.88, 2.2, 0.65],
            ],
            0.09,
            blackCableMat,
            18
        )
    );

    // ESP32-CAM snapshot capture flash sprite + temporary PointLight aimed out left viewport toward river!
    const camFlashSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: makeGlowTexture('rgba(255, 255, 255, 1)', 'rgba(224, 242, 254, 0.72)'),
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        })
    );
    camFlashSprite.position.set(-3.36, 2.2, 0.65);
    camFlashSprite.scale.set(5.4, 5.4, 1);
    box1.group.add(camFlashSprite);

    const camFlashLight = new THREE.PointLight('#ffffff', 0, 28, 1.4);
    camFlashLight.position.set(-3.65, 2.2, 0.65);
    box1.group.add(camFlashLight);

    // Interior Box 1 (lower-center): Blue JSN-SR04T Driver PCB ROTATED +90°
    // (4-pin header faces UP toward ESP32-CAM; white JST plug faces DOWN toward bottom PG7 gland!)
    const jsnDriverGroup = new THREE.Group();
    jsnDriverGroup.position.set(-0.55, -0.55, -1.26);
    jsnDriverGroup.rotation.z = Math.PI / 2;
    box1.group.add(jsnDriverGroup);

    const jsnPcb = new THREE.Mesh(
        new THREE.BoxGeometry(2.45, 1.55, 0.16),
        new THREE.MeshStandardMaterial({ map: jsnPcbTex, roughness: 0.38, metalness: 0.08 })
    );
    jsnDriverGroup.add(jsnPcb);

    const icChip1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.36, 0.16), blackCableMat);
    icChip1.position.set(-0.3, 0.22, 0.14);
    jsnDriverGroup.add(icChip1);

    const icChip2 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.3, 0.14), blackCableMat);
    icChip2.position.set(0.32, -0.18, 0.13);
    jsnDriverGroup.add(icChip2);

    const crystal = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.24, 0.18), chromeMat);
    crystal.position.set(0.65, 0.36, 0.15);
    jsnDriverGroup.add(crystal);

    const inductor = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.32, 14), chromeMat);
    inductor.rotation.x = Math.PI / 2;
    inductor.position.set(-0.74, -0.34, 0.22);
    jsnDriverGroup.add(inductor);

    // 4-pin header on right edge of PCB (faces neatly upward toward ESP32-CAM after +90° rotation!)
    for (let i = 0; i < 4; i++) {
        const pin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.07), chromeMat);
        pin.position.set(1.3, -0.28 + i * 0.18, 0.05);
        jsnDriverGroup.add(pin);
    }

    // White JST connector plug after +90° rotation: local (-1.04, -0.32, 0.19)
    // maps to box1 offset (+0.32, -1.04, +0.19) -> faces straight DOWN into bottom PG7 gland!
    const jstPlug = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.34, 0.28),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 })
    );
    jstPlug.position.set(-1.04, -0.32, 0.19);
    jsnDriverGroup.add(jstPlug);

    // Interior Box 1 (right side): COMPACT 2× Blue 18650 Batteries in black dual holder
    const battHolder = new THREE.Mesh(new THREE.BoxGeometry(1.56, 3.05, 0.72), blackCableMat);
    battHolder.position.set(1.72, 0.55, -1.2);
    box1.group.add(battHolder);

    const battMat = new THREE.MeshStandardMaterial({
        map: batteryTex,
        roughness: 0.3,
        metalness: 0.18,
    });
    for (const bx of [1.38, 2.06]) {
        const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.7, 20), battMat);
        cell.position.set(bx, 0.55, -0.96);
        box1.group.add(cell);

        const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 14), chromeMat);
        capTop.position.set(bx, 1.95, -0.96);
        box1.group.add(capTop);
    }

    // Waterproof black PG7 cable gland vertically on Box 1 UNDERSIDE (aligned straight below JST plug!)
    const jstWorld = [POLE1_X - 0.55 + 0.32, BOX1_Y - 0.55 - 1.04, BOX_Z - 1.26 + 0.19]; // [0.27, 25.91, 1.63]
    const glandBottomY = BOX1_Y - 4.1; // 23.4 outer bottom wall
    const glandGroup = new THREE.Group();
    glandGroup.position.set(jstWorld[0], glandBottomY, jstWorld[2]);
    const glandBody = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.48, 12), blackCableMat);
    glandBody.position.y = -0.22;
    glandGroup.add(glandBody);
    const glandNut = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.18, 6), blackCableMat);
    glandNut.position.y = -0.08;
    glandGroup.add(glandNut);
    // Inner pass-through bushing sealing cable cleanly through inner bottom floor (zero seam gap!)
    const glandInnerNut = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 12), blackCableMat);
    glandInnerNut.position.y = 0.22;
    glandGroup.add(glandInnerNut);
    pole1Group.add(glandGroup);

    // Matching compact black rubber grommet on Box 1 underside for yellow Float Switch cable
    const floatGrommet = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.34, 12), blackCableMat);
    floatGrommet.position.set(POLE1_X - 1.15, glandBottomY, BOX_Z - 0.95);
    pole1Group.add(floatGrommet);

    // Black waterproof JSN-SR04T cable: along lower arm -> compact drip loop -> straight UP via bottom PG7 gland -> JST plug!
    pole1Group.add(
        makeWireTube(
            [
                [PROBE_X + 1.05, PROBE_Y + 0.4, 0.18],
                [PROBE_X + 3.2, ARM_Y - 0.52, 0.26],
                [-13.0, ARM_Y - 0.52, 0.32],
                [-5.2, ARM_Y - 0.52, 0.48],
                [-1.35, ARM_Y - 0.65, 1.1],
                [-0.25, ARM_Y - 0.85, 1.56],
                [jstWorld[0], ARM_Y - 0.35, jstWorld[2]],
                [jstWorld[0], glandBottomY - 0.42, jstWorld[2]],
                [jstWorld[0], glandBottomY + 0.35, jstWorld[2]],
                jstWorld,
            ],
            0.13,
            blackCableMat,
            72
        )
    );

    // --- Option A: PIR HC-SR501 Panel-Mount on Box 1 Fixed Lower Front Bezel ---
    // Green PCB safely INSIDE lower compartment; ONLY gasket + Fresnel dome face outside!
    const pirMount = new THREE.Group();
    pirMount.position.set(-1.35, -3.1, 1.56);
    box1.group.add(pirMount);

    const pirPcb = new THREE.Mesh(
        new THREE.BoxGeometry(1.52, 1.52, 0.14),
        new THREE.MeshStandardMaterial({ map: pirPcbTex, roughness: 0.42, metalness: 0.08 })
    );
    pirMount.add(pirPcb);

    // Rear HC-SR501 details safely inside box (2 orange trimpots, yellow header, 4 capacitors)
    for (const tx of [-0.25, 0.25]) {
        const th = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.2), blackCableMat);
        th.position.set(tx, 0.48, -0.15);
        pirMount.add(th);
        const dial = new THREE.Mesh(
            new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10),
            new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.4 })
        );
        dial.rotation.x = Math.PI / 2;
        dial.position.set(tx, 0.48, -0.24);
        pirMount.add(dial);
    }
    const pinBlock = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.16, 0.16),
        new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45 })
    );
    pinBlock.position.set(0, -0.54, -0.13);
    pirMount.add(pinBlock);
    for (const [cx, cy] of [
        [-0.56, 0.52],
        [0.56, 0.52],
        [-0.56, -0.52],
        [0.56, -0.52],
    ]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.28, 10), blackCableMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(cx, cy, -0.18);
        pirMount.add(cap);
    }

    // Black waterproof square rubber bezel gasket enclosing all 4 corners of white Fresnel flange!
    const pirGasket = new THREE.Mesh(
        new RoundedBoxGeometry(1.38, 1.38, 0.14, 2, 0.08),
        blackCableMat
    );
    pirGasket.position.z = 0.36;
    pirMount.add(pirGasket);

    const whiteFresnelMat = new THREE.MeshPhysicalMaterial({
        color: '#f4f6f9',
        map: pirFresnelTex,
        roughness: 0.42,
        metalness: 0.02,
        transmission: 0.18,
        thickness: 0.4,
        transparent: true,
        opacity: 0.96,
    });
    const pirBase = new THREE.Mesh(new RoundedBoxGeometry(1.16, 1.16, 0.18, 2, 0.04), whiteFresnelMat);
    pirBase.position.z = 0.44;
    pirMount.add(pirBase);

    // Hemispherical faceted geodesic white Fresnel dome protruding flush from lower panel!
    const pirDome = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.56, 1),
        new THREE.MeshPhysicalMaterial({
            color: '#f8fafc',
            roughness: 0.34,
            metalness: 0.02,
            flatShading: true,
            transparent: true,
            opacity: 0.96,
        })
    );
    pirDome.scale.set(1.0, 1.0, 0.88);
    pirDome.position.z = 0.48;
    pirDome.castShadow = true;
    pirMount.add(pirDome);

    // Translucent 3D PIR Detection Cone projecting forward-down onto concrete walkway
    const pirConeMat = new THREE.MeshBasicMaterial({
        color: '#0f766e',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
    });
    const pirCone = new THREE.Mesh(new THREE.ConeGeometry(5.2, 15.2, 24, 1, true), pirConeMat);
    pirCone.position.set(0, -3.4, 6.4);
    pirCone.rotation.x = -Math.PI / 2 + 0.48;
    pirMount.add(pirCone);

    // --- Option A: Local Piezo Buzzer INSIDE Box 1 + Flush Downward Acoustic Port ---
    const buzzerGroup = new THREE.Group();
    buzzerGroup.position.set(1.45, -3.55, 0.2);
    box1.group.add(buzzerGroup);

    // Buzzer body safely inside Box 1 lower-right bay
    const buzBody = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.54, 20), blackCableMat);
    buzzerGroup.add(buzBody);

    // Flush waterproof acoustic port ring on OUTER bottom underside of Box 1
    const buzPortRing = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.12, 20), blackCableMat);
    buzPortRing.position.y = -0.58;
    buzzerGroup.add(buzPortRing);

    const buzBrass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.08, 16),
        new THREE.MeshStandardMaterial({ color: '#d4b46c', metalness: 0.78, roughness: 0.28 })
    );
    buzBrass.position.y = -0.62;
    buzzerGroup.add(buzBrass);

    const buzzerWaves = [];
    for (let i = 0; i < 3; i++) {
        const bw = new THREE.Mesh(
            new THREE.TorusGeometry(0.95, 0.09, 8, 24),
            new THREE.MeshBasicMaterial({
                color: '#f59e0b',
                transparent: true,
                opacity: 0,
                depthWrite: false,
            })
        );
        bw.rotation.x = Math.PI / 2;
        bw.position.y = -0.78;
        buzzerGroup.add(bw);
        buzzerWaves.push({ mesh: bw, phase: i / 3 });
    }

    // --- Minimalist Architectural Intruder Silhouette (Uji PIR & Bongkar Box) ---
    const intruderGroup = new THREE.Group();
    const figMat = new THREE.MeshStandardMaterial({
        color: '#3f4752',
        roughness: 0.68,
        metalness: 0.06,
    });
    const figAccentMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.72,
    });
    // Legs
    for (const lx of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 3.2, 6, 12), figAccentMat);
        leg.position.set(lx, 2.15, 0);
        leg.castShadow = true;
        intruderGroup.add(leg);
    }
    // Torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 3.2, 8, 16), figMat);
    torso.scale.set(1.0, 1.0, 0.68);
    torso.position.set(0, 5.8, 0);
    torso.castShadow = true;
    intruderGroup.add(torso);
    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.82, 18, 16), figMat);
    head.position.set(0, 8.95, 0);
    head.castShadow = true;
    intruderGroup.add(head);
    // Left arm
    const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 2.5, 6, 10), figMat);
    leftArm.position.set(-1.32, 5.85, 0.15);
    leftArm.rotation.z = 0.14;
    leftArm.castShadow = true;
    intruderGroup.add(leftArm);
    // Articulated right arm (reaches forward to pry Box 1 open in tamper mode!)
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(1.3, 7.0, 0);
    const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 2.7, 6, 10), figMat);
    rightArm.position.set(0, -1.25, 0);
    rightArm.castShadow = true;
    rightArmPivot.add(rightArm);
    intruderGroup.add(rightArmPivot);

    intruderGroup.scale.setScalar(1.85);
    intruderGroup.position.set(8.5, PAD_TOP_Y, 11.2);
    intruderGroup.visible = false;
    scene.add(intruderGroup);

    // =========================================================================
    // 3. FLOAT SWITCH SENSOR (EXACT match to Reference Image 3)
    // =========================================================================
    const floatGroup = new THREE.Group();
    // Lower hex nut bottom sits right at the AWAS = 30 cm line + float travel height
    // Stem spans Y_local [-3.75 .. +1.2], hex nuts + O-ring sit at [+0.2 .. +0.9], bob never clips!
    const floatMountY = waterYFromDistanceCm(30) + 1.3;
    floatGroup.position.set(FLOAT_X, floatMountY, FLOAT_Z);
    scene.add(floatGroup);

    const whitePpMat = new THREE.MeshStandardMaterial({
        color: '#f2f1ec',
        roughness: 0.54,
        metalness: 0.02,
    });
    const redOringMat = new THREE.MeshStandardMaterial({
        color: '#c93b2b',
        roughness: 0.4,
        metalness: 0.02,
    });

    // Stainless mounting L-bracket clamped cleanly to the UPPER mounting collar (above upper hex nut, clear of red O-ring!)
    const floatBracket = new THREE.Group();
    const hArm = new THREE.Mesh(
        new THREE.BoxGeometry(Math.abs(BANK_RIGHT_RIM_X - FLOAT_X) + 0.8, 0.24, 0.54),
        chromeMat
    );
    hArm.position.set((BANK_RIGHT_RIM_X - FLOAT_X) / 2 + 0.2, 1.16, 0);
    hArm.castShadow = true;
    floatBracket.add(hArm);

    const clampRing = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.3, 18), chromeMat);
    clampRing.position.set(0, 1.16, 0);
    floatBracket.add(clampRing);

    const bankAnchor = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.72, 1.25), darkMetalMat);
    bankAnchor.position.set(BANK_RIGHT_RIM_X - FLOAT_X + 0.35, 1.0, 0);
    floatBracket.add(bankAnchor);
    floatGroup.add(floatBracket);

    // Central white polypropylene stem
    const floatStem = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 5.0, 18), whitePpMat);
    floatStem.position.set(0, -1.25, 0);
    floatStem.castShadow = true;
    floatGroup.add(floatStem);

    // Upper mounting neck: TWO white hexagonal lock nuts sandwiching the signature RED O-RING (Image 3)
    const lowerHexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.42, 6), whitePpMat);
    lowerHexNut.position.set(0, 0.14, 0);
    lowerHexNut.castShadow = true;
    floatGroup.add(lowerHexNut);

    const redOring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.17, 14, 28), redOringMat);
    redOring.rotation.x = Math.PI / 2;
    redOring.position.set(0, 0.5, 0);
    floatGroup.add(redOring);

    const upperHexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.42, 6), whitePpMat);
    upperHexNut.position.set(0, 0.84, 0);
    upperHexNut.castShadow = true;
    floatGroup.add(upperHexNut);

    // Bottom white C-clip / E-clip retainer on stem tip (clearly visible beneath resting bob!)
    const cClip = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.11, 10, 18, Math.PI * 1.55),
        whitePpMat
    );
    cClip.rotation.x = Math.PI / 2;
    cClip.rotation.z = 0.6;
    cClip.position.set(0, -3.55, 0);
    floatGroup.add(cClip);

    // Sliding cylindrical white float body — capped strictly below lowerHexNut bottom (-0.07)!
    const floatBob = new THREE.Group();
    const bobMain = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 1.82, 28), whitePpMat);
    bobMain.castShadow = true;
    bobMain.receiveShadow = true;
    floatBob.add(bobMain);

    for (const yCap of [-0.91, 0.91]) {
        const cap = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.22, 12, 28), whitePpMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.y = yCap;
        floatBob.add(cap);
    }
    const bobTopCap = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.14, 24), whitePpMat);
    bobTopCap.position.y = 1.05;
    floatBob.add(bobTopCap);
    const bobBotCap = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.14, 24), whitePpMat);
    bobBotCap.position.y = -1.05;
    floatBob.add(bobBotCap);

    // Subtle red collar indicator when triggered wet
    const floatGlowMat = new THREE.MeshBasicMaterial({
        color: '#dc2626',
        transparent: true,
        opacity: 0,
    });
    const floatStatusRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.06, 8, 28), floatGlowMat);
    floatStatusRing.rotation.x = Math.PI / 2;
    floatStatusRing.position.y = 0.22;
    floatBob.add(floatStatusRing);

    // Rest sits cleanly above C-clip (-3.55); Wet stops cleanly under lowerHexNut (-0.07)!
    const floatRestY = -2.28; // bottom = -3.40 (just above C-clip)
    const floatWetY = -1.24; // top = -0.12 (clean gap under lower hex nut!)
    floatBob.position.y = floatRestY;
    floatGroup.add(floatBob);

    // Signature yellow twin cable (Image 3) smoothly arched into bottom of Tiang 1 box
    scene.add(
        makeWireTube(
            [
                [FLOAT_X, floatMountY + 1.32, FLOAT_Z],
                [FLOAT_X + 0.55, floatMountY + 2.05, FLOAT_Z - 0.15],
                [FLOAT_X + 1.75, floatMountY + 2.0, FLOAT_Z - 0.45],
                [-11.8, GROUND_TOP_Y + 0.9, 4.4],
                [-9.4, PAD_TOP_Y + 0.2, 3.6],
                [-5.0, PAD_TOP_Y + 0.16, 2.9],
                [-1.4, PAD_TOP_Y + 0.26, BOX_Z + 0.1],
                [-0.9, 14.5, BOX_Z - 0.45],
                [-0.72, 19.2, BOX_Z - 0.85],
                [POLE1_X - 1.15, BOX1_Y - 4.35, BOX_Z - 0.95],
                [POLE1_X - 1.15, BOX1_Y - 3.85, BOX_Z - 0.95],
            ],
            0.13,
            yellowCableMat,
            64
        )
    );

    // =========================================================================
    // 4. TIANG 2 — CONTROL SYSTEM, SIRINE, LAMPU STROBO & ADAPTER (Image 1)
    // =========================================================================
    const pole2Group = new THREE.Group();
    scene.add(pole2Group);

    const flange2 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.44, 4.0), poleMat);
    flange2.position.set(POLE2_X, PAD_TOP_Y + 0.22, 0);
    flange2.castShadow = true;
    flange2.receiveShadow = true;
    pole2Group.add(flange2);
    for (const [bx, bz] of [
        [-1.4, -1.4],
        [1.4, -1.4],
        [-1.4, 1.4],
        [1.4, 1.4],
    ]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 6), darkMetalMat);
        bolt.position.set(POLE2_X + bx, PAD_TOP_Y + 0.5, bz);
        pole2Group.add(bolt);
    }

    const pole2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 36.8, 20), poleMat);
    pole2.position.set(POLE2_X, PAD_TOP_Y + 18.4, 0);
    pole2.castShadow = true;
    pole2.receiveShadow = true;
    pole2Group.add(pole2);

    // Control System Box (mounted in front of Tiang 2 at Z = BOX_Z — 100% unobstructed!)
    const box2 = createEnclosureBox(6.0, 7.6, 3.8, 'left');
    box2.group.position.set(POLE2_X, BOX2_Y, BOX_Z);
    pole2Group.add(box2.group);

    // ESP32 DevKit inside Box 2 (100% visible!)
    const esp32Board = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 4.9, 0.2),
        new THREE.MeshStandardMaterial({ map: esp32DevKitTex, roughness: 0.46 })
    );
    esp32Board.position.set(0, 0.15, -1.25);
    box2.group.add(esp32Board);

    const rfShield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 0.22), chromeMat);
    rfShield.position.set(0, 1.05, -1.06);
    box2.group.add(rfShield);

    const gwLedMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#16a34a',
        emissiveIntensity: 1.5,
    });
    const gwLed = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), gwLedMat);
    gwLed.position.set(-0.7, -1.6, -1.04);
    box2.group.add(gwLed);

    // Sirine Dual-Horn at SIREN_Y
    const sirenGroup = new THREE.Group();
    sirenGroup.position.set(POLE2_X, SIREN_Y, 0);
    pole2Group.add(sirenGroup);

    const hornCollar = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.9, 18), poleMat);
    sirenGroup.add(hornCollar);

    const hornMat = new THREE.MeshStandardMaterial({
        color: '#f2f0ec',
        roughness: 0.34,
        metalness: 0.08,
        side: THREE.DoubleSide,
    });
    const hornGeo = buildHornGeometry();

    const hornLeft = new THREE.Mesh(hornGeo, hornMat);
    hornLeft.rotation.z = Math.PI / 2;
    hornLeft.position.set(-0.85, 0, 0);
    hornLeft.castShadow = true;
    sirenGroup.add(hornLeft);

    const hornRight = new THREE.Mesh(hornGeo, hornMat);
    hornRight.rotation.z = -Math.PI / 2;
    hornRight.position.set(0.85, 0, 0);
    hornRight.castShadow = true;
    sirenGroup.add(hornRight);

    const sirenWaves = [];
    for (let i = 0; i < 4; i++) {
        const side = i < 2 ? -1 : 1;
        const w = new THREE.Mesh(
            new THREE.TorusGeometry(1.6, 0.14, 8, 28),
            new THREE.MeshBasicMaterial({
                color: '#dc2626',
                transparent: true,
                opacity: 0,
                depthWrite: false,
            })
        );
        w.rotation.y = Math.PI / 2;
        w.position.set(side * 4.0, 0, 0);
        sirenGroup.add(w);
        sirenWaves.push({ mesh: w, side, phase: (i % 2) * 0.5 });
    }

    // Lampu Strobo (Ramah Disabilitas) at top of Tiang 2
    const strobeGroup = new THREE.Group();
    strobeGroup.position.set(POLE2_X, STROBE_Y, 0);
    pole2Group.add(strobeGroup);

    const strobeBase = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.55, 1.25, 24), darkMetalMat);
    strobeBase.position.y = 0.62;
    strobeBase.castShadow = true;
    strobeGroup.add(strobeBase);

    const strobeCoreMat = new THREE.MeshStandardMaterial({
        color: '#b8c4cf',
        emissive: '#dc2626',
        emissiveIntensity: 0,
        roughness: 0.22,
    });
    const strobeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.04, 2.35, 20), strobeCoreMat);
    strobeCore.position.y = 2.32;
    strobeGroup.add(strobeCore);

    const domeMat = new THREE.MeshPhysicalMaterial({
        color: '#f8fafc',
        roughness: 0.08,
        metalness: 0.0,
        transmission: 0.68,
        thickness: 0.4,
        transparent: true,
        opacity: 0.72,
        ior: 1.48,
    });
    const strobeDomeCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.62, 2.6, 28), domeMat);
    strobeDomeCyl.position.y = 2.5;
    strobeGroup.add(strobeDomeCyl);
    const strobeDomeCap = new THREE.Mesh(
        new THREE.SphereGeometry(1.55, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2),
        domeMat
    );
    strobeDomeCap.position.y = 3.8;
    strobeGroup.add(strobeDomeCap);

    // Stronger red halo & pulsing ring for clear contrast on light warm studio backdrop
    const strobeHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: makeGlowTexture('rgba(220, 38, 38, 0.98)', 'rgba(239, 68, 68, 0.55)'),
            transparent: true,
            opacity: 0,
            depthWrite: false,
        })
    );
    strobeHalo.position.set(0, 2.8, 0);
    strobeHalo.scale.set(16, 16, 1);
    strobeGroup.add(strobeHalo);

    const strobeLight = new THREE.PointLight('#ef4444', 0, 48, 1.4);
    strobeLight.position.set(0, 2.8, 0);
    strobeGroup.add(strobeLight);

    // Adapter Charger & Stopkontak Listrik at far right (Image 1)
    const powerGroup = new THREE.Group();
    powerGroup.position.set(34.5, PAD_TOP_Y, -1.6);
    scene.add(powerGroup);

    const outletBlock = new THREE.Mesh(
        new RoundedBoxGeometry(2.1, 2.7, 1.8, 2, 0.2),
        new THREE.MeshStandardMaterial({ color: '#f3f1ed', roughness: 0.48 })
    );
    outletBlock.position.y = 1.35;
    outletBlock.castShadow = true;
    powerGroup.add(outletBlock);

    const plugHead = new THREE.Mesh(new RoundedBoxGeometry(1.1, 1.5, 0.95, 2, 0.14), blackCableMat);
    plugHead.position.set(-0.95, 1.15, 0.35);
    plugHead.castShadow = true;
    powerGroup.add(plugHead);

    const powerBrick = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.9, 1.35, 2, 0.14), blackCableMat);
    powerBrick.position.set(-2.9, 0.45, 1.25);
    powerBrick.castShadow = true;
    powerGroup.add(powerBrick);

    scene.add(
        makeWireTube(
            [
                [33.4, PAD_TOP_Y + 0.95, -1.2],
                [32.5, PAD_TOP_Y + 0.35, -0.45],
                [31.6, PAD_TOP_Y + 0.45, -0.35],
            ],
            0.12,
            blackCableMat,
            16
        )
    );
    scene.add(
        makeWireTube(
            [
                [30.5, PAD_TOP_Y + 0.42, -0.35],
                [28.6, PAD_TOP_Y + 0.35, 0.9],
                [27.3, 15.0, BOX_Z - 0.15],
                [27.05, 19.8, BOX_Z - 0.3],
                [27.0, BOX2_Y - 3.6, BOX_Z - 0.35],
            ],
            0.13,
            blackCableMat,
            28
        )
    );

    // =========================================================================
    // 5. KOMUNIKASI ESP-NOW ARCS & PACKET PULSES (wide gap X=5..22)
    // =========================================================================
    const espNowGroup = new THREE.Group();
    espNowGroup.position.set(13.5, ESP_NOW_Y, BOX_Z - 0.5);
    scene.add(espNowGroup);

    const arcMeshes = [];
    for (let i = 0; i < 3; i++) {
        const radius = 2.6 + i * 2.1;
        const arc = new THREE.Mesh(
            new THREE.TorusGeometry(radius, 0.22, 10, 32, Math.PI * 0.62),
            new THREE.MeshStandardMaterial({
                color: '#f97316',
                emissive: '#ea580c',
                emissiveIntensity: 0.75,
                roughness: 0.25,
                transparent: true,
                opacity: 0.85,
            })
        );
        arc.rotation.z = -Math.PI * 0.31;
        arc.position.x = -7.2 + i * 0.9;
        espNowGroup.add(arc);
        arcMeshes.push(arc);
    }

    const packetDots = [];
    for (let i = 0; i < 3; i++) {
        const dot = new THREE.Mesh(
            new THREE.SphereGeometry(0.42, 14, 14),
            new THREE.MeshBasicMaterial({
                color: '#ea580c',
                transparent: true,
                opacity: 0.9,
            })
        );
        scene.add(dot);
        packetDots.push(dot);
    }

    const linkCutGroup = new THREE.Group();
    linkCutGroup.position.set(13.5, ESP_NOW_Y, BOX_Z);
    const cutMat = new THREE.MeshBasicMaterial({ color: '#dc2626' });
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.52, 0.2), cutMat);
    bar1.rotation.z = Math.PI / 4;
    const bar2 = bar1.clone();
    bar2.rotation.z = -Math.PI / 4;
    linkCutGroup.add(bar1, bar2);
    linkCutGroup.visible = false;
    scene.add(linkCutGroup);

    // =========================================================================
    // 6. CAMERA TRANSITIONS & RESPONSIVE RESIZE
    // =========================================================================
    let camAnim = null;
    controls.addEventListener('start', () => {
        camAnim = null;
    });

    function goToPreset(name, instant = false) {
        const preset = CAMERA_PRESETS[name] || CAMERA_PRESETS.overview;
        const { pos: endPos, target: endTarget } = adaptPresetPosition(preset);
        if (instant) {
            camAnim = null;
            camera.position.copy(endPos);
            controls.target.copy(endTarget);
            controls.update();
            return;
        }
        camAnim = {
            startPos: camera.position.clone(),
            endPos,
            startTarget: controls.target.clone(),
            endTarget,
            elapsed: 0,
            duration: 0.8,
        };
    }

    function resize() {
        const parent = canvas.parentElement || document.body;
        const w = Math.max(1, parent.clientWidth);
        const h = Math.max(1, parent.clientHeight);
        activeAspect = w / h;
        renderer.setSize(w, h, false);
        camera.aspect = activeAspect;
        camera.updateProjectionMatrix();
    }
    resize();
    goToPreset('overview', true);

    let door1Progress = 1;
    let door2Progress = 1;
    let wallClock = 0;

    function updateWaterGeometry(waterY, t) {
        const xL = riverLeftXAt(waterY);
        const xR = riverRightXAt(waterY);
        const width = Math.max(1, xR - xL);
        const midX = (xL + xR) / 2;

        const pos = waterTopGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const [nx, nz] = waterBaseXZ[i];
            const wx = midX + nx * width;
            const edgeFade = Math.min(1, (0.5 - Math.abs(nx)) * 6.0);
            const ripple =
                (Math.sin(wx * 0.55 + t * 2.1) * 0.08 +
                    Math.cos(nz * 0.48 - t * 1.7) * 0.06 +
                    Math.sin((wx + nz) * 0.9 + t * 3.1) * 0.03) *
                edgeFade;
            pos.setXYZ(i, wx, waterY + ripple, nz);
        }
        pos.needsUpdate = true;
        waterTopGeo.computeVertexNormals();

        waterNormalTex.offset.set(t * 0.02, -t * 0.06);

        const updateFace = (geo, z) => {
            const arr = geo.attributes.position.array;
            arr[0] = xL;
            arr[1] = waterY;
            arr[2] = z;
            arr[3] = xR;
            arr[4] = waterY;
            arr[5] = z;
            arr[6] = BANK_RIGHT_TOE_X;
            arr[7] = RIVER_BED_Y + 0.02;
            arr[8] = z;
            arr[9] = xL;
            arr[10] = waterY;
            arr[11] = z;
            arr[12] = BANK_RIGHT_TOE_X;
            arr[13] = RIVER_BED_Y + 0.02;
            arr[14] = z;
            arr[15] = BANK_LEFT_TOE_X;
            arr[16] = RIVER_BED_Y + 0.02;
            arr[17] = z;
            geo.attributes.position.needsUpdate = true;
            geo.computeVertexNormals();
        };
        updateFace(waterFrontGeo, HALF_DEPTH - 0.02);
        updateFace(waterBackGeo, -(HALF_DEPTH - 0.02));

        meniscusLine.scale.x = width;
        meniscusLine.position.set(midX, waterY - 0.04, HALF_DEPTH + 0.02);
    }

    function updateScene(state, dtSec) {
        wallClock += dtSec;

        if (camAnim) {
            camAnim.elapsed += dtSec;
            const u = Math.min(1, camAnim.elapsed / camAnim.duration);
            const ease = 1 - Math.pow(1 - u, 3);
            camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
            controls.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
            if (u >= 1) camAnim = null;
        }
        controls.update();

        // Separate hinged enclosure doors driven by physics state
        const targetDoor1 = state.box1Open ? 1 : 0;
        const targetDoor2 = state.box2Open ? 1 : 0;
        const lerpRate = Math.min(1, dtSec * 7.5);
        door1Progress += (targetDoor1 - door1Progress) * lerpRate;
        door2Progress += (targetDoor2 - door2Progress) * lerpRate;
        box1.doorPivot.rotation.y = door1Progress * 1.92;
        box2.doorPivot.rotation.y = -door2Progress * 1.92;

        // Tamper Switch NC levers: pressed flat inward when closed, sprung outward when open!
        box1.tamperLever.rotation.x = 0.08 + door1Progress * 0.55;
        box2.tamperLever.rotation.x = 0.08 + door2Progress * 0.55;

        const updateTamperLed = (ledMat, tripped) => {
            if (state.maintenanceMode) {
                ledMat.color.set('#f59e0b');
                ledMat.emissive.set('#d97706');
                ledMat.emissiveIntensity = 1.0;
            } else if (tripped) {
                const blink = Math.sin(wallClock * 16) > 0 ? 3.2 : 0.4;
                ledMat.color.set('#ef4444');
                ledMat.emissive.set('#dc2626');
                ledMat.emissiveIntensity = blink;
            } else {
                ledMat.color.set('#22c55e');
                ledMat.emissive.set('#16a34a');
                ledMat.emissiveIntensity = 1.25;
            }
        };
        updateTamperLed(box1.tamperLedMat, state.tamperBox1);
        updateTamperLed(box2.tamperLedMat, state.tamperBox2);

        // PIR detection cone visual feedback
        if (state.maintenanceMode) {
            pirConeMat.opacity = 0;
        } else if (state.pirTriggered) {
            pirConeMat.color.set(
                state.securityStatus === 'VANDALISME' || state.securityStatus === 'TAMPER_DARURAT'
                    ? '#dc2626'
                    : '#f97316'
            );
            pirConeMat.opacity = 0.16 + 0.08 * Math.sin(wallClock * 9.0);
        } else {
            pirConeMat.color.set('#0f766e');
            pirConeMat.opacity = 0.055;
        }

        // Local piezo buzzer acoustic rings (yellow-amber, distinct from Tiang 2 red flood siren!)
        if (state.localBuzzerActive) {
            for (const bw of buzzerWaves) {
                const u = (wallClock * 3.0 + bw.phase) % 1;
                bw.mesh.position.y = -0.78 - u * 2.4;
                const s = 0.55 + u * 2.1;
                bw.mesh.scale.set(s, s, 1);
                bw.mesh.material.opacity = (1 - u) * 0.85;
            }
        } else {
            for (const bw of buzzerWaves) bw.mesh.material.opacity = 0;
        }

        // ESP32-CAM snapshot capture flash
        if (state.camFlashAge < SECURITY_THRESHOLDS.camFlashSec) {
            const flashAmt = Math.pow(1 - state.camFlashAge / SECURITY_THRESHOLDS.camFlashSec, 2);
            camFlashSprite.material.opacity = flashAmt;
            camFlashLight.intensity = flashAmt * 28;
        } else {
            camFlashSprite.material.opacity = 0;
            camFlashLight.intensity = 0;
        }

        // Minimalist intruder silhouette animation
        if (state.intruderActive) {
            intruderGroup.visible = true;
            const p = state.intruderProgress;
            const targetX = state.intruderMode === 'tamper' ? POLE1_X - 1.2 : POLE1_X + 0.9;
            const targetZ = state.intruderMode === 'tamper' ? BOX_Z + 5.6 : BOX_Z + 7.4;
            const startX = 9.0;
            const startZ = 11.4;
            const ix = startX + (targetX - startX) * p;
            const iz = startZ + (targetZ - startZ) * p;
            const bob =
                state.intruderPhase === 'approaching' || state.intruderPhase === 'retreating'
                    ? Math.abs(Math.sin(wallClock * 9.5)) * 0.22
                    : 0;
            intruderGroup.position.set(ix, PAD_TOP_Y + bob, iz);
            intruderGroup.rotation.y = Math.atan2(POLE1_X - ix, BOX_Z - iz);
            const reach = state.intruderMode === 'tamper' && p > 0.72 ? -1.75 : 0.1;
            rightArmPivot.rotation.x += (reach - rightArmPivot.rotation.x) * Math.min(1, dtSec * 8);
        } else {
            intruderGroup.visible = false;
            rightArmPivot.rotation.x = 0;
        }

        // River water height & gentle waves
        const waterY = waterYFromDistanceCm(state.trueWaterDistanceCm);
        updateWaterGeometry(waterY, wallClock);

        if (state.status === 'AWAS' || state.alarmActive) {
            waterTopMat.color.set('#1f7a9c');
        } else if (state.status === 'SIAGA') {
            waterTopMat.color.set('#228cb0');
        } else {
            waterTopMat.color.set('#2596be');
        }

        // Float switch bob moves physically along stem (capped cleanly below lower hex nut!)
        floatBob.position.y = floatRestY + (floatWetY - floatRestY) * state.floatLift;
        floatGlowMat.opacity = state.floatWet ? 0.5 + 0.35 * Math.sin(wallClock * 7) : 0;

        // Floating debris log (Anomali Sampah)
        let targetEchoY = waterY;
        if (state.debrisActive) {
            debrisGroup.visible = true;
            const zPos = -11.5 + state.debrisPosition * 11.5;
            debrisGroup.position.set(
                PROBE_X + Math.sin(wallClock * 1.6) * 0.2,
                waterY + 0.3 + Math.sin(wallClock * 2.5) * 0.08,
                zPos
            );
            debrisGroup.rotation.z = Math.sin(wallClock * 1.8) * 0.05;
            if (state.debrisUnderProbe) targetEchoY = waterYFromDistanceCm(24);
        } else {
            debrisGroup.visible = false;
        }

        // Ultrasonic cone & animated cyan ping / purple echo rings
        const probeFaceY = PROBE_Y - 1.3;
        const beamH = Math.max(1.0, probeFaceY - targetEchoY);
        ultraCone.scale.set(1, beamH, 1);
        ultraCone.position.set(PROBE_X, targetEchoY + beamH / 2, 0);
        ultraConeMat.color.set(state.blindZoneActive ? '#dc2626' : '#0891b2');
        ultraConeMat.opacity = state.debrisUnderProbe ? 0.14 : 0.08;

        for (let i = 0; i < 3; i++) {
            const p = (wallClock * 0.95 + i / 3) % 1;
            const pRing = pingRings[i];
            pRing.position.set(PROBE_X, probeFaceY - p * beamH, 0);
            const pScale = 0.55 + p * 2.15;
            pRing.scale.set(pScale, pScale, 1);
            pRing.material.opacity = (1 - p) * 0.62;

            const e = (wallClock * 0.95 + i / 3 + 0.5) % 1;
            const eRing = echoRings[i];
            eRing.position.set(PROBE_X, targetEchoY + e * beamH, 0);
            const eScale = 2.0 - e * 1.25;
            eRing.scale.set(eScale, eScale, 1);
            eRing.material.opacity = Math.sin(e * Math.PI) * 0.45;
        }

        // ESP-NOW wireless arcs & traveling packet dots
        if (state.espNowOnline) {
            linkCutGroup.visible = false;
            const pulse = Math.max(0, 1 - state.espNowPulseAge / 0.5);
            for (let i = 0; i < arcMeshes.length; i++) {
                const wave = Math.sin(wallClock * 6.5 - i * 1.05);
                arcMeshes[i].material.color.set('#f97316');
                arcMeshes[i].material.emissive.set('#ea580c');
                arcMeshes[i].material.emissiveIntensity = 0.45 + Math.max(0, wave) * 0.8 + pulse * 0.5;
                arcMeshes[i].material.opacity = 0.35 + Math.max(0, wave) * 0.58;
            }
            const isSecAlert = Boolean(state.lastSecurityEvent);
            const dotSpeed = isSecAlert ? 2.45 : 1.45;
            const dotColor = isSecAlert ? '#c026d3' : '#ea580c';
            for (let i = 0; i < packetDots.length; i++) {
                const u = (wallClock * dotSpeed + i / packetDots.length) % 1;
                packetDots[i].position.set(4.8 + u * 17.4, ESP_NOW_Y + Math.sin(u * Math.PI) * 2.4, BOX_Z + 0.2);
                packetDots[i].visible = true;
                packetDots[i].material.color.set(dotColor);
                packetDots[i].scale.setScalar((isSecAlert ? 1.05 : 0.85) + Math.sin(u * Math.PI) * 0.45);
            }
            gwLedMat.color.set(state.alarmActive ? '#ef4444' : '#22c55e');
            gwLedMat.emissive.set(state.alarmActive ? '#dc2626' : '#16a34a');
        } else {
            linkCutGroup.visible = true;
            for (const arc of arcMeshes) {
                arc.material.color.set('#94a3b8');
                arc.material.emissive.set('#64748b');
                arc.material.emissiveIntensity = 0;
                arc.material.opacity = 0.24;
            }
            for (const dot of packetDots) dot.visible = false;
            gwLedMat.color.set('#f59e0b');
            gwLedMat.emissive.set('#d97706');
        }

        // Lampu Strobo & Sirine Dual-Horn
        if (state.alarmActive) {
            const flash = Math.pow(0.5 + 0.5 * Math.sin(wallClock * 14.0), 2.0);
            strobeCoreMat.color.set('#dc2626');
            strobeCoreMat.emissiveIntensity = 1.6 + flash * 4.5;
            strobeLight.intensity = 6 + flash * 42;
            strobeHalo.material.opacity = 0.4 + flash * 0.58;
            const haloSize = 13 + flash * 8;
            strobeHalo.scale.set(haloSize, haloSize, 1);

            for (const w of sirenWaves) {
                const u = (wallClock * 1.85 + w.phase) % 1;
                w.mesh.position.x = w.side * (3.9 + u * 5.2);
                const s = 0.7 + u * 2.2;
                w.mesh.scale.set(s, s, 1);
                w.mesh.material.opacity = (1 - u) * 0.8;
            }
        } else {
            strobeCoreMat.color.set('#b8c4cf');
            strobeCoreMat.emissiveIntensity = 0;
            strobeLight.intensity = 0;
            strobeHalo.material.opacity = 0;
            for (const w of sirenWaves) w.mesh.material.opacity = 0;
        }

        renderer.render(scene, camera);
    }

    const tempVec = new THREE.Vector3();
    function projectCallouts() {
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        return CALLOUT_ANCHORS.map(anchor => {
            tempVec.set(...anchor.pos).project(camera);
            const visible =
                tempVec.z < 1 &&
                tempVec.x >= -1.05 &&
                tempVec.x <= 1.05 &&
                tempVec.y >= -1.05 &&
                tempVec.y <= 1.05;
            return {
                id: anchor.id,
                x: (tempVec.x * 0.5 + 0.5) * w,
                y: (-tempVec.y * 0.5 + 0.5) * h,
                visible,
            };
        });
    }

    // Real secondary OV2640 river camera positioned at Option 2 left glass viewport
    const SNAP_W = 320;
    const SNAP_H = 240;
    const ov2640Camera = new THREE.PerspectiveCamera(66, SNAP_W / SNAP_H, 0.3, 180);
    ov2640Camera.position.set(POLE1_X - 3.38, BOX1_Y + 2.2, BOX_Z + 0.65); // (-2.88, 29.7, 3.35)
    ov2640Camera.lookAt(-20.2, 9.5, 1.5);
    const snapTarget = new THREE.WebGLRenderTarget(SNAP_W, SNAP_H, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        type: THREE.UnsignedByteType,
    });
    const snapPixels = new Uint8Array(SNAP_W * SNAP_H * 4);
    const srgbLut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
        const l = i / 255;
        const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
        srgbLut[i] = Math.min(255, Math.max(0, Math.round(s * 255)));
    }

    function captureRiverSnapshot(targetCanvas, state) {
        if (!targetCanvas) return;
        const ctx = targetCanvas.getContext('2d');
        if (!ctx) return;

        // Hide ALL diegetic helper overlays so the snapshot resembles a real river camera photo
        const prevCone = ultraCone.visible;
        const prevPirCone = pirCone.visible;
        const prevPing = pingRings.map(r => r.visible);
        const prevEcho = echoRings.map(r => r.visible);
        const prevFlashSprite = camFlashSprite.visible;
        const prevEspNow = espNowGroup.visible;
        const prevDots = packetDots.map(d => d.visible);
        const prevCut = linkCutGroup.visible;
        const prevSiren = sirenWaves.map(w => w.mesh.visible);
        const prevBuzzer = buzzerWaves.map(w => w.mesh.visible);
        const prevTone = renderer.toneMapping;
        const prevClearColor = new THREE.Color();
        renderer.getClearColor(prevClearColor);
        const prevClearAlpha = renderer.getClearAlpha();

        ultraCone.visible = false;
        pirCone.visible = false;
        camFlashSprite.visible = false;
        espNowGroup.visible = false;
        linkCutGroup.visible = false;
        for (const r of pingRings) r.visible = false;
        for (const r of echoRings) r.visible = false;
        for (const d of packetDots) d.visible = false;
        for (const w of sirenWaves) w.mesh.visible = false;
        for (const w of buzzerWaves) w.mesh.visible = false;

        renderer.setClearColor('#f6f2eb', 1);
        renderer.setRenderTarget(snapTarget);
        renderer.clear();
        renderer.render(scene, ov2640Camera);
        renderer.readRenderTargetPixels(snapTarget, 0, 0, SNAP_W, SNAP_H, snapPixels);
        renderer.setRenderTarget(null);
        renderer.setClearColor(prevClearColor, prevClearAlpha);
        renderer.toneMapping = prevTone;

        ultraCone.visible = prevCone;
        pirCone.visible = prevPirCone;
        camFlashSprite.visible = prevFlashSprite;
        espNowGroup.visible = prevEspNow;
        linkCutGroup.visible = prevCut;
        pingRings.forEach((r, i) => (r.visible = prevPing[i]));
        echoRings.forEach((r, i) => (r.visible = prevEcho[i]));
        packetDots.forEach((d, i) => (d.visible = prevDots[i]));
        sirenWaves.forEach((w, i) => (w.mesh.visible = prevSiren[i]));
        buzzerWaves.forEach((w, i) => (w.mesh.visible = prevBuzzer[i]));

        // Flip Y and apply linear -> sRGB LUT
        const img = ctx.createImageData(SNAP_W, SNAP_H);
        const dst = img.data;
        for (let y = 0; y < SNAP_H; y++) {
            const srcRow = (SNAP_H - 1 - y) * SNAP_W * 4;
            const dstRow = y * SNAP_W * 4;
            for (let x = 0; x < SNAP_W * 4; x += 4) {
                dst[dstRow + x] = srgbLut[snapPixels[srcRow + x]];
                dst[dstRow + x + 1] = srgbLut[snapPixels[srcRow + x + 1]];
                dst[dstRow + x + 2] = srgbLut[snapPixels[srcRow + x + 2]];
                dst[dstRow + x + 3] = 255;
            }
        }
        ctx.putImageData(img, 0, 0);

        // Subtle CCTV / ESP32-CAM QVGA metadata overlay bar
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(0, SNAP_H - 26, SNAP_W, 26);
        ctx.fillStyle = '#f8fafc';
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.textBaseline = 'middle';
        const flt = state.floatWet ? 'BASAH' : 'KERING';
        ctx.fillText(
            `QVGA · ${state.measuredDistanceCm.toFixed(1)} cm · FLT:${flt} · ${state.status}`,
            8,
            SNAP_H - 13
        );
    }

    return {
        scene,
        camera,
        controls,
        renderer,
        resize,
        updateScene,
        goToPreset,
        projectCallouts,
        captureRiverSnapshot,
    };
}
