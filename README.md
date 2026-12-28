# editor4k

Editor de video que funciona en el navegador, en el celular o el PC: `https://vxniel.github.io/editor4k/`

- Agrega videos y fotos, corta, recorta, une y reordena.
- Agrega texto y música, cambia velocidad, volumen, filtro, encuadre y formato.
- Exporta un MP4 en HD, Full HD o 4K.

Todo se procesa en tu dispositivo: los archivos no se suben a ninguna parte y no hace falta cuenta ni clave. Necesita Chrome, Edge o Samsung Internet actualizados.

El proyecto incluye además un creador de historias con locutor en `historias.html`.

## Crear una historia con locutor

1. Abre `https://vxniel.github.io/editor4k/historias.html`.
2. Elige una historia y edítala. Los cambios quedan guardados en tu navegador.
3. Toca **Crear video**, elige la calidad y confirma.
4. Cuando termine, toca **Descargar**. Debes tener tu sesión de GitHub iniciada en ese navegador. El video queda disponible 30 días.

La primera vez, la app te pide una clave de GitHub y te guía para crearla. Solo necesita el permiso **Actions: Read and write** en este repositorio. Se guarda en tu navegador y vence a los 90 días. Para anularla, bórrala en **GitHub > Settings > Developer settings > Fine-grained tokens**.

Sin clave también puedes crear videos en **Actions > Crear video > Run workflow**.

## Crear un video en el PC

Necesitas Node 22.19 o superior, Python 3.10 o superior, FFmpeg y Chrome.

```bash
npm install
pip install -r motor/requirements.txt
npm run video caleuche            # Full HD
npm run video caleuche -- --4k    # 4K
npm run editor                    # editor en http://localhost:4000
```

## Usar tus propios videos o imágenes

Sube el archivo a `medios/` y agrégalo a la escena en el JSON de la historia:

```json
{ "voz": "Lo que dice el locutor", "medio": "medios/perro/escena1.mp4" }
```

Reemplaza el dibujo de esa escena y mantiene voz, música y subtítulos. El sonido original del clip no se usa.

## Carpetas

| Carpeta | Qué contiene |
| --- | --- |
| `index.html`, `editor/` | El editor de video |
| `historias.html` | El creador de historias |
| `plantillas/` | Las 10 historias ya hechas, para abrirlas en el editor |
| `historias/` | Un JSON por historia |
| `compartido/` | Dibujos y armado de escenas, común al editor y al motor |
| `motor/` | Voz, música y creación del video |
| `medios/` | Tus videos e imágenes |

Si el locutor pronuncia mal una palabra, agrégala a `PRONUNCIA` en `motor/voz.py`.

## Créditos

- [HyperFrames](https://github.com/heygen-com/hyperframes), de HeyGen, licencia Apache 2.0. Se usa como dependencia, sin modificar. Este proyecto no está afiliado a HeyGen.
- [Mediabunny](https://mediabunny.dev) y su codificador AAC, licencia MPL 2.0. Lee y crea los videos en el navegador.
- [GSAP](https://gsap.com/standard-license), licencia estándar de GSAP.
- [Piper](https://github.com/OHF-Voice/piper1-gpl) con la voz `es_ES-davefx-medium`.
- Tipografía Bricolage Grotesque, licencia SIL OFL (`vendor/bricolage-LICENSE.txt`).
