# Hinweise zu Drittsoftware und Inhalten

| Bestandteil | Lizenz | Quelle |
| --- | --- | --- |
| three.js (inkl. OrbitControls, GLTFLoader, GLTFExporter, BufferGeometryUtils, SkeletonUtils) in `vendor/` | MIT, © 2010-2026 three.js Authors | https://threejs.org |
| three-gpu-pathtracer 0.0.28 und three-mesh-bvh 0.9.18 in `vendor/foto/` (Raytracing; letzte Fassung mit WebGL 2), dazu `Pass.js` aus three.js | MIT, © Garrett Johnson bzw. three.js Authors, Lizenztexte daneben | https://github.com/gkjohnson/three-gpu-pathtracer, https://github.com/gkjohnson/three-mesh-bvh |
| Tauri und Rust-Bibliotheken (`src-tauri/Cargo.lock`) | MIT oder Apache-2.0 (je Bibliothek) | https://tauri.app |
| Kenney Furniture Kit 2.0 in `assets/models/kenney/` | CC0 1.0 (gemeinfrei), kenney.nl | https://kenney.nl/assets/furniture-kit |
| Fliesenfotos in `assets/tiles/` | eigene Aufnahmen des Projektinhabers | – |
| Wannen-Modell `assets/models/loop-friends-170x75.glb` | eigener Nachbau (Platzhalter), keine Herstellerdaten | – |

## Realistische Möbel (`assets/models/real/`, `assets/werkstoffe/`)

Alle Modelle und Bilder stehen unter **CC0 1.0** (gemeinfrei, Weitergabe und Änderung erlaubt). Lizenzen: https://polyhaven.com/license und https://docs.ambientcg.com/license/. Die übrigen Möbel in diesem Ordner sind selbst gebaut (`tools/blender/moebel.py`).

| Modell | Verwendet als | Autor | Quelle |
| --- | --- | --- | --- |
| modern_arm_chair_01 | Sessel Holz, Leder schwarz | Vibrant Nordic | https://polyhaven.com/a/modern_arm_chair_01 |
| mid_century_lounge_chair | Loungesessel | Kuutti Siitonen | https://polyhaven.com/a/mid_century_lounge_chair |
| modern_wooden_cabinet | Sideboard Nussbaum 244 | Patrik Pangerl | https://polyhaven.com/a/modern_wooden_cabinet |
| drawer_cabinet | Regal mit Schubladen | Ulan Cabanilla | https://polyhaven.com/a/drawer_cabinet |
| pachira_aquatica_01 | Zimmerbaum (Topf eigener Bau) | Rob Tuytel, Rico Cilliers | https://polyhaven.com/a/pachira_aquatica_01 |
| anthurium_botany_01 | Blattpflanze (Topf eigener Bau) | Rob Tuytel, Rico Cilliers | https://polyhaven.com/a/anthurium_botany_01 |
| calathea_orbifolia_01 | Calathea (Topf eigener Bau) | Rob Tuytel, Rico Cilliers | https://polyhaven.com/a/calathea_orbifolia_01 |
| potted_plant_02 | Philodendron | Rico Cilliers | https://polyhaven.com/a/potted_plant_02 |
| potted_plant_04 | Sukkulente | James Ray Cock | https://polyhaven.com/a/potted_plant_04 |
| ceramic_vase_01 | Vasen | James Ray Cock | https://polyhaven.com/a/ceramic_vase_01 |
| ceramic_vase_02 | Vasen | James Ray Cock | https://polyhaven.com/a/ceramic_vase_02 |
| ceramic_vase_04 | Vasen | James Ray Cock | https://polyhaven.com/a/ceramic_vase_04 |

| Textur | Autor | Quelle |
| --- | --- | --- |
| silver_oak_veneer_01 | Jenelle van Heerden | https://polyhaven.com/a/silver_oak_veneer_01 |
| oak_veneer_03 | Jenelle van Heerden | https://polyhaven.com/a/oak_veneer_03 |
| walnut_veneer_02 | Jenelle van Heerden | https://polyhaven.com/a/walnut_veneer_02 |
| black_oak_veneer | Jenelle van Heerden | https://polyhaven.com/a/black_oak_veneer |
| curly_teddy_natural | colormass, Rico Cilliers | https://polyhaven.com/a/curly_teddy_natural |
| rough_linen | colormass, Rico Cilliers | https://polyhaven.com/a/rough_linen |
| ribbed_corduroy | colormass, Rico Cilliers | https://polyhaven.com/a/ribbed_corduroy |
| velour_velvet | colormass, Rico Cilliers | https://polyhaven.com/a/velour_velvet |
| terry_cloth | colormass, Rico Cilliers | https://polyhaven.com/a/terry_cloth |
| waffle_pique_cotton | colormass, Rico Cilliers | https://polyhaven.com/a/waffle_pique_cotton |
| leather_white | Rob Tuytel | https://polyhaven.com/a/leather_white |
| Fabric061 | ambientCG (Lennart Demes) | https://ambientcg.com/a/Fabric061 |
| Carpet014 | ambientCG (Lennart Demes) | https://ambientcg.com/a/Carpet014 |
| Carpet016 | ambientCG (Lennart Demes) | https://ambientcg.com/a/Carpet016 |
| Wicker005 | ambientCG (Lennart Demes) | https://ambientcg.com/a/Wicker005 |
| Travertine009 | ambientCG (Lennart Demes) | https://ambientcg.com/a/Travertine009 |
| Marble021 | ambientCG (Lennart Demes) | https://ambientcg.com/a/Marble021 |

Vor einer Veröffentlichung sollte die vollständige Liste der Rust-Abhängigkeiten mit `cargo about` oder `cargo license` erzeugt und diese Datei ergänzt werden.
