/* ==========================================================================
   Amber & Oak — Interactive 3D Botanical Cafe Logic
   ========================================================================== */

// Global Variables
let scene, camera, renderer, composer;
let ambientLight, sunLight, mousePointLight;
let floor, arches, glassRoof, table, cupGroup, glowingFlowersGroup, petalsMesh;
let steamParticles, dustParticles;

let currentTheme = 'day'; // 'day' or 'night'
let scrollProgress = 0;
let mouseX = 0, mouseY = 0;
let targetMouseX = 0, targetMouseY = 0;
let isMobile = false;

// Loading State & Assets
let loadingManager, textureLoader;
let currentProgress = 0;
let siteRevealed = false;

// Raycasting & Interaction
const raycaster = new THREE.Raycaster();
const mouseVector = new THREE.Vector2();
let isCupHovered = false;
let isInteractingWithCup = false;
let previousMousePosition = { x: 0, y: 0 };
let cupAutoRotation = true;

// Particle arrays
let petalInstances = [];
const petalCount = 150;
const dustCount = 150;

// Cart System State
let cart = [];
let activeDrink = null;
let activePrice = 0.00;

// Camera Spline Path Nodes (X, Y, Z coordinates for sections)
const cameraPositions = [
    new THREE.Vector3(0, 4, 18),        // Section 1: Hero (Greenhouse entrance)
    new THREE.Vector3(0.01, 3.25, 0.55), // Section 2: Counter (Very close to coffee cup)
    new THREE.Vector3(-2.8, 3.2, -0.6),  // Section 3: Menu (Shift left for screen alignment)
    new THREE.Vector3(3.2, 3.8, -6),     // Section 4: Seating (View of the greenhouse interior)
    new THREE.Vector3(0, 8.5, 12)        // Section 5: Order/Footer (Bird's-eye view looking down)
];

const cameraTargets = [
    new THREE.Vector3(0, 3, 0),          // Hero target (look at door/center)
    new THREE.Vector3(0, 2.92, -2),      // Counter target (look at cup center)
    new THREE.Vector3(1.2, 2.5, -4),     // Menu target (look at background plants)
    new THREE.Vector3(-2, 2, -2),        // Seating target (look at velvet seats)
    new THREE.Vector3(0, 1.5, -3)        // Footer target (look down at entire cafe layout)
];

// GSAP Scroll Animation settings
const scrollData = { progress: 0 };

// Initialize Scene on Window Load
window.addEventListener('DOMContentLoaded', () => {
    checkDevice();
    initLoadingManager();
    initThree();
    createProceduralEnvironment();
    setupScrollInteractions();
    setupUIEventListeners();
    setupRaycastingListeners();
    animate();
});

// Detect Mobile Device
function checkDevice() {
    isMobile = window.innerWidth < 768;
}

/* ==========================================================================
   Loading Screen & Asset Tracking
   ========================================================================== */
function initLoadingManager() {
    loadingManager = new THREE.LoadingManager();
    textureLoader = new THREE.TextureLoader(loadingManager);

    loadingManager.onStart = (url, loaded, total) => {
        updateLoaderProgress(0);
    };

    loadingManager.onProgress = (url, loaded, total) => {
        // Calculate progress percentage
        const percent = (loaded / total) * 100;
        updateLoaderProgress(percent);
    };

    loadingManager.onLoad = () => {
        // Force update to 100% when finished
        updateLoaderProgress(100);
    };

    loadingManager.onError = (url) => {
        console.error('Error loading asset:', url);
        // Fallback to reveal site on asset error so page doesn't hang
        setTimeout(revealSite, 1000);
    };
}

function updateLoaderProgress(targetPercent) {
    // Interpolate progress smoothly using GSAP
    gsap.to({ val: currentProgress }, {
        val: targetPercent,
        duration: 0.8,
        ease: "power1.out",
        onUpdate: function() {
            currentProgress = this.targets()[0].val;

            // Update percentage text
            const pctText = document.getElementById('preloader-percentage');
            if (pctText) pctText.textContent = Math.round(currentProgress) + '%';

            // Update progress bar width
            const progressBarFill = document.getElementById('preloader-progress-fill');
            if (progressBarFill) progressBarFill.style.width = currentProgress + '%';

            // Update SVG coffee liquid height (y-offset goes from 75 to 35)
            const liquid = document.querySelector('.liquid-fill');
            if (liquid) {
                const liquidY = 75 - (currentProgress / 100) * 40;
                liquid.setAttribute('y', liquidY);
            }
        },
        onComplete: function() {
            if (currentProgress >= 99) {
                setTimeout(revealSite, 600); // Slight delay for aesthetic transition
            }
        }
    });
}

function revealSite() {
    if (siteRevealed) return;
    siteRevealed = true;

    const preloader = document.getElementById('preloader');
    if (preloader) {
        preloader.classList.add('loaded');
    }

    // Animate hero text entrance slide-up when curtains reveal
    gsap.from(".hero-content", {
        opacity: 0,
        y: 40,
        duration: 1.4,
        ease: "power3.out",
        delay: 0.4
    });
}

/* ==========================================================================
   Three.js Engine Setup
   ========================================================================== */
function initThree() {
    // 1. Scene & Fog
    scene = new THREE.Scene();
    // Warm, cream color fog for daylight mode
    scene.background = new THREE.Color(0xfcf9f5);
    scene.fog = new THREE.FogExp2(0xfcf9f5, 0.02);

    // 2. Camera
    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.copy(cameraPositions[0]);
    camera.lookAt(cameraTargets[0]);

    // 3. WebGL Renderer
    const container = document.getElementById('canvas-container');
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    container.appendChild(renderer.domElement);

    // 4. Custom Post-processing (Dreamy Bloom Filter)
    composer = new THREE.EffectComposer(renderer);
    const renderPass = new THREE.RenderPass(scene, camera);
    composer.addPass(renderPass);

    // UnrealBloomPass parameters: resolution, strength, radius, threshold
    const bloomPass = new THREE.UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.45,  // soft bloom intensity
        0.5,   // radius
        0.15   // threshold
    );
    composer.addPass(bloomPass);

    // 5. Lighting
    // Ambient Light (daytime baseline)
    ambientLight = new THREE.AmbientLight(0xfffdfa, 0.95);
    scene.add(ambientLight);

    // Directional Sun Light
    sunLight = new THREE.DirectionalLight(0xffffd9, 1.6);
    sunLight.position.set(12, 16, 8);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.bias = -0.001;
    scene.add(sunLight);

    // Mouse-Following Spot Light (Ambient lighting aura)
    mousePointLight = new THREE.PointLight(0xe8a855, 0.8, 14);
    mousePointLight.position.set(0, 4, 2);
    scene.add(mousePointLight);

    // Handle Window Resizing
    window.addEventListener('resize', onWindowResize);
}

// Window resize handler
function onWindowResize() {
    checkDevice();
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
}

/* ==========================================================================
   Procedural Textures & Assets Generation
   ========================================================================== */

// 1. Procedural Wood Grain Texture Generator
function generateWoodTexture(isBump = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    if (!isBump) {
        // Base wood warm tone
        ctx.fillStyle = '#613f28';
        ctx.fillRect(0, 0, 512, 512);
        
        // Draw wood grain lines
        ctx.strokeStyle = '#472d1a';
        ctx.lineWidth = 1.5;
        for (let r = 20; r < 900; r += 6) {
            ctx.beginPath();
            ctx.arc(-80, -80, r, 0, Math.PI * 2);
            ctx.stroke();
        }

        // Add oak wood knots and warm gradient shades
        const gradient = ctx.createRadialGradient(250, 250, 10, 250, 250, 300);
        gradient.addColorStop(0, 'rgba(80, 50, 30, 0.3)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 512, 512);

        // Add minor fine noise wood pores
        ctx.fillStyle = 'rgba(30, 18, 10, 0.1)';
        for (let i = 0; i < 4000; i++) {
            const rx = Math.random() * 512;
            const ry = Math.random() * 512;
            ctx.fillRect(rx, ry, 1, 3);
        }
    } else {
        // Bump Map variant (grayscale height map)
        ctx.fillStyle = '#808080';
        ctx.fillRect(0, 0, 512, 512);

        ctx.strokeStyle = '#404040';
        ctx.lineWidth = 1;
        for (let r = 20; r < 900; r += 6) {
            ctx.beginPath();
            ctx.arc(-80, -80, r, 0, Math.PI * 2);
            ctx.stroke();
        }
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        for (let i = 0; i < 4000; i++) {
            const rx = Math.random() * 512;
            const ry = Math.random() * 512;
            ctx.fillRect(rx, ry, 1, 2);
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1.5, 1.5);
    return texture;
}

// 2. Procedural Velvet Texture for Seating
function generateVelvetTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    
    // Warm velvet burgundy-caramel base
    ctx.fillStyle = '#4a1515';
    ctx.fillRect(0, 0, 128, 128);
    
    // Overlay heavy granular noise to mimic fabric pile roughness
    for (let i = 0; i < 15000; i++) {
        const x = Math.random() * 128;
        const y = Math.random() * 128;
        const colorVal = Math.floor(Math.random() * 30) - 15; // light and dark noise
        ctx.fillStyle = `rgba(${74 + colorVal}, ${21 + colorVal}, ${21 + colorVal}, 0.25)`;
        ctx.fillRect(x, y, 1.5, 1.5);
    }
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    return texture;
}

/* ==========================================================================
   Procedural Scene Building
   ========================================================================= */
function createProceduralEnvironment() {
    // 1. Greenhouse floor
    const woodColorMap = generateWoodTexture(false);
    const woodBumpMap = generateWoodTexture(true);

    const floorMat = new THREE.MeshStandardMaterial({
        map: woodColorMap,
        bumpMap: woodBumpMap,
        bumpScale: 0.03,
        roughness: 0.5,
        metalness: 0.1
    });

    const floorGeom = new THREE.PlaneGeometry(24, 60);
    floor = new THREE.Mesh(floorGeom, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0);
    floor.receiveShadow = true;
    scene.add(floor);

    // 2. Greenhouse Gold Frame (Arches) & Glass Shell
    arches = new THREE.Group();
    const archMat = new THREE.MeshStandardMaterial({
        color: 0xe8a855, // Gold color
        metalness: 0.88,
        roughness: 0.22,
        name: 'goldFrame'
    });

    // Generate arches along the depth (Z-axis)
    const totalArches = 9;
    const archSpacing = 6; // distance between arches
    const greenhouseRadius = 11;

    for (let i = 0; i < totalArches; i++) {
        const zPos = -24 + (i * archSpacing);
        // Torus represents the curved arch
        const archGeom = new THREE.TorusGeometry(greenhouseRadius, 0.15, 8, 48, Math.PI);
        const archMesh = new THREE.Mesh(archGeom, archMat);
        archMesh.position.set(0, 0, zPos);
        archMesh.castShadow = true;
        arches.add(archMesh);

        // Add structural support vertical pillars on sides
        const pillarGeom = new THREE.CylinderGeometry(0.12, 0.12, 2, 8);
        const leftPillar = new THREE.Mesh(pillarGeom, archMat);
        leftPillar.position.set(-greenhouseRadius, -1, zPos);
        const rightPillar = leftPillar.clone();
        rightPillar.position.x = greenhouseRadius;
        
        arches.add(leftPillar);
        arches.add(rightPillar);
    }
    scene.add(arches);

    // Glass Roof Panels
    const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.22,
        roughness: 0.05,
        metalness: 0.05,
        transmission: 0.95,
        thickness: 0.1,
        side: THREE.DoubleSide
    });
    // Semi-cylinder spanning the arches length
    const glassGeom = new THREE.CylinderGeometry(greenhouseRadius, greenhouseRadius, 54, 32, 1, true, 0, Math.PI);
    glassRoof = new THREE.Mesh(glassGeom, glassMat);
    // Align along Z-axis (pointing cylinder towards camera)
    glassRoof.rotation.x = Math.PI / 2;
    glassRoof.position.set(0, 0, 0);
    scene.add(glassRoof);

    // 3. Centerpiece Setup (Table & Cup)
    // Table Stand & Surface
    const tableGroup = new THREE.Group();
    tableGroup.position.set(0, 0, -2); // Positioned for Section 2 Focus

    const standGeom = new THREE.CylinderGeometry(0.15, 0.22, 2.3, 16);
    const standMesh = new THREE.Mesh(standGeom, archMat);
    standMesh.position.y = 1.15;
    standMesh.castShadow = true;
    tableGroup.add(standMesh);

    // Tabletop
    const tabletopGeom = new THREE.CylinderGeometry(2.2, 2.2, 0.12, 48);
    const tabletopMesh = new THREE.Mesh(tabletopGeom, floorMat);
    tabletopMesh.position.y = 2.36;
    tabletopMesh.castShadow = true;
    tabletopMesh.receiveShadow = true;
    tableGroup.add(tabletopMesh);

    // Table Gold Edge Border
    const rimGeom = new THREE.TorusGeometry(2.2, 0.05, 8, 48);
    const rimMesh = new THREE.Mesh(rimGeom, archMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 2.36;
    tableGroup.add(rimMesh);
    scene.add(tableGroup);

    // Ceramic Coffee Cup (Lathe geometry shape)
    cupGroup = new THREE.Group();
    cupGroup.position.set(0, 2.42, -2); // sits on tabletop

    const points = [];
    // Outline curve for a wide modern latte cup
    points.push(new THREE.Vector2(0.001, 0));
    points.push(new THREE.Vector2(0.28, 0));
    points.push(new THREE.Vector2(0.32, 0.05));
    points.push(new THREE.Vector2(0.44, 0.2));
    points.push(new THREE.Vector2(0.55, 0.45));
    points.push(new THREE.Vector2(0.58, 0.58));
    points.push(new THREE.Vector2(0.56, 0.58)); // rim thickness
    points.push(new THREE.Vector2(0.53, 0.50));
    points.push(new THREE.Vector2(0.40, 0.2));
    points.push(new THREE.Vector2(0.26, 0.05));
    points.push(new THREE.Vector2(0.001, 0.04));

    const cupGeom = new THREE.LatheGeometry(points, 48);
    const ceramicMat = new THREE.MeshStandardMaterial({
        color: 0xfcfcfc,
        roughness: 0.05,
        metalness: 0.1,
        name: 'ceramic'
    });
    const cupMesh = new THREE.Mesh(cupGeom, ceramicMat);
    cupMesh.castShadow = true;
    cupMesh.receiveShadow = true;
    cupGroup.add(cupMesh);

    // Gold handle
    const handleGeom = new THREE.TorusGeometry(0.2, 0.06, 12, 24, Math.PI * 1.3);
    const handleMesh = new THREE.Mesh(handleGeom, archMat);
    handleMesh.position.set(0.42, 0.3, 0);
    handleMesh.rotation.z = -Math.PI / 6;
    handleMesh.castShadow = true;
    cupGroup.add(handleMesh);

    // Coffee Liquid (Caramel Brown disc inside cup)
    const liquidGeom = new THREE.CylinderGeometry(0.50, 0.46, 0.04, 32);
    const liquidMat = new THREE.MeshStandardMaterial({
        color: 0x4a2a16, // Rich dark coffee brown
        roughness: 0.08,
        metalness: 0.05
    });
    const liquidMesh = new THREE.Mesh(liquidGeom, liquidMat);
    liquidMesh.position.y = 0.52;
    cupGroup.add(liquidMesh);

    // Liquid glowing Amber Latte swirl (simple details inside cup)
    const swirlGeom = new THREE.RingGeometry(0.1, 0.35, 32);
    const swirlMat = new THREE.MeshBasicMaterial({
        color: 0xe8a855,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide
    });
    const swirlMesh = new THREE.Mesh(swirlGeom, swirlMat);
    swirlMesh.rotation.x = Math.PI / 2;
    swirlMesh.position.y = 0.541;
    cupGroup.add(swirlMesh);

    scene.add(cupGroup);

    // 4. Steam Particles (emitting from the warm cup)
    const steamGeom = new THREE.BufferGeometry();
    const steamPos = new Float32Array(30 * 3);
    for(let i=0; i<30; i++) {
        steamPos[i*3] = (Math.random() - 0.5) * 0.2;
        steamPos[i*3+1] = 3.0 + Math.random() * 1.5;
        steamPos[i*3+2] = -2.0 + (Math.random() - 0.5) * 0.2;
    }
    steamGeom.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
    const steamMat = new THREE.PointsMaterial({
        color: 0xf6e8df,
        size: isMobile ? 0.25 : 0.18,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    steamParticles = new THREE.Points(steamGeom, steamMat);
    scene.add(steamParticles);

    // 5. Bioluminescent Glowing Botanical Plants Group
    glowingFlowersGroup = new THREE.Group();
    const flowerStemMat = new THREE.MeshStandardMaterial({ color: 0x3d4f45, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4a5d52, roughness: 0.8, side: THREE.DoubleSide });
    
    // Petals Material with high emissive texture settings for soft bioluminescence
    const glowingCoreMat = new THREE.MeshStandardMaterial({
        color: 0xe8a855,
        emissive: 0xe8a855,
        emissiveIntensity: 1.8,
        roughness: 0.1,
        name: 'biolumBloom'
    });

    const flowerCount = 8;
    for (let i = 0; i < flowerCount; i++) {
        const flowerGroup = new THREE.Group();
        
        // Stagger placement coordinates along borders
        const zLoc = -20 + (i * 5.2);
        const xLoc = (i % 2 === 0) ? -4.2 : 4.2;
        flowerGroup.position.set(xLoc, 0, zLoc);

        // Curved plant stalk
        const stalkRadius = 0.05;
        const stalkHeight = 1.6 + Math.random() * 0.6;
        const stalkGeom = new THREE.CylinderGeometry(stalkRadius*0.6, stalkRadius, stalkHeight, 8);
        const stalkMesh = new THREE.Mesh(stalkGeom, flowerStemMat);
        stalkMesh.position.y = stalkHeight / 2;
        stalkMesh.rotation.z = (i % 2 === 0) ? 0.18 : -0.18;
        stalkMesh.castShadow = true;
        flowerGroup.add(stalkMesh);

        // Hanging bell leaves / Glowing flowers at top
        const bloomCore = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), glowingCoreMat);
        // Position at tip of stalk
        const tipOffset = (i % 2 === 0) ? -0.15 : 0.15;
        bloomCore.position.set(tipOffset, stalkHeight - 0.05, 0);
        flowerGroup.add(bloomCore);

        // Tiny floating spores particles emission points
        const sporeLight = new THREE.PointLight(0xe8a855, 0.4, 4);
        sporeLight.position.copy(bloomCore.position);
        flowerGroup.add(sporeLight);

        // Add 2 structured flat leaves along stalk
        const leafGeom = new THREE.ConeGeometry(0.18, 0.6, 4);
        const leaf1 = new THREE.Mesh(leafGeom, leafMat);
        leaf1.position.set(tipOffset*0.5, stalkHeight * 0.4, 0.1);
        leaf1.rotation.set(0.4, 0, i % 2 === 0 ? 0.6 : -0.6);
        flowerGroup.add(leaf1);

        const leaf2 = leaf1.clone();
        leaf2.position.set(-tipOffset*0.3, stalkHeight * 0.7, -0.1);
        leaf2.rotation.set(-0.4, 0.5, i % 2 === 0 ? -0.4 : 0.4);
        flowerGroup.add(leaf2);

        glowingFlowersGroup.add(flowerGroup);
    }
    scene.add(glowingFlowersGroup);

    // 6. Cozy Seating Backdrop (Chairs & background tables)
    const backgroundSeating = new THREE.Group();
    backgroundSeating.position.set(0, 0, -8); // Deeper back in the scene

    const velvetMat = new THREE.MeshStandardMaterial({
        map: generateVelvetTexture(),
        roughness: 0.7,
        metalness: 0.1
    });

    // Create 2 cozy velvet sofa pods on the sides
    const sofaSymmetry = [-5, 5];
    sofaSymmetry.forEach(xPos => {
        const pod = new THREE.Group();
        pod.position.set(xPos, 0, 0);

        // Base frame (warm oak wood)
        const baseGeom = new THREE.BoxGeometry(2.4, 0.3, 2.4);
        const baseMesh = new THREE.Mesh(baseGeom, floorMat);
        baseMesh.position.y = 0.15;
        baseMesh.castShadow = true;
        pod.add(baseMesh);

        // Back rest
        const backGeom = new THREE.BoxGeometry(2.4, 1.4, 0.3);
        const backMesh = new THREE.Mesh(backGeom, floorMat);
        backMesh.position.set(0, 0.85, -1.05);
        backMesh.castShadow = true;
        pod.add(backMesh);

        // Velvet seat cushion
        const seatGeom = new THREE.BoxGeometry(2.1, 0.4, 2.1);
        const seatMesh = new THREE.Mesh(seatGeom, velvetMat);
        seatMesh.position.set(0, 0.45, 0.05);
        seatMesh.castShadow = true;
        pod.add(seatMesh);

        // Velvet back cushion
        const cushionGeom = new THREE.BoxGeometry(2.1, 0.9, 0.25);
        const cushionMesh = new THREE.Mesh(cushionGeom, velvetMat);
        cushionMesh.position.set(0, 0.9, -0.85);
        cushionMesh.castShadow = true;
        pod.add(cushionMesh);

        // Cozy ambient light source above the seating pod
        const seatLighter = new THREE.PointLight(0xfff5e6, 0.35, 6);
        seatLighter.position.set(0, 3, 0);
        pod.add(seatLighter);

        backgroundSeating.add(pod);
    });
    scene.add(backgroundSeating);

    // 7. Instanced Drifting Flower Petals
    const petalBaseGeom = new THREE.PlaneGeometry(0.24, 0.32, 2, 2);
    // Bend the petal plane slightly for dynamic lighting catches
    const posAttr = petalBaseGeom.attributes.position;
    for (let idx = 0; idx < posAttr.count; idx++) {
        let x = posAttr.getX(idx);
        let y = posAttr.getY(idx);
        if (Math.abs(x) < 0.05 && Math.abs(y) < 0.05) {
            posAttr.setZ(idx, 0.06); // pull core forward
        }
    }
    petalBaseGeom.computeVertexNormals();

    const ballTexture = textureLoader.load('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r128/examples/textures/sprites/ball.png');
    const petalMat = new THREE.MeshStandardMaterial({
        map: ballTexture,
        alphaTest: 0.05,
        transparent: true,
        color: 0xffffff, // multiplies by instance color
        roughness: 0.65,
        metalness: 0.05,
        side: THREE.DoubleSide
    });

    const activePetals = isMobile ? Math.floor(petalCount / 3) : petalCount;
    petalsMesh = new THREE.InstancedMesh(petalBaseGeom, petalMat, activePetals);

    const colors = [
        new THREE.Color(0xe8b4b8), // Blush Pink
        new THREE.Color(0xf6e8df), // Cream Ivory
        new THREE.Color(0x8fa89b), // Sage Green
        new THREE.Color(0xe8a855)  // Warm Honey Amber
    ];

    const tempObj = new THREE.Object3D();
    for (let k = 0; k < activePetals; k++) {
        let x = (Math.random() - 0.5) * 16;
        let y = 1.0 + Math.random() * 8;
        let z = (Math.random() - 0.5) * 44;

        tempObj.position.set(x, y, z);
        tempObj.rotation.set(Math.random()*Math.PI, Math.random()*Math.PI, Math.random()*Math.PI);
        let scale = 0.55 + Math.random() * 0.65;
        tempObj.scale.set(scale, scale, scale);
        tempObj.updateMatrix();
        
        petalsMesh.setMatrixAt(k, tempObj.matrix);
        // Apply unique color
        const randomColor = colors[Math.floor(Math.random() * colors.length)];
        petalsMesh.setColorAt(k, randomColor);

        petalInstances.push({
            position: new THREE.Vector3(x, y, z),
            rotation: new THREE.Vector3(Math.random()*Math.PI, Math.random()*Math.PI, Math.random()*Math.PI),
            scale: scale,
            speedY: 0.008 + Math.random() * 0.015,
            speedX: 0.003 + Math.random() * 0.008,
            speedZ: 0.005 + Math.random() * 0.012,
            rotSpeed: new THREE.Vector3(
                0.005 + Math.random() * 0.01,
                0.006 + Math.random() * 0.012,
                0.004 + Math.random() * 0.008
            ),
            windPhase: Math.random() * 200
        });
    }
    scene.add(petalsMesh);

    // 8. Glowing Dust / Pollen particles
    const dustGeom = new THREE.BufferGeometry();
    const activeDust = isMobile ? Math.floor(dustCount / 2) : dustCount;
    const dustPos = new Float32Array(activeDust * 3);
    for (let j = 0; j < activeDust; j++) {
        dustPos[j*3] = (Math.random() - 0.5) * 16;
        dustPos[j*3+1] = 0.5 + Math.random() * 9;
        dustPos[j*3+2] = (Math.random() - 0.5) * 40;
    }
    dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const sparkTexture = textureLoader.load('https://cdn.jsdelivr.net/gh/mrdoob/three.js@r128/examples/textures/sprites/spark1.png');
    const dustMat = new THREE.PointsMaterial({
        map: sparkTexture,
        color: 0xe8a855,
        size: isMobile ? 0.16 : 0.10,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    dustParticles = new THREE.Points(dustGeom, dustMat);
    scene.add(dustParticles);
}

/* ==========================================================================
   Scroll Engine & Camera Interpolation
   ========================================================================= */
function setupScrollInteractions() {
    gsap.registerPlugin(ScrollTrigger);

    // Track scroll triggers and update scrollData progress between 0 and 4
    gsap.to(scrollData, {
        progress: cameraPositions.length - 1,
        ease: "none",
        scrollTrigger: {
            trigger: "#scroll-container",
            start: "top top",
            end: "bottom bottom",
            scrub: 1.5, // dynamic camera lag effect
            onUpdate: (self) => {
                const currentProgress = self.progress * (cameraPositions.length - 1);
                const sectionIndex = Math.round(currentProgress);
                
                // Toggle active visible HTML overlay card classes
                updateActiveSectionHTML(sectionIndex);
            }
        }
    });

}

// Visual HTML active triggers
function updateActiveSectionHTML(index) {
    const sections = document.querySelectorAll('.scroll-section');
    sections.forEach((sec, i) => {
        if (i === index) {
            sec.classList.add('active');
        } else {
            sec.classList.remove('active');
        }
    });
}

// Programmatic scroll helper for buttons
function scrollToSection(sectionId) {
    const target = document.getElementById(sectionId);
    if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
    }
}

/* ==========================================================================
   Day/Night Mode Lighting Interpolations
   ========================================================================= */
function toggleTheme() {
    const body = document.body;
    const isNight = body.classList.contains('night-mode');

    // Setup Target Lighting Values
    const duration = 1.5;
    const ease = "power2.out";

    if (isNight) {
        // Switch to Day Mode
        body.classList.remove('night-mode');
        body.classList.add('day-mode');
        document.querySelector('#theme-toggle .btn-label').textContent = 'Golden Hour';
        currentTheme = 'day';

        // Tween lights
        gsap.to(ambientLight, { intensity: 0.95, duration, ease });
        gsap.to(ambientLight.color, { r: 1.0, g: 0.99, b: 0.98, duration, ease });
        gsap.to(sunLight, { intensity: 1.6, duration, ease });
        gsap.to(sunLight.color, { r: 1.0, g: 1.0, b: 0.85, duration, ease });
        gsap.to(sunLight.position, { x: 12, y: 16, z: 8, duration, ease });

        // Tween Fog and Renderer Clear Color
        const targetColor = new THREE.Color(0xfcf9f5);
        gsap.to(scene.background, { r: targetColor.r, g: targetColor.g, b: targetColor.b, duration, ease });
        gsap.to(scene.fog.color, { r: targetColor.r, g: targetColor.g, b: targetColor.b, duration, ease });
        gsap.to(scene.fog, { density: 0.02, duration, ease });

        // Lower botanical blooms intensity in daylight
        scene.traverse((obj) => {
            if (obj.isMesh && obj.material.name === 'biolumBloom') {
                gsap.to(obj.material, { emissiveIntensity: 1.8, duration, ease });
            }
        });

    } else {
        // Switch to Night Mode
        body.classList.remove('day-mode');
        body.classList.add('night-mode');
        document.querySelector('#theme-toggle .btn-label').textContent = 'Amber Twilight';
        currentTheme = 'night';

        // Tween lights
        gsap.to(ambientLight, { intensity: 0.22, duration, ease });
        gsap.to(ambientLight.color, { r: 0.09, g: 0.07, b: 0.05, duration, ease });
        gsap.to(sunLight, { intensity: 0.5, duration, ease });
        gsap.to(sunLight.color, { r: 0.91, g: 0.66, b: 0.33, duration, ease }); // Amber moonlight
        gsap.to(sunLight.position, { x: -8, y: 12, z: -8, duration, ease });

        // Tween Fog and Renderer Clear Color
        const targetColor = new THREE.Color(0x0c0805);
        gsap.to(scene.background, { r: targetColor.r, g: targetColor.g, b: targetColor.b, duration, ease });
        gsap.to(scene.fog.color, { r: targetColor.r, g: targetColor.g, b: targetColor.b, duration, ease });
        gsap.to(scene.fog, { density: 0.038, duration, ease });

        // Max out botanical blooms intensity at night
        scene.traverse((obj) => {
            if (obj.isMesh && obj.material.name === 'biolumBloom') {
                gsap.to(obj.material, { emissiveIntensity: 3.5, duration, ease });
            }
        });
    }
}

/* ==========================================================================
   UI Controls & E-Commerce Cart Functionality
   ========================================================================== */
function setupUIEventListeners() {
    // Theme Switcher
    document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

    // Cart opening/closing
    const cartToggle = document.getElementById('cart-toggle');
    const closeCartBtn = document.getElementById('close-cart-btn');
    const cartSidebar = document.getElementById('cart-sidebar');

    cartToggle.addEventListener('click', () => {
        cartSidebar.classList.add('open');
    });

    closeCartBtn.addEventListener('click', () => {
        cartSidebar.classList.remove('open');
    });

    // Custom Mouse glow position tracking
    const mouseGlow = document.getElementById('ambient-mouse-glow');
    window.addEventListener('mousemove', (e) => {
        targetMouseX = e.clientX;
        targetMouseY = e.clientY;
    });

    // Smooth UI cursor glow positioning
    gsap.ticker.add(() => {
        mouseX += (targetMouseX - mouseX) * 0.1;
        mouseY += (targetMouseY - mouseY) * 0.1;
        mouseGlow.style.left = `${mouseX}px`;
        mouseGlow.style.top = `${mouseY}px`;
    });

    // Find seat reservation triggers
    document.getElementById('find-seat-btn').addEventListener('click', () => {
        showToast("Reservation system currently syncing with dome terminal...");
    });
    document.getElementById('checkout-btn').addEventListener('click', () => {
        showToast("Order transmitted! Preparing your molecular botanical brew.");
        cart = [];
        updateCartUI();
        cartSidebar.classList.remove('open');
    });

    // Monitor custom item price alterations inside modal
    const modal = document.getElementById('order-modal');
    modal.addEventListener('change', () => {
        updateModalCalculatedPrice();
    });
}

// Modal handling
function openOrderModal(drinkName, price) {
    activeDrink = drinkName;
    activePrice = parseFloat(price);
    
    // Find detailed descriptions
    const menuItem = document.querySelector(`.menu-item[data-drink="${drinkName}"]`);
    const desc = menuItem ? menuItem.getAttribute('data-description') : '';
    
    document.getElementById('modal-drink-name').textContent = drinkName;
    document.getElementById('modal-drink-desc').textContent = desc;
    
    // Reset inputs
    document.querySelector('input[name="milk"][value="Oat Milk"]').checked = true;
    document.querySelector('input[name="sweetness"][value="Standard"]').checked = true;
    document.querySelector('input[name="size"][value="Standard (12oz)"]').checked = true;
    
    updateModalCalculatedPrice();
    
    document.getElementById('order-modal').classList.add('open');
}

function closeOrderModal() {
    document.getElementById('order-modal').classList.remove('open');
}

// Dynamic modal pricing updater
function updateModalCalculatedPrice() {
    let currentCost = activePrice;
    const selectedSize = document.querySelector('input[name="size"]:checked').value;
    
    if (selectedSize.includes('Tall')) {
        currentCost += 1.00;
    }
    
    document.getElementById('modal-drink-price').textContent = `$${currentCost.toFixed(2)}`;
}

// Cart management
function addSelectedToCart() {
    const milk = document.querySelector('input[name="milk"]:checked').value;
    const sweetness = document.querySelector('input[name="sweetness"]:checked').value;
    const sizeVal = document.querySelector('input[name="size"]:checked').value;
    const size = sizeVal.split(' (')[0];
    
    let itemPrice = activePrice;
    if (sizeVal.includes('Tall')) {
        itemPrice += 1.00;
    }
    
    // Add unique configured item
    cart.push({
        id: Date.now(),
        name: activeDrink,
        price: itemPrice,
        milk,
        sweetness,
        size
    });

    updateCartUI();
    closeOrderModal();
    
    showToast(`Added ${activeDrink} to basket!`);
}

function removeCartItem(id) {
    cart = cart.filter(item => item.id !== id);
    updateCartUI();
}

function updateCartUI() {
    // 1. Badge count
    const cartCount = document.querySelectorAll('.cart-count');
    cartCount.forEach(el => el.textContent = cart.length);

    // 2. Sidebar details
    const container = document.getElementById('cart-items');
    const checkoutBtn = document.getElementById('checkout-btn');
    
    if (cart.length === 0) {
        container.innerHTML = `
            <div class="empty-cart-message">
                <i class="fa-solid fa-leaf"></i>
                <p>No items in your cart yet.<br>Start adding botanical brews!</p>
            </div>
        `;
        document.getElementById('cart-subtotal').textContent = "$0.00";
        checkoutBtn.disabled = true;
    } else {
        let subtotal = 0;
        let html = '';
        
        cart.forEach(item => {
            subtotal += item.price;
            html += `
                <div class="cart-item">
                    <div class="cart-item-info">
                        <h4>${item.name}</h4>
                        <div class="cart-item-details">
                            ${item.size} • ${item.milk} • ${item.sweetness}
                        </div>
                    </div>
                    <div class="cart-item-right">
                        <span class="cart-item-price">$${item.price.toFixed(2)}</span>
                        <button class="remove-cart-item" onclick="removeCartItem(${item.id})">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            `;
        });
        
        container.innerHTML = html;
        document.getElementById('cart-subtotal').textContent = `$${subtotal.toFixed(2)}`;
        checkoutBtn.disabled = false;
    }
}

// Toast alerts helper
function showToast(message) {
    const toast = document.getElementById('notification-toast');
    document.getElementById('toast-message').textContent = message;
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 2800);
}

/* ==========================================================================
   Raycasting, Hover & Click to Rotate cup 360
   ========================================================================== */
function setupRaycastingListeners() {
    window.addEventListener('mousemove', onSceneMouseMove);
    window.addEventListener('mousedown', onSceneMouseDown);
    window.addEventListener('mouseup', onSceneMouseUp);
    
    // Touch support
    window.addEventListener('touchmove', onSceneTouchMove, { passive: true });
    window.addEventListener('touchstart', onSceneTouchStart, { passive: true });
    window.addEventListener('touchend', onSceneMouseUp);
}

// Mouse coordinates normalizer for Raycasting
function updateMouseCoords(clientX, clientY) {
    mouseVector.x = (clientX / window.innerWidth) * 2 - 1;
    mouseVector.y = -(clientY / window.innerHeight) * 2 + 1;
}

function onSceneMouseMove(e) {
    updateMouseCoords(e.clientX, e.clientY);
    
    if (isInteractingWithCup) {
        const deltaX = e.clientX - previousMousePosition.x;
        const deltaY = e.clientY - previousMousePosition.y;
        
        // Manual rotation overrides
        cupGroup.rotation.y += deltaX * 0.007;
        cupGroup.rotation.x += deltaY * 0.007;
        // Clamp vertical axis so cup doesn't turn completely upside down
        cupGroup.rotation.x = Math.max(-0.4, Math.min(0.6, cupGroup.rotation.x));
        
        previousMousePosition = { x: e.clientX, y: e.clientY };
    }
}

function onSceneTouchMove(e) {
    if (e.touches.length > 0) {
        const t = e.touches[0];
        updateMouseCoords(t.clientX, t.clientY);
        
        if (isInteractingWithCup) {
            const deltaX = t.clientX - previousMousePosition.x;
            const deltaY = t.clientY - previousMousePosition.y;
            
            cupGroup.rotation.y += deltaX * 0.008;
            cupGroup.rotation.x += deltaY * 0.008;
            cupGroup.rotation.x = Math.max(-0.4, Math.min(0.6, cupGroup.rotation.x));
            
            previousMousePosition = { x: t.clientX, y: t.clientY };
        }
    }
}

function onSceneMouseDown(e) {
    updateMouseCoords(e.clientX, e.clientY);
    raycaster.setFromCamera(mouseVector, camera);
    
    // Raycast check if clicking/dragging the cup meshes
    const intersects = raycaster.intersectObjects(cupGroup.children, true);
    if (intersects.length > 0) {
        isInteractingWithCup = true;
        cupAutoRotation = false;
        previousMousePosition = { x: e.clientX, y: e.clientY };
        
        // Quick visual snap/pulsing feedback of selection
        gsap.to(cupGroup.scale, { x: 1.08, y: 1.08, z: 1.08, duration: 0.2 });
    }
}

function onSceneTouchStart(e) {
    if (e.touches.length > 0) {
        const t = e.touches[0];
        updateMouseCoords(t.clientX, t.clientY);
        raycaster.setFromCamera(mouseVector, camera);
        
        const intersects = raycaster.intersectObjects(cupGroup.children, true);
        if (intersects.length > 0) {
            isInteractingWithCup = true;
            cupAutoRotation = false;
            previousMousePosition = { x: t.clientX, y: t.clientY };
            gsap.to(cupGroup.scale, { x: 1.08, y: 1.08, z: 1.08, duration: 0.2 });
        }
    }
}

function onSceneMouseUp() {
    if (isInteractingWithCup) {
        isInteractingWithCup = false;
        // Release cup scaling
        gsap.to(cupGroup.scale, { x: 1.0, y: 1.0, z: 1.0, duration: 0.4 });
        
        // Spin back slowly into auto-rotation after 4 seconds
        setTimeout(() => {
            if (!isInteractingWithCup) {
                cupAutoRotation = true;
            }
        }, 4000);
    }
}

/* ==========================================================================
   Animation Loop
   ========================================================================== */
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    
    const elapsedTime = clock.getElapsedTime();

    // 1. Raycaster Hover Check on Coffee Cup (Glows & Scales cup on hover)
    if (!isInteractingWithCup) {
        raycaster.setFromCamera(mouseVector, camera);
        const intersects = raycaster.intersectObjects(cupGroup.children, true);
        
        if (intersects.length > 0) {
            if (!isCupHovered) {
                isCupHovered = true;
                // Add soft scale hover and make ceramic material look shinier
                gsap.to(cupGroup.scale, { x: 1.05, y: 1.05, z: 1.05, duration: 0.3 });
                scene.traverse((obj) => {
                    if (obj.isMesh && obj.material.name === 'ceramic') {
                        gsap.to(obj.material, { roughness: 0.02, duration: 0.3 });
                    }
                });
            }
        } else {
            if (isCupHovered) {
                isCupHovered = false;
                gsap.to(cupGroup.scale, { x: 1.0, y: 1.0, z: 1.0, duration: 0.3 });
                scene.traverse((obj) => {
                    if (obj.isMesh && obj.material.name === 'ceramic') {
                        gsap.to(obj.material, { roughness: 0.05, duration: 0.3 });
                    }
                });
            }
        }
    }

    // 2. Slow auto rotation of coffee cup when not dragged
    if (cupAutoRotation && cupGroup) {
        cupGroup.rotation.y += 0.005;
        // Return rotation.x back to neutral gradually
        cupGroup.rotation.x += (0.15 - cupGroup.rotation.x) * 0.05;
    }

    // 3. Ambient floating bobbing of plants
    if (glowingFlowersGroup) {
        glowingFlowersGroup.children.forEach((flower, i) => {
            // Apply slight sinusoidal translation to mimic gentle breathing
            const offset = i * 0.5;
            flower.position.y = Math.sin(elapsedTime * 0.8 + offset) * 0.04;
        });
    }

    // 4. Animate Drifting Flower Petals
    if (petalsMesh) {
        const dummy = new THREE.Object3D();
        const activePetals = isMobile ? Math.floor(petalCount / 3) : petalCount;
        
        for (let i = 0; i < activePetals; i++) {
            const data = petalInstances[i];
            
            // Apply floating physics
            // Downward speed + sine wave wind drift
            data.position.y -= data.speedY;
            data.position.x += Math.sin(elapsedTime * 0.5 + data.windPhase) * data.speedX;
            data.position.z += Math.cos(elapsedTime * 0.4 + data.windPhase) * data.speedZ;
            
            // Slow tumbling rotation
            data.rotation.x += data.rotSpeed.x;
            data.rotation.y += data.rotSpeed.y;
            data.rotation.z += data.rotSpeed.z;
            
            // Boundaries wrap around so we never run out of petals
            if (data.position.y < 0.1) {
                data.position.y = 8 + Math.random() * 4;
                data.position.x = (Math.random() - 0.5) * 16;
            }
            if (Math.abs(data.position.x) > 12) {
                data.position.x = -data.position.x;
            }
            
            // Apply to matrix
            dummy.position.copy(data.position);
            dummy.rotation.setFromVector3(data.rotation);
            dummy.scale.set(data.scale, data.scale, data.scale);
            dummy.updateMatrix();
            petalsMesh.setMatrixAt(i, dummy.matrix);
        }
        petalsMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Animate Rising Coffee Steam
    if (steamParticles) {
        const pos = steamParticles.geometry.attributes.position.array;
        const totalPoints = pos.length / 3;
        for (let i = 0; i < totalPoints; i++) {
            // Float upward
            pos[i*3+1] += 0.012;
            // Wobble
            pos[i*3] += Math.sin(elapsedTime * 5 + i) * 0.004;
            pos[i*3+2] += Math.cos(elapsedTime * 4 + i) * 0.004;
            
            // Reset when going high
            if (pos[i*3+1] > 4.5) {
                pos[i*3] = (Math.random() - 0.5) * 0.2;
                pos[i*3+1] = 2.92 + Math.random() * 0.3; // Reset near cup surface
                pos[i*3+2] = -2.0 + (Math.random() - 0.5) * 0.2;
            }
        }
        steamParticles.geometry.attributes.position.needsUpdate = true;
    }

    // 6. Animate Ambient Dust / Pollen
    if (dustParticles) {
        const pos = dustParticles.geometry.attributes.position.array;
        const totalPoints = pos.length / 3;
        for (let i = 0; i < totalPoints; i++) {
            pos[i*3+1] -= 0.003; // fall very slowly
            pos[i*3] += Math.sin(elapsedTime * 0.2 + i) * 0.002;
            
            if (pos[i*3+1] < 0.1) {
                pos[i*3+1] = 9.0;
            }
        }
        dustParticles.geometry.attributes.position.needsUpdate = true;
    }

    // 7. Interactive Spot Light coordinates follow mouse
    if (mousePointLight) {
        // Convert screen mouse coordinates into 3D projection plane
        const vector = new THREE.Vector3(mouseVector.x, mouseVector.y, 0.5).unproject(camera);
        const dir = vector.sub(camera.position).normalize();
        const distance = -camera.position.z / dir.z;
        const lightTargetPos = camera.position.clone().add(dir.multiplyScalar(distance));
        
        // Smoothly interpolate point light position
        mousePointLight.position.x += (lightTargetPos.x - mousePointLight.position.x) * 0.05;
        mousePointLight.position.y += (lightTargetPos.y + 1.0 - mousePointLight.position.y) * 0.05; // hover slightly higher
        mousePointLight.position.z += (lightTargetPos.z - mousePointLight.position.z) * 0.05;
    }

    // 8. Interpolate Camera along scroll progress
    if (!isInteractingWithCup) {
        const p = scrollData.progress;
        const index = Math.floor(p);
        const fract = p - index;

        const targetCamPos = new THREE.Vector3();
        const targetCamLook = new THREE.Vector3();

        if (index >= cameraPositions.length - 1) {
            targetCamPos.copy(cameraPositions[cameraPositions.length - 1]);
            targetCamLook.copy(cameraTargets[cameraTargets.length - 1]);
        } else {
            // Linear interpolate camera positions between segment index and index + 1
            targetCamPos.lerpVectors(cameraPositions[index], cameraPositions[index + 1], fract);
            targetCamLook.lerpVectors(cameraTargets[index], cameraTargets[index + 1], fract);
        }

        camera.position.copy(targetCamPos);
        camera.lookAt(targetCamLook);
    }

    // Render pass
    composer.render();
}
