## [1.1.1](https://github.com/limazia/virtual-camera-studio/compare/v1.1.0...v1.1.1) (2026-12-22)

### 🐛 Correções de Bugs

* **gestures:** keep counting a held gesture on slow computers ([dbc1e50](https://github.com/limazia/virtual-camera-studio/commit/dbc1e50f0bc550f4e918b898cc852ef75efc9ffe))
* **layers:** keep new pictures safe from the startup cleanup ([cc0f23e](https://github.com/limazia/virtual-camera-studio/commit/cc0f23e0d3fe437e97adbc56041f9c2d87ed5e4e))

### 🐎 Melhorias de Desempenho

* **gestures:** recognize hands on the processor without a GPU ([d069b44](https://github.com/limazia/virtual-camera-studio/commit/d069b44ac1bb0a1b66c84d7b5bcdc793d1de79d1))

## [1.1.0](https://github.com/limazia/virtual-camera-studio/compare/v1.0.0...v1.1.0) (2026-12-22)

### ✨ Recursos

* **gestures:** recognize hand gestures and draw effects in the engine ([fa0f958](https://github.com/limazia/virtual-camera-studio/commit/fa0f9581b75faa1544b01764cf2497b28a2181ad))
* **sources:** frame the picture by dragging and remember the last image ([8cba431](https://github.com/limazia/virtual-camera-studio/commit/8cba43181dcaeaf8513837c5775787dd82f01837))
* **ui:** add gesture controls to the studio and side panel ([bd8741d](https://github.com/limazia/virtual-camera-studio/commit/bd8741d17337ccf1cb167c8e9ff983e606228fee))

### 🐛 Correções de Bugs

* **layers:** separate the layer name from its action buttons ([874c02d](https://github.com/limazia/virtual-camera-studio/commit/874c02d24d611ee0185901bb942a9de3520d19c6))
* **ui:** align the select arrow with the field padding ([4f3b0f0](https://github.com/limazia/virtual-camera-studio/commit/4f3b0f0c2753b8f2fef1bafc97926e2436441e30))
* **ui:** show field focus on the border instead of a ring ([9e341ed](https://github.com/limazia/virtual-camera-studio/commit/9e341edda40d7308a8c8ab495dcc2f823e01186d))

### 📚 Documentação

* **readme:** add an animated product demo ([da4bb17](https://github.com/limazia/virtual-camera-studio/commit/da4bb1797118f340dd69773241df51d37f684f4a))
* **readme:** state what a permitted site can do with the camera ([6a1cf8c](https://github.com/limazia/virtual-camera-studio/commit/6a1cf8ce6ac52e112c4d57227c84122d50b85fd6))

### 🔨 Refatoração de Código

* **ui:** move theme selection into the settings dialog ([966a1e6](https://github.com/limazia/virtual-camera-studio/commit/966a1e63a11e45df087df6f496f7e2dac9a54995))

## 1.0.0 (2026-12-22)

### ✨ Recursos

* **camera:** add selectable virtual camera with local engine ([173adfe](https://github.com/limazia/virtual-camera-studio/commit/173adfe887be13d647aefb84da27a65fd204be38))
* **overlays:** draw text, images and GIFs over any source ([95c8d79](https://github.com/limazia/virtual-camera-studio/commit/95c8d7985f089d6e4984c55299ef0a6f915ce4e3))
* **sites:** support any call site the user activates ([30d61cd](https://github.com/limazia/virtual-camera-studio/commit/30d61cd7a5c14ed497ca9a39d7efe512a4f61609))
* **sources:** stream the physical webcam through the virtual camera ([9be1e31](https://github.com/limazia/virtual-camera-studio/commit/9be1e3166646c97f96e753e5d58d316839f406ab))
* **studio:** add all sources, image controls and the final interface ([6e90108](https://github.com/limazia/virtual-camera-studio/commit/6e90108eaa8c10307245e74790e81e0a190c3025))
* **studio:** offer the camera on every site and redesign the panel ([fd91582](https://github.com/limazia/virtual-camera-studio/commit/fd915820c91d7481fb4ba6b3f6060ca41b3b1dcc))

### 🐛 Correções de Bugs

* **camera:** prevent webcam fallback and enforce site permissions ([1bb7c83](https://github.com/limazia/virtual-camera-studio/commit/1bb7c83311ba73949acb3a50ec51dc8249f7ed62))
* **studio:** keep the chosen source, consent and warnings consistent ([5406d70](https://github.com/limazia/virtual-camera-studio/commit/5406d70a50833dd63140980d3e4172f3230cf14c))
* **transport:** avoid overlapping offers while a link recovers ([d780265](https://github.com/limazia/virtual-camera-studio/commit/d7802652e2d64e618379243a1300490ea3aa7427))

### 📚 Documentação

* document usage, architecture and contribution rules ([655502e](https://github.com/limazia/virtual-camera-studio/commit/655502ed67136f0bda06073a9bbe79627b05aa17))

### 👷 Sistema de Compilação

* replace npm with yarn ([f8fe9b8](https://github.com/limazia/virtual-camera-studio/commit/f8fe9b8bd57506d2dc09643e25db6f5b8c827730))
* replace the package manager with npm ([85b1f6b](https://github.com/limazia/virtual-camera-studio/commit/85b1f6b71e214350e5fb1b08b47a474de1149c17))

### 👷 Integração Contínua

* **release:** publish versioned releases with the packaged extension ([6cd2f10](https://github.com/limazia/virtual-camera-studio/commit/6cd2f100d389fc25f74bf1534e56fec1c576f1ee))
* run browser tests on separate machines ([f5c6d01](https://github.com/limazia/virtual-camera-studio/commit/f5c6d01916dfa0e95b1766fed8c9cc90517c1b0b))
* run every job on arm64 machines ([684c7a1](https://github.com/limazia/virtual-camera-studio/commit/684c7a10256cc14a6b82d3adf710aef3e5cc3253))
