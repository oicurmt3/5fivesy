import * as THREE from './three.module.js';
import * as CANNON from './cannon-es.js';

const DIE_SIZE = 1.34;
const HALF = DIE_SIZE / 2;
const INNER_X = 4.55;
const INNER_Z = 2.72;
const WALL_T = 0.26;
const REST_GAP = DIE_SIZE + 0.34;
const LANE_GAP = 1.76;
const CORNER_RADIUS = 0.16;
const SLOT_NORMALS = [
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0, -1)
];
const DEFAULT_SLOTS = [2, 5, 1, 6, 3, 4];
const PIP_LAYOUT = {
    1: [[0.5, 0.5]],
    2: [[0.28, 0.28], [0.72, 0.72]],
    3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
    4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
    5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
    6: [[0.28, 0.25], [0.72, 0.25], [0.28, 0.5], [0.72, 0.5], [0.28, 0.75], [0.72, 0.75]]
};

function makeFaceTexture(value, held) {
    const size = 192;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = held ? '#8B0000' : '#fffdf8';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = held ? '#5a0000' : '#d8cfc4';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, size - 12, size - 12);
    if (value) {
        ctx.fillStyle = held ? '#ffffff' : '#2b2b2b';
        PIP_LAYOUT[value].forEach(([x, y]) => {
            ctx.beginPath();
            ctx.arc(x * size, y * size, 15, 0, Math.PI * 2);
            ctx.fill();
        });
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function makeDieMaterials(held, slots = DEFAULT_SLOTS) {
    // BoxGeometry groups: +x, -x, +y, -y, +z, -z
    return slots.map((value) => new THREE.MeshStandardMaterial({
        map: makeFaceTexture(value, held),
        roughness: 0.38,
        metalness: 0.04
    }));
}

function makeRoundedDieGeometry() {
    const geometry = new THREE.BoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 8, 8, 8);
    const position = geometry.attributes.position;
    const half = HALF;
    const inner = half - CORNER_RADIUS;
    const vertex = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
        vertex.fromBufferAttribute(position, i);
        const sx = vertex.x < 0 ? -1 : 1;
        const sy = vertex.y < 0 ? -1 : 1;
        const sz = vertex.z < 0 ? -1 : 1;
        const ax = Math.abs(vertex.x);
        const ay = Math.abs(vertex.y);
        const az = Math.abs(vertex.z);
        const cx = Math.max(ax - inner, 0);
        const cy = Math.max(ay - inner, 0);
        const cz = Math.max(az - inner, 0);
        const len = Math.hypot(cx, cy, cz);
        if (len > 0) {
            vertex.x = sx * (Math.min(ax, inner) + (cx / len) * CORNER_RADIUS);
            vertex.y = sy * (Math.min(ay, inner) + (cy / len) * CORNER_RADIUS);
            vertex.z = sz * (Math.min(az, inner) + (cz / len) * CORNER_RADIUS);
            position.setXYZ(i, vertex.x, vertex.y, vertex.z);
        }
    }
    geometry.computeVertexNormals();
    return geometry;
}

function randomQuat() {
    const q = new CANNON.Quaternion();
    q.setFromEuler(Math.random() * Math.PI * 2, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2);
    return q;
}

function upSlotFromQuat(quat) {
    let best = 2;
    let bestY = -Infinity;
    const world = new THREE.Vector3();
    SLOT_NORMALS.forEach((normal, index) => {
        world.copy(normal).applyQuaternion(quat);
        if (world.y > bestY) {
            bestY = world.y;
            best = index;
        }
    });
    return best;
}

function quatWithSlotUp(slot, current) {
    const world = SLOT_NORMALS[slot].clone().applyQuaternion(current).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const correction = new THREE.Quaternion().setFromUnitVectors(world, up);
    return correction.multiply(current.clone());
}

function makeFeltTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1f6b45';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 9000; i++) {
        const shade = 70 + Math.floor(Math.random() * 70);
        ctx.fillStyle = `rgba(${18 + Math.floor(shade / 6)}, ${shade}, ${36 + Math.floor(shade / 5)}, 0.28)`;
        ctx.fillRect(Math.random() * size, Math.random() * size, 1.4, 1.4);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(6, 4);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function makeWoodTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#6a3b22';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
        const wave = Math.sin(y * 0.18) * 10 + Math.sin(y * 0.05) * 8;
        ctx.fillStyle = `rgba(${90 + wave}, ${48 + wave / 2}, ${24}, 0.35)`;
        ctx.fillRect(0, y, size, 1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(4, 1);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function makeBlobTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    gradient.addColorStop(0.55, 'rgba(0, 0, 0, 0.18)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function copyBodyToMesh(die) {
    die.mesh.position.set(die.body.position.x, die.body.position.y, die.body.position.z);
    die.mesh.quaternion.set(
        die.body.quaternion.x,
        die.body.quaternion.y,
        die.body.quaternion.z,
        die.body.quaternion.w
    );
    if (die.blob) {
        const lift = Math.max(0, die.body.position.y - HALF);
        die.blob.position.set(die.body.position.x, 0.012, die.body.position.z);
        const spread = 1 + Math.min(lift, 2.4) * 0.18;
        die.blob.scale.set(spread, spread, 1);
        die.blob.material.opacity = Math.max(0.18, 0.72 - lift * 0.22);
    }
}

function setBodyQuatFromMesh(die) {
    die.body.quaternion.set(
        die.mesh.quaternion.x,
        die.mesh.quaternion.y,
        die.mesh.quaternion.z,
        die.mesh.quaternion.w
    );
}

export async function createDiceTray(container, options = {}) {
    const onDieClick = options.onDieClick || (() => {});
    const canvas = document.createElement('canvas');
    canvas.id = 'dice-canvas';
    canvas.setAttribute('aria-label', '3D dice tray');
    container.appendChild(canvas);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    if (!renderer.getContext()) {
        renderer.dispose();
        canvas.remove();
        throw new Error('WebGL unavailable');
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
    camera.position.set(0, 7.35, 4.15);
    camera.lookAt(0, 0.22, 0);

    scene.add(new THREE.HemisphereLight(0xfff4e8, 0x1c4a32, 0.82));
    const sun = new THREE.DirectionalLight(0xfff6ea, 1.22);
    sun.position.set(3.2, 9.5, 4.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 22;
    sun.shadow.camera.left = -6;
    sun.shadow.camera.right = 6;
    sun.shadow.camera.top = 6;
    sun.shadow.camera.bottom = -6;
    scene.add(sun);

    const outerX = INNER_X + WALL_T;
    const outerZ = INNER_Z + WALL_T;
    const trayWidth = outerX * 2;
    const trayDepth = outerZ * 2;

    const woodMat = new THREE.MeshStandardMaterial({
        map: makeWoodTexture(),
        color: 0xffffff,
        roughness: 0.62,
        metalness: 0.04
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(trayWidth + 0.04, 0.22, trayDepth + 0.04), woodMat);
    base.position.y = -0.12;
    base.receiveShadow = true;
    base.castShadow = true;
    scene.add(base);

    const feltMat = new THREE.MeshStandardMaterial({
        map: makeFeltTexture(),
        color: 0xffffff,
        roughness: 0.96,
        metalness: 0
    });
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(INNER_X * 2, INNER_Z * 2), feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = 0.002;
    felt.receiveShadow = true;
    scene.add(felt);

    const rimH = 0.46;
    const rimY = rimH / 2;
    const railFront = new THREE.Mesh(new THREE.BoxGeometry(trayWidth, rimH, WALL_T * 2), woodMat);
    railFront.position.set(0, rimY, INNER_Z + WALL_T);
    railFront.castShadow = true;
    railFront.receiveShadow = true;
    const railBack = railFront.clone();
    railBack.position.z = -(INNER_Z + WALL_T);
    const railLeft = new THREE.Mesh(new THREE.BoxGeometry(WALL_T * 2, rimH, INNER_Z * 2), woodMat);
    railLeft.position.set(-(INNER_X + WALL_T), rimY, 0);
    railLeft.castShadow = true;
    railLeft.receiveShadow = true;
    const railRight = railLeft.clone();
    railRight.position.x = INNER_X + WALL_T;
    scene.add(railFront, railBack, railLeft, railRight);

    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -32, 0) });
    world.allowSleep = true;
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.defaultContactMaterial.friction = 0.32;
    world.defaultContactMaterial.restitution = 0.3;

    const floorBody = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    floorBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(floorBody);

    function addWall(x, y, z, hx, hy, hz) {
        const wall = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)) });
        wall.position.set(x, y, z);
        world.addBody(wall);
    }
    addWall(0, 3.4, -(INNER_Z + WALL_T), INNER_X + WALL_T, 3.6, WALL_T);
    addWall(0, 3.4, INNER_Z + WALL_T, INNER_X + WALL_T, 3.6, WALL_T);
    addWall(-(INNER_X + WALL_T), 3.4, 0, WALL_T, 3.6, INNER_Z + WALL_T);
    addWall(INNER_X + WALL_T, 3.4, 0, WALL_T, 3.6, INNER_Z + WALL_T);
    addWall(0, 7.4, 0, INNER_X + WALL_T, 0.2, INNER_Z + WALL_T);

    const dice = [];
    const dieShape = new CANNON.Box(new CANNON.Vec3(HALF, HALF, HALF));
    const dieGeometry = makeRoundedDieGeometry();
    const blobTexture = makeBlobTexture();
    for (let i = 0; i < 5; i++) {
        const mesh = new THREE.Mesh(dieGeometry, makeDieMaterials(false));
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.index = i;
        scene.add(mesh);
        const blob = new THREE.Mesh(
            new THREE.PlaneGeometry(DIE_SIZE * 1.35, DIE_SIZE * 1.35),
            new THREE.MeshBasicMaterial({
                map: blobTexture,
                transparent: true,
                depthWrite: false,
                opacity: 0.7
            })
        );
        blob.rotation.x = -Math.PI / 2;
        blob.position.y = 0.012;
        scene.add(blob);
        const slots = DEFAULT_SLOTS.slice();

        const body = new CANNON.Body({
            mass: 1.1,
            shape: dieShape,
            allowSleep: true,
            sleepSpeedLimit: 0.08,
            sleepTimeLimit: 0.7,
            linearDamping: 0.1,
            angularDamping: 0.08
        });
        body.position.set((i - 2) * REST_GAP, HALF, 0);
        world.addBody(body);
        dice.push({ mesh, body, blob, held: false, materialsHeld: false, slots });
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let interactive = false;
    let rolling = false;
    let disposed = false;

        function resize() {
        const width = Math.max(container.clientWidth, 1);
        const height = Math.max(container.clientHeight, 1);
        camera.aspect = width / height;
        // Stay close on desktop; pull back only when a narrow tray would crop the dice.
        const fit = camera.aspect >= 1.85 ? 1.22 : Math.min(1.58, 2.02 / camera.aspect);
        camera.position.set(0, 7.35 * fit, 4.15 * fit);
        camera.lookAt(0, 0.22, 0);
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
    }

    function applyHeldLook(die) {
        if (die.materialsHeld === die.held) return;
        die.mesh.material.forEach((mat) => {
            if (mat.map) mat.map.dispose();
            mat.dispose();
        });
        die.mesh.material = makeDieMaterials(die.held, die.slots);
        die.materialsHeld = die.held;
    }

    function setDieSlots(die, slots) {
        die.slots = slots.slice();
        die.materialsHeld = null;
        applyHeldLook(die);
    }

    function freezeHeld(die) {
        die.body.type = CANNON.Body.STATIC;
        die.body.mass = 0;
        die.body.velocity.setZero();
        die.body.angularVelocity.setZero();
        die.body.position.y = HALF + 0.18;
        die.body.updateMassProperties();
        applyHeldLook(die);
        copyBodyToMesh(die);
    }

    function unfreeze(die) {
        die.body.type = CANNON.Body.DYNAMIC;
        die.body.mass = 1.1;
        die.body.updateMassProperties();
        die.body.wakeUp();
        applyHeldLook(die);
    }

    function restIdle() {
        dice.forEach((die, i) => {
            die.held = false;
            unfreeze(die);
            setDieSlots(die, DEFAULT_SLOTS);
            die.body.position.set((i - 2) * REST_GAP, HALF, 0);
            die.body.quaternion.set(0, 0, 0, 1);
            die.body.velocity.setZero();
            die.body.angularVelocity.setZero();
            die.body.sleep();
            copyBodyToMesh(die);
        });
    }

    function pointerToNdc(event) {
        const rect = canvas.getBoundingClientRect();
        const src = event.changedTouches ? event.changedTouches[0] : event;
        pointer.x = ((src.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((src.clientY - rect.top) / rect.height) * 2 + 1;
    }

    let lastPickAt = 0;
    function onPointer(event) {
        if (!interactive || rolling) return;
        const now = Date.now();
        if (now - lastPickAt < 280) return;
        lastPickAt = now;
        event.preventDefault();
        pointerToNdc(event);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(dice.map((d) => d.mesh));
        if (hits.length) {
            onDieClick(hits[0].object.userData.index);
        }
    }

    canvas.addEventListener('pointerup', onPointer);
    canvas.addEventListener('click', onPointer);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    resize();
    restIdle();

    function containDie(die) {
        if (die.held || die.body.type === CANNON.Body.STATIC) return;
        const limitX = INNER_X - HALF - 0.08;
        const limitZ = INNER_Z - HALF - 0.18;
        if (die.body.position.x > limitX) {
            die.body.position.x = limitX;
            die.body.velocity.x = -Math.abs(die.body.velocity.x) * 0.45;
        } else if (die.body.position.x < -limitX) {
            die.body.position.x = -limitX;
            die.body.velocity.x = Math.abs(die.body.velocity.x) * 0.45;
        }
        if (die.body.position.z > limitZ) {
            die.body.position.z = limitZ;
            die.body.velocity.z = -Math.abs(die.body.velocity.z) * 0.45;
        } else if (die.body.position.z < -limitZ) {
            die.body.position.z = -limitZ;
            die.body.velocity.z = Math.abs(die.body.velocity.z) * 0.45;
        }
        if (die.body.position.y > 6.2) {
            die.body.position.y = 6.2;
            die.body.velocity.y = -Math.abs(die.body.velocity.y) * 0.3;
        }
    }

    function guideLane(die, index) {
        if (!rolling || die.held || die.body.type === CANNON.Body.STATIC) return;
        const lane = (index - 2) * LANE_GAP + (die.laneJitter || 0);
        const slackX = 0.14;
        const slackZ = 0.58;
        if (die.body.position.x > lane + slackX) {
            die.body.position.x = lane + slackX;
            die.body.velocity.x = -Math.abs(die.body.velocity.x) * 0.28;
        } else if (die.body.position.x < lane - slackX) {
            die.body.position.x = lane - slackX;
            die.body.velocity.x = Math.abs(die.body.velocity.x) * 0.28;
        }
        if (die.body.position.z > slackZ) {
            die.body.position.z = slackZ;
            die.body.velocity.z = -Math.abs(die.body.velocity.z) * 0.32;
        } else if (die.body.position.z < -slackZ) {
            die.body.position.z = -slackZ;
            die.body.velocity.z = Math.abs(die.body.velocity.z) * 0.32;
        }
    }

    const clock = new THREE.Clock();
    function animate() {
        if (disposed) return;
        requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.05);
        world.step(1 / 60, dt, 3);
        dice.forEach((die, index) => {
            containDie(die);
            guideLane(die, index);
        });
        dice.forEach(copyBodyToMesh);
        renderer.render(scene, camera);
    }
    animate();

    function wait(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function isQuiet(die) {
        if (die.held) return true;
        const v = die.body.velocity.length();
        const w = die.body.angularVelocity.length();
        const resting = die.body.position.y <= HALF + 0.06;
        return resting && v < 0.07 && w < 0.09;
    }

    async function settleDice() {
        const start = performance.now();
        let quietSince = 0;
        while (performance.now() - start < 7500) {
            if (dice.every(isQuiet)) {
                if (!quietSince) quietSince = performance.now();
                // Stay unlocked until every die has been still for a beat.
                if (performance.now() - quietSince > 650 && performance.now() - start > 1800) break;
            } else {
                quietSince = 0;
            }
            await wait(40);
        }
        const landed = [];
        dice.forEach((die) => {
            const current = new THREE.Quaternion(
                die.body.quaternion.x,
                die.body.quaternion.y,
                die.body.quaternion.z,
                die.body.quaternion.w
            );
            const upSlot = upSlotFromQuat(current);
            landed.push(die.slots[upSlot]);
            if (die.held) return;
            die.body.velocity.setZero();
            die.body.angularVelocity.setZero();
            // Keep the landing spot. Only settle onto the felt and square a cocked die.
            if (die.body.position.y < HALF) die.body.position.y = HALF;
            die.mesh.quaternion.copy(quatWithSlotUp(upSlot, current));
            setBodyQuatFromMesh(die);
            die.body.type = CANNON.Body.STATIC;
            die.body.mass = 0;
            die.body.updateMassProperties();
            copyBodyToMesh(die);
        });
        return landed;
    }

    return {
        setInteractive(value) {
            interactive = !!value;
            canvas.style.cursor = interactive ? 'pointer' : 'default';
        },
        setHeld(index, held) {
            const die = dice[index];
            if (!die) return;
            die.held = !!held;
            if (die.held) freezeHeld(die);
            else {
                unfreeze(die);
                die.body.position.y = HALF;
                die.body.sleep();
                copyBodyToMesh(die);
            }
        },
        async roll(heldFlags) {
            rolling = true;
            interactive = false;
            dice.forEach((die, i) => {
                die.held = !!heldFlags[i];
                if (die.held) {
                    freezeHeld(die);
                    return;
                }
                unfreeze(die);
                setDieSlots(die, DEFAULT_SLOTS);
                die.laneJitter = (Math.random() - 0.5) * 0.16;
                const lane = (i - 2) * LANE_GAP + die.laneJitter;
                die.body.position.set(lane, 2.5 + Math.random() * 0.7, (Math.random() - 0.5) * 0.45);
                die.body.quaternion.copy(randomQuat());
                die.body.velocity.set(
                    (Math.random() - 0.5) * 0.8,
                    0.2 + Math.random() * 0.7,
                    (Math.random() - 0.5) * 1.3
                );
                die.body.angularVelocity.set(
                    (Math.random() - 0.5) * 28,
                    (Math.random() - 0.5) * 26,
                    (Math.random() - 0.5) * 28
                );
                die.body.wakeUp();
            });
            const landed = await settleDice();
            rolling = false;
            return landed;
        },
        reset() {
            rolling = false;
            restIdle();
        },
        dispose() {
            disposed = true;
            resizeObserver.disconnect();
            canvas.removeEventListener('pointerup', onPointer);
            renderer.dispose();
            canvas.remove();
        }
    };
}
