import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// 1. Strutture dati per le altezze
const heightMap = new Map();
const heightMap_nolandfill = new Map();
let minHeight = Infinity;

// 2. Funzione per caricare e parsare il file di testo
async function caricaDatiTerreno(url) {
    const response = await fetch(url);
    const testo = await response.text();
    const righe = testo.trim().split('\n');

    for (const riga of righe) {
        if (!riga.trim()) continue;
        
        // Divide la riga in 3 colonne (x, y_mappa, altezza)
        const [xStr, zStr, hStr] = riga.trim().split(/\s+/);
        
        const x = Math.round(parseFloat(xStr));
        const z = Math.round(parseFloat(zStr)); // La seconda colonna diventa Z in Three.js
        const h = parseFloat(hStr);

        heightMap.set(`${x},${z}`, h);
        
        if (h < minHeight) {
            minHeight = h;
        }
    }
}

async function caricaDatinoLandfill(url) {
    const response = await fetch(url);
    const testo = await response.text();
    const righe = testo.trim().split('\n');

    for (const riga of righe) {
        if (!riga.trim()) continue;
        
        // Divide la riga in 3 colonne (x, y_mappa, altezza)
        const [xStr, zStr, hStr] = riga.trim().split(/\s+/);
        
        const x = Math.round(parseFloat(xStr));
        const z = Math.round(parseFloat(zStr)); // La seconda colonna diventa Z in Three.js
        const h = parseFloat(hStr);

        heightMap_nolandfill.set(`${x},${z}`, h);
        
    }
}

// 3. La nuova funzione che sostituisce il generatore casuale/noise
function getHeight(x, z) {
    const h = heightMap.get(`${x},${z}`);
    if (h === undefined) return 0; // Fallback se (x,z) è fuori dal file
    
    // Sottrae minHeight per portare la base a 0 e arrotonda all'intero per la griglia voxel
    // (+1 evita che il punto più basso sia 0 voxel di altezza)
    return Math.round(h - minHeight) + 1; 
}

// 3. La nuova funzione che sostituisce il generatore casuale/noise
function getHeight_nolandfill(x, z) {
    const h = heightMap_nolandfill.get(`${x},${z}`);
    if (h === undefined) return 0; // Fallback se (x,z) è fuori dal file
    
    // Sottrae minHeight per portare la base a 0 e arrotonda all'intero per la griglia voxel
    // (+1 evita che il punto più basso sia 0 voxel di altezza)
    return Math.round(h - minHeight) + 1; 
}

function aggiungiAssiEScala(scene, width, depth, maxHeight, baseQuota) {
    // 1. Assi colorati standard nell'origine (0, 0, 0):
    // Rosso = X, Verde = Y (altezza), Blu = Z
    const axesHelper = new THREE.AxesHelper(Math.max(width, depth) + 20);
    scene.add(axesHelper);

    // 2. Griglia a terra alla base (y = 0) con suddivisioni ogni 10 unità
    const gridSize = Math.max(width, depth);
    const gridHelper = new THREE.GridHelper(gridSize, gridSize / 10, 0x444444, 0x888888);
    // GridHelper nasce centrato in (0,0,0), lo spostiamo per farlo partire da (0,0,0) fino a (350,0,350)
    gridHelper.position.set(gridSize / 2, 0, gridSize / 2);
    scene.add(gridHelper);

    // 3. Funzione interna per disegnare etichette di testo 3D (Sprite)
    function creaEtichetta(testo, x, y, z, colore = '#000000') {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = 256;
        canvas.height = 64;

        ctx.font = 'Bold 28px Arial';
        ctx.fillStyle = colore;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(testo, canvas.width / 2, canvas.height / 2);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMaterial = new THREE.SpriteMaterial({ map: texture, depthTest: false });
        const sprite = new THREE.Sprite(spriteMaterial);
        sprite.position.set(x, y, z);
        sprite.scale.set(24, 6, 1); // Dimensione visiva dell'etichetta nella scena
        scene.add(sprite);
    }

    // Etichette lungo l'asse X (ogni 50 unità)
    creaEtichetta('ASSE X', width + 15, 2, 0, '#cc0000');
    for (let x = 0; x <= width; x += 50) {
        creaEtichetta(`${x}`, x, -3, -5, '#990000');
    }

    // Etichette lungo l'asse Z (ogni 50 unità)
    creaEtichetta('ASSE Z', 0, 2, depth + 15, '#0000cc');
    for (let z = 50; z <= depth; z += 50) {
        creaEtichetta(`${z}`, -8, -3, z, '#000099');
    }

    // Etichette verticali lungo l'asse Y (mostra sia l'altezza relativa che la quota reale)
    creaEtichetta('QUOTA (Y)', 0, maxHeight + 8, 0, '#006600');
    for (let y = 0; y <= maxHeight; y += 10) {
        const quotaReale = Math.round(baseQuota + y);
        creaEtichetta(`${y}m (${quotaReale})`, -14, y, -5, '#005500');
    }
}

async function main() {

	const canvas = document.querySelector( '#c' );
	const renderer = new THREE.WebGLRenderer( { antialias: true, canvas } );

	const cellSize = 256;

	const fov = 75;
	const aspect = 2; // the canvas default
	const near = 0.1;
	const far = 1000;
	const camera = new THREE.PerspectiveCamera( fov, aspect, near, far );
	camera.position.set( - cellSize * .3, cellSize * .8, - cellSize * .3 );

	const controls = new OrbitControls( camera, canvas );
	controls.target.set( cellSize / 2, cellSize / 3, cellSize / 2 );
	controls.update();

	const scene = new THREE.Scene();
	await caricaDatiTerreno('./filtered_map');
	await caricaDatinoLandfill('./filtered_map_nolandfill');
	scene.background = new THREE.Color( 'lightblue' );

	{

		const color = 0xFFFFFF;
		const intensity = 3;
		const light = new THREE.DirectionalLight( color, intensity );
		light.position.set( - 1, 2, 4 );
		scene.add( light );

	}
	const width = 350;
    const depth = 350;

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshPhongMaterial({ color: 'green' });
	const landfill_material = new THREE.MeshPhongMaterial({ color: 'blue' });


    const instancedMesh = new THREE.InstancedMesh(geometry, material, width * depth);
	const instancedMesh_landfill = new THREE.InstancedMesh(geometry, landfill_material, 30002);
    
	const dummy = new THREE.Object3D();
    let index = 0;
	let index1 = 0;

    for (let x = 0; x < width; x++) {
        for (let z = 0; z < depth; z++) {
            const h = getHeight(x, z);
			const h_nolandfill = getHeight_nolandfill(x, z);
			
            dummy.position.set(x, h_nolandfill / 2, z);
            dummy.scale.set(1, h_nolandfill, 1);

            dummy.updateMatrix();
            instancedMesh.setMatrixAt(index++, dummy.matrix);
			if (h> h_nolandfill){
				const deltah = h - h_nolandfill;
				//add a second voxel with landfill material
				dummy.position.set(x, h_nolandfill + deltah / 2, z);
            	dummy.scale.set(1, deltah, 1);

            	dummy.updateMatrix();
				instancedMesh_landfill.setMatrixAt(index1++, dummy.matrix);
			}

        }
    }

    scene.add(instancedMesh);
	scene.add(instancedMesh_landfill);

	// Imposta il numero esatto di istanze realmente usate per evitare voxel fantasma nell'origine
    instancedMesh_landfill.count = index1;

    // Aggiungi assi e scala (40 è l'altezza massima stimata sulla griglia; minHeight è la quota minima dal file)
    aggiungiAssiEScala(scene, width, depth, 40, minHeight);

	function resizeRendererToDisplaySize( renderer ) {

		const canvas = renderer.domElement;
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		const needResize = canvas.width !== width || canvas.height !== height;
		if ( needResize ) {

			renderer.setSize( width, height, false );

		}

		return needResize;

	}

	let renderRequested = false;

	function render() {

		renderRequested = undefined;

		if ( resizeRendererToDisplaySize( renderer ) ) {

			const canvas = renderer.domElement;
			camera.aspect = canvas.clientWidth / canvas.clientHeight;
			camera.updateProjectionMatrix();

		}

		controls.update();
		renderer.render( scene, camera );

	}

	render();

	function requestRenderIfNotRequested() {

		if ( ! renderRequested ) {

			renderRequested = true;
			requestAnimationFrame( render );

		}

	}

	controls.addEventListener( 'change', requestRenderIfNotRequested );
	window.addEventListener( 'resize', requestRenderIfNotRequested );

}

main();
/*
// 4. Funzione principale di avvio (ora è ASYNC)
async function init() {
    // --- Setup scena, camera, renderer e luci (il tuo codice esistente) ---
    const scene = new THREE.Scene();
    // ...

    // ASPETTA il caricamento del file prima di generare i voxel!
    await caricaDatiTerreno('./filtered_map_Xmin0');

    // --- Generazione Voxel ---
    // Assicurati che i cicli for coprano l'intervallo X e Y presenti nel file
    // (Nel tuo file X va da 0 a 127 e Y da 0 a 127 -> griglia 128x128)
    const width = 128;
    const depth = 128;

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshLambertMaterial({ color: 0x55aa55 });

    // Nota: se usi InstancedMesh (consigliato per 128x128), il calcolo è identico
    for (let x = 0; x < width; x++) {
        for (let z = 0; z < depth; z++) {
            
            // Qui chiami la nuova funzione al posto di Math.random() o SimplexNoise!
            const columnHeight = getHeight(x, z);

            // Crea la colonna di voxel dal basso fino a columnHeight
            for (let y = 0; y < columnHeight; y++) {
                const voxel = new THREE.Mesh(geometry, material);
                voxel.position.set(x, y, z);
                scene.add(voxel);
            }
        }
    }

    // --- Avvia il loop di rendering ---
    animate();
}

// Avvia tutto
init();*/