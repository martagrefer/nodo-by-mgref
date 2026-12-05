# Paquetes de asignatura (.zip)

Ajustes → **📚 Mazos personalizados → Importar paquete (.zip)**. Se lee con JSZip local
(`web/js/jszip.min.js`, MIT), sin conexión, y todo se guarda en IndexedDB
(`nodo_paquetes_v1`) bajo el `subjectId` del paquete. Código: `web/js/subject-pack.js`.

> No empaquetes material con derechos de autor (temarios, exámenes o preguntas oficiales).

## Estructura

```
mi_paquete.zip
├── manifest.json
├── questions.json        (nombre libre, indicado en el manifest)
├── cheatsheet.json       (opcional)
├── topics.json           (opcional)
├── exhibits/             imágenes .png .jpg .jpeg .gif .webp .svg
└── notes/                apuntes .md o .txt (01-intro.md → módulo 1)
```

Puede ir todo dentro de una carpeta raíz: se localiza por `manifest.json`.

## manifest.json

```json
{
  "format": "nodo-pack",
  "formatVersion": 1,
  "subjectId": "mi_asignatura",
  "name": "Mi asignatura",
  "fullName": "Mi asignatura (nombre largo)",
  "icon": "📘",
  "version": "1.0.0",
  "questions": "questions.json",
  "cheatSheet": "cheatsheet.json",
  "topics": "topics.json"
}
```

| Campo | Obligatorio | Notas |
|---|---|---|
| `subjectId` | sí | 2-40 caracteres `[a-z0-9_-]`. No puede coincidir con una asignatura que no venga de un paquete (`aso`, `redes`, `sad`, `cyberops`, mazos…). Reimportar el mismo `subjectId` sustituye el paquete y conserva el progreso de las preguntas con el mismo número. |
| `name` | sí | Nombre corto. |
| `version` | no | Si cambia, los apuntes se vuelven a copiar a «Mis apuntes». |
| `questions` | sí | Ruta a un JSON: lista de preguntas **o** un objeto como `web/data/*.json` (`questions`, `moduleNames`, `cheatSheet`, `cheatSheetCategories`). |
| `cheatSheet` | no | Lista de `{cat, term, mod, desc}` u objeto `{cheatSheet, cheatSheetCategories}`. |
| `topics` / `moduleNames` | no | `{"1": "Tema 1: …", "2": …}` (o `{moduleNames: {...}}`). Si falta, se deduce del módulo más alto. |

## Preguntas

Mismo formato que la plantilla de mazos (`single`, `multi`, `match`; ver «Plantilla .json»).
Para una imagen, añade `"exhibit": "exhibits/topologia.png"` (o solo `"topologia.png"`).
Las imágenes se guardan como blobs en IndexedDB y se muestran con URLs `blob:` creadas al arrancar.

## Apuntes (notes/)

`.md` (títulos `#`, listas `-`, `**negrita**`, `` `código` ``, bloques ```` ``` ````, imágenes
`![alt](exhibits/x.png)` de hasta 1 MB) o `.txt`. El número inicial del nombre fija el módulo.
Se copian a «Mis apuntes» de cada usuario la primera vez que abre esa asignatura.

## Límites

Zip ≤ 60 MB; cada archivo ≤ 10 MB. Las preguntas también se copian en `localStorage`
para registrarse de forma síncrona al arrancar; si no cabe, se restauran desde IndexedDB
(en ese caso el progreso guardado antes de que cargue podría no conservarse).
